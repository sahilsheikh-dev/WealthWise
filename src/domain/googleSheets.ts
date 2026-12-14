import { z } from 'zod';

import { createBackup, parseBackup, type ParseBackupResult } from './backup';
import { repairEfLinkedHoldings } from './efAllocationActions';
import { SCHEMA_VERSION } from './schemas';
import {
  THEME_IDS,
  type AppData,
  type Budget,
  type BudgetPlan,
  type EfAllocation,
  type EfCustomBucket,
  type Goal,
  type Holding,
  type Liability,
  type MonthBudget,
  type Policy,
  type Transaction,
} from './types';

export const GOOGLE_SHEETS_CELL_MAX_CHARS = 50_000;
export const GOOGLE_SHEETS_CHUNK_MAX_CHARS = 40_000;

export const GOOGLE_SHEETS_TAB_NAMES = [
  'Dashboard',
  'Transactions',
  'Assets',
  'Liabilities',
  'Goals',
  'Insurance',
  'Budget',
  'EmergencyFund',
  '_DataChunks',
  '_SyncMeta',
] as const;

export type GoogleSheetsTabName = (typeof GOOGLE_SHEETS_TAB_NAMES)[number];

export const googleSheetsConnectionStatusSchema = z.enum([
  'disconnected',
  'connected',
  'syncing',
  'error',
  'conflict',
  'revoked',
]);

export type GoogleSheetsConnectionStatus = z.infer<typeof googleSheetsConnectionStatusSchema>;

export const googleSheetsSyncQueueItemSchema = z.strictObject({
  changeId: z.string().min(1).max(120),
  revision: z.number().int().nonnegative(),
  queuedAt: z.string().datetime(),
  retryCount: z.number().int().nonnegative(),
});

export type GoogleSheetsSyncQueueItem = z.infer<typeof googleSheetsSyncQueueItemSchema>;

export const googleSheetsConfigSchema = z.strictObject({
  enabled: z.boolean(),
  webAppUrl: z.string().min(1).max(500).optional(),
  spreadsheetId: z.string().min(1).max(200).optional(),
  spreadsheetTitle: z.string().min(1).max(160).optional(),
});

export type GoogleSheetsConfig = z.infer<typeof googleSheetsConfigSchema>;

export const googleSheetsStateSchema = z.strictObject({
  connectionStatus: googleSheetsConnectionStatusSchema,
  accountEmail: z.string().email().optional(),
  lastSyncedAt: z.string().datetime().optional(),
  lastSyncedHash: z.string().min(1).max(128).optional(),
  lastLocalRevision: z.number().int().nonnegative(),
  pendingQueue: z.array(googleSheetsSyncQueueItemSchema),
  lastError: z.string().max(400).optional(),
});

export type GoogleSheetsState = z.infer<typeof googleSheetsStateSchema>;

export type GoogleSheetsConflict = {
  localHash: string;
  remoteHash: string;
  lastSyncedHash?: string;
  remoteUpdatedAt?: string;
  message: string;
};

export type GoogleSheetsChartSpec = {
  sheetName: 'Dashboard';
  title: string;
  chartType: 'PIE' | 'COLUMN' | 'BAR';
  domainRange: { startRow: number; endRow: number; col: number };
  seriesRanges: { startRow: number; endRow: number; col: number; label: string }[];
  anchorRow: number;
  anchorCol: number;
};

export type GoogleSheetsWorkbook = {
  schemaVersion: number;
  exportedAt: string;
  dataHash: string;
  tabs: Record<GoogleSheetsTabName, (string | number | boolean)[][]>;
  charts: GoogleSheetsChartSpec[];
};

export function createDefaultGoogleSheetsConfig(): GoogleSheetsConfig {
  return { enabled: false };
}

export function createInitialGoogleSheetsState(): GoogleSheetsState {
  return {
    connectionStatus: 'disconnected',
    lastLocalRevision: 0,
    pendingQueue: [],
  };
}

/** Deterministic FNV-1a 64-bit hex hash of exported financial sheet content. */
export function computeSheetsContentHash(payload: unknown): string {
  const text = JSON.stringify(payload);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function holdingCurrentValue(h: Holding): number {
  if (h.kind === 'manual') return h.value;
  if (h.actualValue !== null) return h.actualValue;
  return h.opening + h.logs.reduce(
    (sum, e) => (e.kind === 'Deposit' ? sum + e.amount : sum - e.amount),
    0,
  );
}

function holdingInvestedValue(h: Holding): number {
  if (h.kind === 'manual') return h.invested;
  return h.opening + h.logs.reduce(
    (sum, e) => (e.kind === 'Deposit' ? sum + e.amount : sum - e.amount),
    0,
  );
}

function liabilityOutstanding(l: Liability): number {
  if (l.kind === 'recurring' && l.settlement) {
    return Math.max(0, l.settlement.balance);
  }
  const paid = l.payments.reduce((sum, p) => sum + p.amount, 0);
  return Math.max(0, l.principal - paid);
}

type SheetsChunkMarker = {
  __wwChunked: 1;
  groupId: string;
  totalChunks: number;
  totalLength: number;
  checksum: string;
};

type ChunkRowTuple = [string, number, number, number, string, string];

function encodeBoundedCell(
  tabName: string,
  rowKey: string,
  value: string,
  chunkRows: ChunkRowTuple[],
): string {
  if (value.length <= GOOGLE_SHEETS_CHUNK_MAX_CHARS) {
    return value;
  }
  const checksum = computeSheetsContentHash(value);
  const groupId = `${tabName}:${rowKey}:${checksum}`;
  const totalChunks = Math.ceil(value.length / GOOGLE_SHEETS_CHUNK_MAX_CHARS);
  for (let i = 0; i < totalChunks; i += 1) {
    const start = i * GOOGLE_SHEETS_CHUNK_MAX_CHARS;
    const slice = value.slice(start, start + GOOGLE_SHEETS_CHUNK_MAX_CHARS);
    chunkRows.push([groupId, i, totalChunks, value.length, checksum, slice]);
  }
  const marker: SheetsChunkMarker = {
    __wwChunked: 1,
    groupId,
    totalChunks,
    totalLength: value.length,
    checksum,
  };
  return JSON.stringify(marker);
}

/** Verify every cell in a workbook is safely below Google Sheets' 50,000-char limit. */
export function assertWorkbookCellLimits(
  workbook: Pick<GoogleSheetsWorkbook, 'tabs'>,
  maxChars: number = GOOGLE_SHEETS_CELL_MAX_CHARS,
): void {
  for (const [tabName, rows] of Object.entries(workbook.tabs)) {
    for (let r = 0; r < rows.length; r += 1) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      for (let c = 0; c < row.length; c += 1) {
        const len = String(row[c] ?? '').length;
        if (len > maxChars) {
          throw new Error(
            `Google Sheets cell limit exceeded in ${tabName}[${r}][${c}] (${len} > ${maxChars} characters).`,
          );
        }
      }
    }
  }
}

/** Build all financial sheets and Dashboard KPIs/category breakdowns/12-month projections. */
export function buildSheetsExportWorkbook(
  data: AppData,
  exportedAt: string,
): GoogleSheetsWorkbook {
  const chunkRows: ChunkRowTuple[] = [];
  const totalAssets = data.holdings.reduce((sum, h) => sum + Math.max(0, holdingCurrentValue(h)), 0);
  const totalLiabilities = data.liabilities.reduce((sum, l) => sum + liabilityOutstanding(l), 0);
  const netWorth = totalAssets - totalLiabilities;

  const totalIncome = data.transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpenses = data.transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalInvestedTx = data.transactions
    .filter((t) => t.type === 'invest')
    .reduce((sum, t) => sum + t.amount, 0);

  const efGoal = data.goals.find((g) => g.auto === 'ef');
  const totalGoalsTarget = data.goals.reduce((sum, g) => sum + g.target, 0);
  const totalGoalsSaved = data.goals.reduce((sum, g) => sum + g.saved, 0);

  // Category breakdown (expenses)
  const expenseByCategory = new Map<string, number>();
  for (const tx of data.transactions) {
    if (tx.type !== 'expense') continue;
    expenseByCategory.set(tx.category, (expenseByCategory.get(tx.category) ?? 0) + tx.amount);
  }
  const categoryRows = Array.from(expenseByCategory.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12);
  if (categoryRows.length === 0) {
    categoryRows.push(['No expenses recorded', 0]);
  }

  // 12-month projection using recurring budget items + monthly salary baseline
  const monthlySalary = data.settings.monthlySalary ?? 0;
  const planIncomes = (data.budgetPlan?.incomes ?? []).reduce((sum, item) => sum + item.amount, 0);
  const recurringMonthlyIncome = monthlySalary + planIncomes;
  const recurringMonthlyExpense = (data.budget?.lines ?? []).reduce(
    (sum, line) => sum + line.planned,
    0,
  );
  const recurringMonthlyEmi = data.liabilities
    .filter(
      (l): l is Extract<Liability, { kind: 'recurring' }> =>
        l.kind === 'recurring' && liabilityOutstanding(l) > 0,
    )
    .reduce((sum, l) => sum + l.emi, 0);
  const projectedMonthlyOutflow = recurringMonthlyExpense + recurringMonthlyEmi;

  const baseYear = Number(exportedAt.slice(0, 4)) || 2026;
  const baseMonth = Number(exportedAt.slice(5, 7)) || 1;
  const projectionRows: [string, number, number, number, number][] = [];
  let cumulativeSavings = netWorth;
  for (let offset = 0; offset < 12; offset += 1) {
    const mZero = (baseMonth - 1 + offset) % 12;
    const y = baseYear + Math.floor((baseMonth - 1 + offset) / 12);
    const label = `${y}-${String(mZero + 1).padStart(2, '0')}`;
    const netMonthly = recurringMonthlyIncome - projectedMonthlyOutflow;
    cumulativeSavings += netMonthly;
    projectionRows.push([
      label,
      Math.round(recurringMonthlyIncome),
      Math.round(projectedMonthlyOutflow),
      Math.round(netMonthly),
      Math.round(cumulativeSavings),
    ]);
  }

  const dashboardRows: (string | number | boolean)[][] = [
    ['WealthWise Financial Dashboard', `Exported: ${exportedAt}`, '', '', ''],
    ['Metric', 'Value', 'Notes', '', ''],
    ['Net Worth', Math.round(netWorth), 'Total Assets minus Total Liabilities', '', ''],
    ['Total Assets', Math.round(totalAssets), `${data.holdings.length} holdings`, '', ''],
    ['Total Liabilities', Math.round(totalLiabilities), `${data.liabilities.length} liabilities`, '', ''],
    ['Recorded Income (All)', Math.round(totalIncome), 'Sum of income transactions', '', ''],
    ['Recorded Expenses (All)', Math.round(totalExpenses), 'Sum of expense transactions', '', ''],
    ['Recorded Investments (All)', Math.round(totalInvestedTx), 'Sum of invest transactions', '', ''],
    ['Goals Progress', Math.round(totalGoalsSaved), `Target: ${Math.round(totalGoalsTarget)}`, '', ''],
    ['Emergency Fund', Math.round(efGoal?.saved ?? 0), `Target: ${Math.round(efGoal?.target ?? 0)}`, '', ''],
    ['Active Insurance Policies', data.policies.length, 'Policies tracked locally', '', ''],
    ['', '', '', '', ''],
    ['Expense Category Breakdown', 'Amount', '', '', ''],
    ...categoryRows.map(([cat, amt]) => [cat, Math.round(amt), '', '', '']),
    ['', '', '', '', ''],
    ['Month', 'Projected Income', 'Projected Outflow', 'Net Cash Flow', 'Projected Net Worth'],
    ...projectionRows,
  ];

  const transactionsTab: (string | number | boolean)[][] = [
    ['id', 'date', 'type', 'amount', 'category', 'note', 'sourceJson'],
    ...data.transactions.map((tx) => [
      tx.id,
      tx.date,
      tx.type,
      tx.amount,
      tx.category,
      encodeBoundedCell('Transactions', `${tx.id}:note`, tx.note, chunkRows),
      tx.source ? encodeBoundedCell('Transactions', `${tx.id}:source`, JSON.stringify(tx.source), chunkRows) : '',
    ]),
  ];

  const assetsTab: (string | number | boolean)[][] = [
    [
      'id',
      'kind',
      'name',
      'type',
      'currentValue',
      'investedAmount',
      'monthlyAmount',
      'expectedReturnPct',
      'detailsJson',
    ],
    ...data.holdings.map((h) => [
      h.id,
      h.kind,
      h.name,
      h.type,
      holdingCurrentValue(h),
      holdingInvestedValue(h),
      h.kind === 'plan' ? h.amount : 0,
      h.ratePct ?? '',
      encodeBoundedCell('Assets', h.id, JSON.stringify(h), chunkRows),
    ]),
  ];

  const liabilitiesTab: (string | number | boolean)[][] = [
    ['id', 'kind', 'name', 'type', 'principal', 'outstanding', 'emi', 'interestRatePct', 'detailsJson'],
    ...data.liabilities.map((l) => [
      l.id,
      l.kind,
      l.name,
      l.type,
      l.principal,
      liabilityOutstanding(l),
      l.kind === 'recurring' ? l.emi : 0,
      l.ratePct,
      encodeBoundedCell('Liabilities', l.id, JSON.stringify(l), chunkRows),
    ]),
  ];

  const goalsTab: (string | number | boolean)[][] = [
    ['id', 'name', 'target', 'saved', 'year', 'auto', 'linksJson'],
    ...data.goals.map((g) => [
      g.id,
      g.name,
      g.target,
      g.saved,
      g.year,
      g.auto ?? '',
      encodeBoundedCell('Goals', g.id, JSON.stringify(g.links), chunkRows),
    ]),
  ];

  const insuranceTab: (string | number | boolean)[][] = [
    ['id', 'name', 'category', 'sumAssured', 'premium', 'frequency', 'nextDueDate', 'detailsJson'],
    ...data.policies.map((p) => [
      p.id,
      p.name,
      p.kind,
      p.sumAssured ?? '',
      p.premium,
      p.frequency,
      p.startDate,
      encodeBoundedCell('Insurance', p.id, JSON.stringify(p), chunkRows),
    ]),
  ];

  const budgetTab: (string | number | boolean)[][] = [
    ['section', 'key', 'valueJson'],
    [
      'budget',
      'current',
      encodeBoundedCell('Budget', 'budget:current', data.budget ? JSON.stringify(data.budget) : 'null', chunkRows),
    ],
    [
      'budgetPlan',
      'plan',
      encodeBoundedCell('Budget', 'budgetPlan:plan', data.budgetPlan ? JSON.stringify(data.budgetPlan) : 'null', chunkRows),
    ],
    ...(data.monthBudgets ?? []).map((mb) => [
      'monthBudget',
      mb.month,
      encodeBoundedCell('Budget', `monthBudget:${mb.month}`, JSON.stringify(mb), chunkRows),
    ]),
  ];

  const efTab: (string | number | boolean)[][] = [
    ['section', 'key', 'valueJson'],
    [
      'efAllocation',
      'allocation',
      encodeBoundedCell(
        'EmergencyFund',
        'efAllocation:allocation',
        data.efAllocation ? JSON.stringify(data.efAllocation) : 'null',
        chunkRows,
      ),
    ],
    ...data.efCustomBuckets.map((bucket) => [
      'efCustomBucket',
      bucket.id,
      encodeBoundedCell('EmergencyFund', `efCustomBucket:${bucket.id}`, JSON.stringify(bucket), chunkRows),
    ]),
    ...Object.entries(data.efBucketLinks).map(([bucketId, holdingIds]) => [
      'efBucketLink',
      bucketId,
      encodeBoundedCell('EmergencyFund', `efBucketLink:${bucketId}`, JSON.stringify(holdingIds), chunkRows),
    ]),
  ];

  const dataChunksTab: (string | number | boolean)[][] = [
    ['chunkGroupId', 'chunkIndex', 'totalChunks', 'totalLength', 'checksum', 'payload'],
    ...chunkRows,
  ];

  const financialTabs = {
    Transactions: transactionsTab,
    Assets: assetsTab,
    Liabilities: liabilitiesTab,
    Goals: goalsTab,
    Insurance: insuranceTab,
    Budget: budgetTab,
    EmergencyFund: efTab,
    _DataChunks: dataChunksTab,
  };

  const profileSnapshot = {
    name: data.settings.name,
    monthlySalary: data.settings.monthlySalary,
    theme: data.settings.theme,
  };

  const dataHash = computeSheetsContentHash({
    ...financialTabs,
    profile: profileSnapshot,
  });

  const syncMetaTab: (string | number | boolean)[][] = [
    ['key', 'value'],
    ['schemaVersion', SCHEMA_VERSION],
    ['lastSyncedAt', exportedAt],
    ['dataHash', dataHash],
    ['excludedDomains', 'settings.security,notes,detectedTransactions,oauthTokens,credentials'],
    ['profileName', data.settings.name],
    ['profileMonthlySalary', data.settings.monthlySalary === null ? '' : data.settings.monthlySalary],
    ['profileTheme', data.settings.theme],
  ];

  const categoryStartRow = 13; // 0-indexed header is row 12, data starts row 13
  const categoryEndRow = categoryStartRow + categoryRows.length;
  const projStartRow = categoryEndRow + 2;
  const projEndRow = projStartRow + projectionRows.length;

  const charts: GoogleSheetsChartSpec[] = [
    {
      sheetName: 'Dashboard',
      title: 'Expense Category Breakdown',
      chartType: 'PIE',
      domainRange: { startRow: categoryStartRow, endRow: categoryEndRow, col: 0 },
      seriesRanges: [{ startRow: categoryStartRow, endRow: categoryEndRow, col: 1, label: 'Amount' }],
      anchorRow: 1,
      anchorCol: 6,
    },
    {
      sheetName: 'Dashboard',
      title: '12-Month Income vs Outflow Projection',
      chartType: 'COLUMN',
      domainRange: { startRow: projStartRow, endRow: projEndRow, col: 0 },
      seriesRanges: [
        { startRow: projStartRow, endRow: projEndRow, col: 1, label: 'Projected Income' },
        { startRow: projStartRow, endRow: projEndRow, col: 2, label: 'Projected Outflow' },
      ],
      anchorRow: 17,
      anchorCol: 6,
    },
    {
      sheetName: 'Dashboard',
      title: 'Assets vs Liabilities',
      chartType: 'BAR',
      domainRange: { startRow: 3, endRow: 5, col: 0 },
      seriesRanges: [{ startRow: 3, endRow: 5, col: 1, label: 'Value' }],
      anchorRow: 33,
      anchorCol: 6,
    },
  ];

  const workbook: GoogleSheetsWorkbook = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt,
    dataHash,
    tabs: {
      Dashboard: dashboardRows,
      ...financialTabs,
      _SyncMeta: syncMetaTab,
    },
    charts,
  };
  assertWorkbookCellLimits(workbook, GOOGLE_SHEETS_CHUNK_MAX_CHARS);
  return workbook;
}

function cellStr(row: unknown[], index: number): string {
  const val = row[index];
  if (val === null || val === undefined) return '';
  return String(val);
}

function cellNum(row: unknown[], index: number): number {
  const val = row[index];
  if (typeof val === 'number') return val;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function safeParseJson<T>(raw: string, fallback: T): T {
  if (!raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export type ParsedSheetsMeta = {
  schemaVersion?: number;
  lastSyncedAt?: string;
  dataHash?: string;
  profileName?: string;
  profileMonthlySalaryRaw?: string;
  profileThemeRaw?: string;
};

/** Read `_SyncMeta` key-value rows from a Google Sheet. */
export function parseSheetsSyncMeta(rows: unknown[][] | undefined): ParsedSheetsMeta {
  if (!rows || rows.length < 2) return {};
  const map = new Map<string, string>();
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const key = cellStr(row, 0).trim();
    const val = cellStr(row, 1).trim();
    if (key) map.set(key, val);
  }
  const schemaRaw = map.get('schemaVersion');
  const schemaVersion = schemaRaw ? Number(schemaRaw) : undefined;
  return {
    schemaVersion: Number.isFinite(schemaVersion) ? schemaVersion : undefined,
    lastSyncedAt: map.get('lastSyncedAt') || undefined,
    dataHash: map.get('dataHash') || undefined,
    ...(map.has('profileName') ? { profileName: map.get('profileName') } : {}),
    ...(map.has('profileMonthlySalary') ? { profileMonthlySalaryRaw: map.get('profileMonthlySalary') } : {}),
    ...(map.has('profileTheme') ? { profileThemeRaw: map.get('profileTheme') } : {}),
  };
}

function normalizeSheetsDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed) || !Number.isNaN(Date.parse(trimmed))) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      const year = String(parsed.getFullYear()).padStart(4, '0');
      const month = String(parsed.getMonth() + 1).padStart(2, '0');
      const day = String(parsed.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
  }
  return trimmed;
}

type ChunkGroupBucket = {
  totalChunks: number;
  totalLength: number;
  checksum: string;
  parts: Map<number, string>;
};

function buildChunkResolver(chunkRowsRaw: unknown[][] | undefined): (raw: string) => string {
  const groups = new Map<string, ChunkGroupBucket>();
  const rows = (chunkRowsRaw ?? []).slice(1);
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const groupId = cellStr(row, 0).trim();
    if (!groupId) continue;
    const chunkIndex = cellNum(row, 1);
    const totalChunks = cellNum(row, 2);
    const totalLength = cellNum(row, 3);
    const checksum = cellStr(row, 4).trim();
    const payload = cellStr(row, 5);

    if (
      !Number.isInteger(chunkIndex) ||
      !Number.isInteger(totalChunks) ||
      !Number.isInteger(totalLength) ||
      totalChunks <= 0 ||
      chunkIndex < 0 ||
      chunkIndex >= totalChunks ||
      totalLength < 0 ||
      !checksum
    ) {
      throw new Error(`Invalid Google Sheets chunk metadata in _DataChunks row ${i + 2}.`);
    }

    let bucket = groups.get(groupId);
    if (!bucket) {
      bucket = { totalChunks, totalLength, checksum, parts: new Map<number, string>() };
      groups.set(groupId, bucket);
    } else if (
      bucket.totalChunks !== totalChunks ||
      bucket.totalLength !== totalLength ||
      bucket.checksum !== checksum
    ) {
      throw new Error(`Inconsistent chunk metadata for group "${groupId}".`);
    }

    if (bucket.parts.has(chunkIndex)) {
      throw new Error(`Duplicate chunk ${chunkIndex} found for group "${groupId}".`);
    }
    bucket.parts.set(chunkIndex, payload);
  }

  return (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('{') || !trimmed.includes('"__wwChunked"')) {
      return raw;
    }
    let marker: Partial<SheetsChunkMarker>;
    try {
      marker = JSON.parse(trimmed) as Partial<SheetsChunkMarker>;
    } catch {
      return raw;
    }
    if (marker.__wwChunked !== 1 || typeof marker.groupId !== 'string') {
      return raw;
    }
    const bucket = groups.get(marker.groupId);
    if (!bucket) {
      throw new Error(`Missing _DataChunks entries for chunk group "${marker.groupId}".`);
    }
    if (
      bucket.totalChunks !== marker.totalChunks ||
      bucket.totalLength !== marker.totalLength ||
      bucket.checksum !== marker.checksum
    ) {
      throw new Error(`Chunk metadata mismatch for group "${marker.groupId}".`);
    }
    const ordered: string[] = [];
    for (let idx = 0; idx < bucket.totalChunks; idx += 1) {
      const part = bucket.parts.get(idx);
      if (part === undefined) {
        throw new Error(`Missing chunk ${idx} of ${bucket.totalChunks} for group "${marker.groupId}".`);
      }
      ordered.push(part);
    }
    const reassembled = ordered.join('');
    if (reassembled.length !== marker.totalLength) {
      throw new Error(`Chunk length mismatch for group "${marker.groupId}".`);
    }
    if (computeSheetsContentHash(reassembled) !== marker.checksum) {
      throw new Error(`Chunk integrity checksum mismatch for group "${marker.groupId}".`);
    }
    return reassembled;
  };
}

/**
 * Validate and convert Google Sheets tab rows into a standard WealthWise BackupPreviewResult
 * (preserving local security/profile settings and enabling P6 preview + 24-hour Undo import).
 */
export async function parseSheetsImportToBackupPreview(
  tabs: Partial<Record<GoogleSheetsTabName, unknown[][]>>,
  currentData: AppData,
  importedAt: string,
): Promise<ParseBackupResult> {
  try {
    const resolveCell = buildChunkResolver(tabs._DataChunks);

    const txRows = (tabs.Transactions ?? []).slice(1);
    const transactions: Transaction[] = txRows
      .filter((r) => Array.isArray(r) && cellStr(r, 0).trim().length > 0)
      .map((r) => {
        const sourceRaw = resolveCell(cellStr(r, 6));
        const source = sourceRaw ? safeParseJson<Transaction['source']>(sourceRaw, undefined) : undefined;
        return {
          id: cellStr(r, 0).trim(),
          date: normalizeSheetsDate(cellStr(r, 1)) as Transaction['date'],
          type: cellStr(r, 2).trim() as Transaction['type'],
          amount: cellNum(r, 3),
          category: cellStr(r, 4),
          note: resolveCell(cellStr(r, 5)),
          ...(source ? { source } : {}),
        };
      });

    const assetRows = (tabs.Assets ?? []).slice(1);
    const holdings: Holding[] = assetRows
      .filter((r) => Array.isArray(r) && cellStr(r, 8).trim().length > 0)
      .map((r) => {
        const parsed = JSON.parse(resolveCell(cellStr(r, 8))) as Holding;
        // Reflect direct edits to name / currentValue / expectedReturnPct in human-readable columns
        const nameOverride = cellStr(r, 2).trim();
        if (nameOverride) parsed.name = nameOverride;
        const valOverride = cellNum(r, 4);
        if (parsed.kind === 'manual' && Number.isFinite(valOverride)) {
          parsed.value = valOverride;
        }
        return parsed;
      });

    const liabilityRows = (tabs.Liabilities ?? []).slice(1);
    const liabilities: Liability[] = liabilityRows
      .filter((r) => Array.isArray(r) && cellStr(r, 8).trim().length > 0)
      .map((r) => {
        const parsed = JSON.parse(resolveCell(cellStr(r, 8))) as Liability;
        const nameOverride = cellStr(r, 2).trim();
        if (nameOverride) parsed.name = nameOverride;
        const outstandingOverride = cellNum(r, 5);
        if (parsed.kind === 'recurring' && parsed.settlement && Number.isFinite(outstandingOverride)) {
          parsed.settlement = { ...parsed.settlement, balance: outstandingOverride };
        }
        return parsed;
      });

    const goalRows = (tabs.Goals ?? []).slice(1);
    const goals: Goal[] = goalRows
      .filter((r) => Array.isArray(r) && cellStr(r, 0).trim().length > 0)
      .map((r) => {
        const autoRaw = cellStr(r, 5).trim();
        const links = safeParseJson<Goal['links']>(resolveCell(cellStr(r, 6)), []);
        return {
          id: cellStr(r, 0).trim(),
          name: cellStr(r, 1),
          target: cellNum(r, 2),
          saved: cellNum(r, 3),
          year: cellNum(r, 4),
          ...(autoRaw === 'ef' ? { auto: 'ef' as const } : {}),
          links,
        };
      });

    const policyRows = (tabs.Insurance ?? []).slice(1);
    const policies: Policy[] = policyRows
      .filter((r) => Array.isArray(r) && cellStr(r, 7).trim().length > 0)
      .map((r) => JSON.parse(resolveCell(cellStr(r, 7))) as Policy);

    const budgetRows = (tabs.Budget ?? []).slice(1);
    let budget: Budget | null = null;
    let budgetPlan: BudgetPlan | null = null;
    const monthBudgets: MonthBudget[] = [];
    for (const r of budgetRows) {
      if (!Array.isArray(r)) continue;
      const section = cellStr(r, 0).trim();
      const raw = resolveCell(cellStr(r, 2));
      if (section === 'budget') budget = safeParseJson<Budget | null>(raw, null);
      if (section === 'budgetPlan') budgetPlan = safeParseJson<BudgetPlan | null>(raw, null);
      if (section === 'monthBudget') {
        const parsedMonth = safeParseJson<MonthBudget | null>(raw, null);
        if (parsedMonth) monthBudgets.push(parsedMonth);
      }
      if (section === 'monthBudgets') {
        const legacyMonths = safeParseJson<MonthBudget[]>(raw, []);
        monthBudgets.push(...legacyMonths);
      }
    }

    const efRows = (tabs.EmergencyFund ?? []).slice(1);
    let efAllocation: EfAllocation | null = null;
    const efCustomBuckets: EfCustomBucket[] = [];
    const efBucketLinks: Record<string, string[]> = {};
    for (const r of efRows) {
      if (!Array.isArray(r)) continue;
      const section = cellStr(r, 0).trim();
      const key = cellStr(r, 1).trim();
      const raw = resolveCell(cellStr(r, 2));
      if (section === 'efAllocation') efAllocation = safeParseJson<EfAllocation | null>(raw, null);
      if (section === 'efCustomBucket') {
        const parsedBucket = safeParseJson<EfCustomBucket | null>(raw, null);
        if (parsedBucket) efCustomBuckets.push(parsedBucket);
      }
      if (section === 'efCustomBuckets') {
        efCustomBuckets.push(...safeParseJson<EfCustomBucket[]>(raw, []));
      }
      if (section === 'efBucketLink' && key) {
        efBucketLinks[key] = safeParseJson<string[]>(raw, []);
      }
      if (section === 'efBucketLinks') {
        Object.assign(efBucketLinks, safeParseJson<Record<string, string[]>>(raw, {}));
      }
    }

    const syncMeta = parseSheetsSyncMeta(tabs._SyncMeta);
    let restoredName = currentData.settings.name;
    if (syncMeta.profileName !== undefined) {
      const trimmedName = syncMeta.profileName.trim();
      if (trimmedName.length > 40) {
        return {
          ok: false,
          reason: 'invalid-data',
          message: 'Imported profile name must be 40 characters or fewer.',
        };
      }
      restoredName = trimmedName;
    }

    let restoredMonthlySalary = currentData.settings.monthlySalary;
    if (syncMeta.profileMonthlySalaryRaw !== undefined) {
      const rawSalary = syncMeta.profileMonthlySalaryRaw.trim();
      if (rawSalary === '' || rawSalary.toLowerCase() === 'null') {
        restoredMonthlySalary = null;
      } else {
        const parsedSalary = Number(rawSalary);
        if (!Number.isFinite(parsedSalary) || parsedSalary < 0.01 || parsedSalary > 1_000_000_000) {
          return {
            ok: false,
            reason: 'invalid-data',
            message: 'Imported monthly salary must be between 0.01 and 1,000,000,000.',
          };
        }
        restoredMonthlySalary = parsedSalary;
      }
    }

    let restoredTheme = currentData.settings.theme;
    if (syncMeta.profileThemeRaw !== undefined && syncMeta.profileThemeRaw !== '') {
      const matchedTheme = THEME_IDS.find((id) => id === syncMeta.profileThemeRaw);
      if (!matchedTheme) {
        return {
          ok: false,
          reason: 'invalid-data',
          message: 'Imported profile theme is invalid.',
        };
      }
      restoredTheme = matchedTheme;
    }

    const candidateData: AppData = repairEfLinkedHoldings({
      settings: {
        name: restoredName,
        monthlySalary: restoredMonthlySalary,
        theme: restoredTheme,
        onboarded:
          currentData.settings.onboarded
          || (syncMeta.profileName !== undefined && restoredName.length > 0),
      },
      transactions,
      goals,
      holdings,
      liabilities,
      policies,
      budget,
      budgetPlan,
      monthBudgets,
      efAllocation,
      efCustomBuckets,
      efBucketLinks,
    }).data;

    const digest = async (text: string) => computeSheetsContentHash(text);
    const envelope = await createBackup(candidateData, {
      exportedAt: importedAt,
      digest,
    });
    return await parseBackup(envelope, {
      digest,
      today: importedAt.slice(0, 10) as AppData['settings'] extends never ? never : `${number}-${number}-${number}`,
    });
  } catch (error) {
    return {
      ok: false,
      reason: 'not-json',
      message: error instanceof Error ? error.message : 'Could not parse Google Sheet data.',
    };
  }
}

/** Queue a local change for Google Sheets sync without duplicating the same revision. */
export function enqueueSheetsSyncChange(
  state: GoogleSheetsState,
  changeId: string,
  revision: number,
  queuedAt: string,
): GoogleSheetsState {
  const alreadyQueued = state.pendingQueue.some(
    (item) => item.changeId === changeId || item.revision === revision,
  );
  if (alreadyQueued) {
    return {
      ...state,
      lastLocalRevision: Math.max(state.lastLocalRevision, revision),
    };
  }
  return {
    ...state,
    lastLocalRevision: Math.max(state.lastLocalRevision, revision),
    pendingQueue: [
      ...state.pendingQueue,
      { changeId, revision, queuedAt, retryCount: 0 },
    ],
  };
}

/** Increment retry counts on queued items when offline or transient failure occurs. */
export function markSheetsQueueRetry(
  state: GoogleSheetsState,
  errorMessage: string,
): GoogleSheetsState {
  return {
    ...state,
    connectionStatus: state.connectionStatus === 'revoked' ? 'revoked' : 'error',
    lastError: errorMessage,
    pendingQueue: state.pendingQueue.map((item) => ({
      ...item,
      retryCount: item.retryCount + 1,
    })),
  };
}

/** Detect external spreadsheet edits made outside WealthWise before overwriting. */
export function detectSheetsConflict(params: {
  localHash: string;
  lastSyncedHash?: string;
  remoteHash?: string;
  remoteUpdatedAt?: string;
}): GoogleSheetsConflict | null {
  const { localHash, lastSyncedHash, remoteHash, remoteUpdatedAt } = params;
  if (!remoteHash || !lastSyncedHash) return null;
  if (remoteHash !== lastSyncedHash && localHash !== remoteHash) {
    return {
      localHash,
      remoteHash,
      lastSyncedHash,
      remoteUpdatedAt,
      message:
        'This Google Sheet was modified outside WealthWise since your last sync. Choose whether to keep your local WealthWise data or import the Sheet data.',
    };
  }
  return null;
}

/** Reset connection & sync state on explicit disconnect while leaving the remote Sheet untouched. */
export function resetGoogleSheetsOnDisconnect(): GoogleSheetsState {
  return createInitialGoogleSheetsState();
}

/** Detect whether persisted config still holds a legacy Apps Script Web App URL. */
export function hasLegacyAppsScriptConfig(config: GoogleSheetsConfig): boolean {
  return Boolean(config.webAppUrl) && !config.spreadsheetId;
}

/** Return config with obsolete Apps Script Web App URL metadata removed. */
export function clearLegacyAppsScriptConfig(config: GoogleSheetsConfig): GoogleSheetsConfig {
  const { webAppUrl: _removed, ...rest } = config;
  return rest;
}

const SPREADSHEET_ID_PATTERN = /^[A-Za-z0-9_-]{20,128}$/;

/** Validate a pasted Google Sheets/Drive URL or spreadsheet ID and extract the file ID safely. */
export function parseGoogleSpreadsheetUrlOrId(
  input: string,
): { ok: true; spreadsheetId: string } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a Google Sheets URL or spreadsheet ID.' };
  }

  if (SPREADSHEET_ID_PATTERN.test(trimmed)) {
    return { ok: true, spreadsheetId: trimmed };
  }

  if (!/^https:\/\//i.test(trimmed)) {
    return {
      ok: false,
      error: 'Enter a valid HTTPS Google Sheets or Google Drive URL, or a spreadsheet ID.',
    };
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (host === 'docs.google.com') {
      const match = url.pathname.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,128})/);
      if (match?.[1]) {
        return { ok: true, spreadsheetId: match[1] };
      }
    } else if (host === 'drive.google.com') {
      const pathMatch = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{20,128})/);
      if (pathMatch?.[1]) {
        return { ok: true, spreadsheetId: pathMatch[1] };
      }
      const queryId = url.searchParams.get('id')?.trim();
      if (queryId && SPREADSHEET_ID_PATTERN.test(queryId)) {
        return { ok: true, spreadsheetId: queryId };
      }
    }
    return {
      ok: false,
      error: 'Could not find a valid Google Sheets or Google Drive file ID in that URL.',
    };
  } catch {
    return { ok: false, error: 'Enter a valid Google Sheets or Google Drive URL.' };
  }
}
