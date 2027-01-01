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
  'AssetLogs',
  'Liabilities',
  'LiabilityPayments',
  'Goals',
  'GoalLinks',
  'Insurance',
  'PolicyPayments',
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
    ['id', 'date', 'type', 'amount', 'category', 'note', 'sourceKind', 'sourceParentId', 'sourceEntryId'],
    ...data.transactions.map((tx) => [
      tx.id,
      tx.date,
      tx.type,
      tx.amount,
      tx.category,
      encodeBoundedCell('Transactions', `${tx.id}:note`, tx.note, chunkRows),
      tx.source?.kind ?? '',
      tx.source?.parentId ?? '',
      tx.source?.entryId ?? '',
    ]),
  ];

  const assetLogRows: (string | number | boolean)[][] = [];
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
      'customTypeName',
      'valueAsOf',
      'frequency',
      'stepUpPct',
      'tenureYears',
      'startDate',
      'trackFrom',
      'opening',
      'actualValue',
      'actualValueDate',
      'stopDate',
      'valuationMethod',
      'compounding',
      'maturityDate',
      'latestPrice',
      'priceAsOf',
      'unitCount',
    ],
    ...data.holdings.map((h) => {
      for (const log of h.logs) {
        assetLogRows.push([
          h.id,
          log.id,
          log.date,
          log.amount,
          encodeBoundedCell('AssetLogs', `${h.id}:${log.id}:note`, log.note, chunkRows),
          log.kind,
          log.snapshotAdjustment ?? '',
          log.price ?? '',
        ]);
      }
      return [
        h.id,
        h.kind,
        h.name,
        h.type,
        holdingCurrentValue(h),
        holdingInvestedValue(h),
        h.kind === 'plan' ? h.amount : 0,
        h.ratePct ?? '',
        h.customTypeName ?? '',
        h.kind === 'manual' ? (h.valueAsOf ?? '') : '',
        h.kind === 'plan' ? h.frequency : '',
        h.kind === 'plan' ? h.stepUpPct : '',
        h.kind === 'plan' ? h.tenureYears : '',
        h.kind === 'plan' ? h.startDate : '',
        h.kind === 'plan' ? h.trackFrom : '',
        h.kind === 'plan' ? h.opening : '',
        h.kind === 'plan' ? (h.actualValue ?? '') : '',
        h.kind === 'plan' ? (h.actualValueDate ?? '') : '',
        h.kind === 'plan' ? (h.stopDate ?? '') : '',
        h.valuationMethod ?? '',
        h.compounding ?? '',
        h.maturityDate ?? '',
        h.latestPrice ?? '',
        h.priceAsOf ?? '',
        h.unitCount ?? '',
      ];
    }),
  ];
  const assetLogsTab: (string | number | boolean)[][] = [
    ['holdingId', 'id', 'date', 'amount', 'note', 'kind', 'snapshotAdjustment', 'price'],
    ...assetLogRows,
  ];

  const liabilityPaymentRows: (string | number | boolean)[][] = [];
  const liabilitiesTab: (string | number | boolean)[][] = [
    [
      'id',
      'kind',
      'name',
      'type',
      'principal',
      'outstanding',
      'emi',
      'interestRatePct',
      'customTypeName',
      'startDate',
      'tenureMonths',
      'emiStartDate',
      'settlementAsOf',
      'settlementBalance',
      'closureDate',
      'closurePaymentId',
      'closureNote',
      'closureChargeTransactionId',
      'dueDate',
    ],
    ...data.liabilities.map((l) => {
      for (const payment of l.payments) {
        liabilityPaymentRows.push([
          l.id,
          payment.id,
          payment.date,
          payment.amount,
          encodeBoundedCell('LiabilityPayments', `${l.id}:${payment.id}:note`, payment.note, chunkRows),
          payment.kind,
        ]);
      }
      return [
        l.id,
        l.kind,
        l.name,
        l.type,
        l.principal,
        liabilityOutstanding(l),
        l.kind === 'recurring' ? l.emi : 0,
        l.ratePct,
        l.customTypeName ?? '',
        l.startDate,
        l.kind === 'recurring' ? l.tenureMonths : '',
        l.kind === 'recurring' ? (l.emiStartDate ?? '') : '',
        l.kind === 'recurring' ? (l.settlement?.asOf ?? '') : '',
        l.kind === 'recurring' ? (l.settlement?.balance ?? '') : '',
        l.kind === 'recurring' ? (l.closure?.date ?? '') : '',
        l.kind === 'recurring' ? (l.closure?.paymentId ?? '') : '',
        l.kind === 'recurring' ? (l.closure?.note ?? '') : '',
        l.kind === 'recurring' ? (l.closure?.chargeTransactionId ?? '') : '',
        l.kind === 'one-time' ? (l.dueDate ?? '') : '',
      ];
    }),
  ];
  const liabilityPaymentsTab: (string | number | boolean)[][] = [
    ['liabilityId', 'id', 'date', 'amount', 'note', 'kind'],
    ...liabilityPaymentRows,
  ];

  const goalLinkRows: (string | number | boolean)[][] = [];
  const goalsTab: (string | number | boolean)[][] = [
    ['id', 'name', 'target', 'saved', 'year', 'auto'],
    ...data.goals.map((g) => {
      for (const link of g.links) {
        goalLinkRows.push([g.id, link.instrumentId, link.share ?? '']);
      }
      return [
        g.id,
        g.name,
        g.target,
        g.saved,
        g.year,
        g.auto ?? '',
      ];
    }),
  ];
  const goalLinksTab: (string | number | boolean)[][] = [
    ['goalId', 'instrumentId', 'share'],
    ...goalLinkRows,
  ];

  const policyPaymentRows: (string | number | boolean)[][] = [];
  const insuranceTab: (string | number | boolean)[][] = [
    [
      'id',
      'name',
      'category',
      'sumAssured',
      'premium',
      'frequency',
      'nextDueDate',
      'insurer',
      'customIntervalMonths',
      'status',
      'policyNumber',
      'endDate',
      'nominee',
      'note',
      'premiumYears',
      'trackFrom',
      'currentValue',
      'valueAsOf',
    ],
    ...data.policies.map((p) => {
      for (const payment of p.payments) {
        policyPaymentRows.push([
          p.id,
          payment.id,
          payment.date,
          payment.amount,
          encodeBoundedCell('PolicyPayments', `${p.id}:${payment.id}:note`, payment.note, chunkRows),
          payment.dueDate ?? '',
        ]);
      }
      return [
        p.id,
        p.name,
        p.kind,
        p.sumAssured ?? '',
        p.premium,
        p.frequency,
        p.startDate,
        p.insurer,
        p.customIntervalMonths ?? '',
        p.status,
        p.policyNumber ?? '',
        p.endDate ?? '',
        p.nominee ?? '',
        p.note ? encodeBoundedCell('Insurance', `${p.id}:note`, p.note, chunkRows) : '',
        p.premiumYears,
        p.trackFrom,
        p.currentValue ?? '',
        p.valueAsOf ?? '',
      ];
    }),
  ];
  const policyPaymentsTab: (string | number | boolean)[][] = [
    ['policyId', 'id', 'date', 'amount', 'note', 'dueDate'],
    ...policyPaymentRows,
  ];

  const budgetRowsOut: (string | number | boolean)[][] = [];
  if (data.budget) {
    budgetRowsOut.push([
      'budgetMeta', 'current', '', '', '', '', '', '', '',
      data.budget.plannedIncome ?? '', '', '', '', '', '', '', '', '',
    ]);
    for (const line of data.budget.lines) {
      budgetRowsOut.push([
        'budgetLine', 'current', '', '', line.category, '', '', '', '',
        line.planned, line.dueDay ?? '', '', '', '', '', '', '', '',
      ]);
    }
  }
  const pushPlanEntities = (
    scopeKey: string,
    incomes: BudgetPlan['incomes'],
    sections: BudgetPlan['sections'],
    items: BudgetPlan['items'],
  ) => {
    for (const inc of incomes) {
      budgetRowsOut.push([
        'income', scopeKey, inc.id, inc.name, inc.category, '', '', '', '',
        inc.amount, inc.day ?? '', inc.frequency ?? '', inc.firstDueMonth ?? '',
        inc.customInterval?.unit ?? '', inc.customInterval?.count ?? '', '', '', '',
      ]);
    }
    for (const sec of sections) {
      budgetRowsOut.push([
        'section', scopeKey, sec.id, sec.name, '', '', sec.type, sec.system ?? '',
        '', '', '', '', '', '', '', '', '', '',
      ]);
    }
    for (const item of items) {
      budgetRowsOut.push([
        'item', scopeKey, item.id, item.name, '', item.sectionId, '', '', item.mode,
        item.value, item.dueDay ?? '', item.frequency ?? '', item.firstDueMonth ?? '',
        item.customInterval?.unit ?? '', item.customInterval?.count ?? '',
        item.carryForward ?? '', item.snapshotPlanned ?? '', item.holdingId ?? '',
      ]);
    }
  };
  if (data.budgetPlan) {
    budgetRowsOut.push([
      'budgetPlanMeta', 'plan', '', '', '', '', '', '', '', '', '', '',
      data.budgetPlan.repeatFrom ?? '', '', '', data.budgetPlan.repeatMonthly, '', '',
    ]);
    pushPlanEntities('plan', data.budgetPlan.incomes, data.budgetPlan.sections, data.budgetPlan.items);
  }
  for (const mb of data.monthBudgets ?? []) {
    budgetRowsOut.push([
      'monthBudgetMeta', mb.month, '', '', '', '', '', '', mb.source,
      '', '', '', '', '', '', mb.linkedIncluded ?? '', '', '',
    ]);
    pushPlanEntities(mb.month, mb.incomes, mb.sections, mb.items);
    for (const other of mb.otherIncomes ?? []) {
      budgetRowsOut.push([
        'otherIncome', mb.month, other.id, other.name, other.category, '', '', '', '',
        other.amount, other.day ?? '', '', '', '', '', '', '', '',
      ]);
    }
  }
  const budgetTab: (string | number | boolean)[][] = [
    [
      'recordType',
      'scopeKey',
      'id',
      'name',
      'category',
      'sectionId',
      'sectionType',
      'system',
      'mode',
      'value',
      'dueDay',
      'frequency',
      'firstDueMonth',
      'intervalUnit',
      'intervalCount',
      'carryForward',
      'snapshotPlanned',
      'holdingId',
    ],
    ...budgetRowsOut,
  ];

  const efRowsOut: (string | number | boolean)[][] = [];
  if (data.efAllocation) {
    const entries = Object.entries(data.efAllocation);
    if (entries.length === 0) {
      efRowsOut.push(['efAllocationEmpty', 'allocation', '', '', '', '']);
    } else {
      for (const [bucketKey, amount] of entries) {
        efRowsOut.push(['efAllocation', bucketKey, '', amount, '', '']);
      }
    }
  }
  for (const bucket of data.efCustomBuckets) {
    efRowsOut.push(['efCustomBucket', bucket.id, bucket.name, bucket.access, bucket.marketLinked, '']);
  }
  for (const [bucketId, holdingIds] of Object.entries(data.efBucketLinks)) {
    if (holdingIds.length === 0) {
      efRowsOut.push(['efBucketLinkEmpty', bucketId, '', '', '', '']);
    } else {
      for (const holdingId of holdingIds) {
        efRowsOut.push(['efBucketLink', bucketId, '', '', '', holdingId]);
      }
    }
  }
  const efTab: (string | number | boolean)[][] = [
    ['recordType', 'key', 'name', 'valueOrAccess', 'marketLinked', 'holdingId'],
    ...efRowsOut,
  ];

  const dataChunksTab: (string | number | boolean)[][] = [
    ['chunkGroupId', 'chunkIndex', 'totalChunks', 'totalLength', 'checksum', 'payload'],
    ...chunkRows,
  ];

  const financialTabs = {
    Transactions: transactionsTab,
    Assets: assetsTab,
    AssetLogs: assetLogsTab,
    Liabilities: liabilitiesTab,
    LiabilityPayments: liabilityPaymentsTab,
    Goals: goalsTab,
    GoalLinks: goalLinksTab,
    Insurance: insuranceTab,
    PolicyPayments: policyPaymentsTab,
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

    const cellBool = (row: unknown[], index: number): boolean | undefined => {
      const val = row[index];
      if (typeof val === 'boolean') return val;
      const str = cellStr(row, index).trim().toLowerCase();
      if (str === 'true') return true;
      if (str === 'false') return false;
      return undefined;
    };
    const optStr = (row: unknown[], index: number): string | undefined => {
      const val = cellStr(row, index).trim();
      return val.length > 0 ? val : undefined;
    };
    const optNum = (row: unknown[], index: number): number | undefined => {
      if (cellStr(row, index).trim() === '') return undefined;
      const num = cellNum(row, index);
      return Number.isFinite(num) ? num : undefined;
    };

    const txHeader = (tabs.Transactions ?? [])[0] ?? [];
    const txLegacy = Array.isArray(txHeader) && cellStr(txHeader, 6).trim() === 'sourceJson';
    const txRows = (tabs.Transactions ?? []).slice(1);
    const transactions: Transaction[] = txRows
      .filter((r) => Array.isArray(r) && cellStr(r, 0).trim().length > 0)
      .map((r) => {
        let source: Transaction['source'] | undefined;
        if (txLegacy) {
          const sourceRaw = resolveCell(cellStr(r, 6));
          source = sourceRaw ? safeParseJson<Transaction['source']>(sourceRaw, undefined) : undefined;
        } else {
          const sourceKind = optStr(r, 6);
          const sourceParentId = optStr(r, 7);
          const sourceEntryId = optStr(r, 8);
          if (sourceKind && sourceParentId && sourceEntryId) {
            source = {
              kind: sourceKind as NonNullable<Transaction['source']>['kind'],
              parentId: sourceParentId,
              entryId: sourceEntryId,
            };
          }
        }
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

    const assetHeader = (tabs.Assets ?? [])[0] ?? [];
    const assetLegacy = Array.isArray(assetHeader) && cellStr(assetHeader, 8).trim() === 'detailsJson';
    const assetRows = (tabs.Assets ?? []).slice(1);
    let holdings: Holding[];
    if (assetLegacy) {
      holdings = assetRows
        .filter((r) => Array.isArray(r) && cellStr(r, 8).trim().length > 0)
        .map((r) => {
          const parsed = JSON.parse(resolveCell(cellStr(r, 8))) as Holding;
          const nameOverride = cellStr(r, 2).trim();
          if (nameOverride) parsed.name = nameOverride;
          const valOverride = cellNum(r, 4);
          if (parsed.kind === 'manual' && Number.isFinite(valOverride)) {
            parsed.value = valOverride;
          }
          return parsed;
        });
    } else {
      const logsByHolding = new Map<string, Holding['logs']>();
      for (const r of (tabs.AssetLogs ?? []).slice(1)) {
        if (!Array.isArray(r)) continue;
        const holdingId = cellStr(r, 0).trim();
        const id = cellStr(r, 1).trim();
        if (!holdingId || !id) continue;
        const list = logsByHolding.get(holdingId) ?? [];
        const snapshotAdjustment = optNum(r, 6);
        const price = optNum(r, 7);
        list.push({
          id,
          date: normalizeSheetsDate(cellStr(r, 2)),
          amount: cellNum(r, 3),
          note: resolveCell(cellStr(r, 4)),
          kind: cellStr(r, 5).trim() as 'Deposit' | 'Withdrawal',
          ...(snapshotAdjustment !== undefined ? { snapshotAdjustment } : {}),
          ...(price !== undefined ? { price } : {}),
        });
        logsByHolding.set(holdingId, list);
      }
      holdings = assetRows
        .filter((r) => Array.isArray(r) && cellStr(r, 0).trim().length > 0)
        .map((r) => {
          const id = cellStr(r, 0).trim();
          const kind = cellStr(r, 1).trim() as Holding['kind'];
          const name = cellStr(r, 2);
          const type = cellStr(r, 3).trim() as Holding['type'];
          const customTypeName = optStr(r, 8);
          const ratePct = optNum(r, 7);
          const rawValuationMethod = optStr(r, 19);
          const valuationMethod = (
            rawValuationMethod === 'balance' || rawValuationMethod === 'balanceInterest'
              ? 'manual'
              : rawValuationMethod
          ) as Holding['valuationMethod'];
          const compounding = optStr(r, 20) as Holding['compounding'];
          const maturityDateRaw = optStr(r, 21);
          const latestPrice = optNum(r, 22);
          const priceAsOfRaw = optStr(r, 23);
          const unitCount = optNum(r, 24);
          const logs = logsByHolding.get(id) ?? [];
          const sharedValuation = {
            ...(customTypeName ? { customTypeName } : {}),
            ...(valuationMethod ? { valuationMethod } : {}),
            ...(compounding ? { compounding } : {}),
            ...(maturityDateRaw ? { maturityDate: normalizeSheetsDate(maturityDateRaw) } : {}),
            ...(latestPrice !== undefined ? { latestPrice } : {}),
            ...(priceAsOfRaw ? { priceAsOf: normalizeSheetsDate(priceAsOfRaw) } : {}),
            ...(unitCount !== undefined ? { unitCount } : {}),
          };
          if (kind === 'manual') {
            const valueAsOfRaw = optStr(r, 9);
            return {
              id,
              kind: 'manual',
              name,
              type,
              invested: cellNum(r, 5),
              value: cellNum(r, 4),
              ...(valueAsOfRaw ? { valueAsOf: normalizeSheetsDate(valueAsOfRaw) } : {}),
              ...(ratePct !== undefined ? { ratePct } : {}),
              ...sharedValuation,
              logs,
            };
          }
          const actualValue = optNum(r, 16);
          const actualValueDateRaw = optStr(r, 17);
          const stopDateRaw = optStr(r, 18);
          return {
            id,
            kind: 'plan',
            name,
            type,
            frequency: cellStr(r, 10).trim() as Extract<Holding, { kind: 'plan' }>['frequency'],
            amount: cellNum(r, 6),
            ratePct: ratePct ?? 0,
            stepUpPct: cellNum(r, 11),
            tenureYears: cellNum(r, 12),
            startDate: normalizeSheetsDate(cellStr(r, 13)),
            trackFrom: normalizeSheetsDate(cellStr(r, 14)),
            opening: cellNum(r, 15),
            actualValue: actualValue ?? null,
            actualValueDate: actualValueDateRaw ? normalizeSheetsDate(actualValueDateRaw) : null,
            ...(stopDateRaw ? { stopDate: normalizeSheetsDate(stopDateRaw) } : {}),
            ...sharedValuation,
            logs,
          };
        });
    }

    const liabilityHeader = (tabs.Liabilities ?? [])[0] ?? [];
    const liabilityLegacy = Array.isArray(liabilityHeader) && cellStr(liabilityHeader, 8).trim() === 'detailsJson';
    const liabilityRows = (tabs.Liabilities ?? []).slice(1);
    let liabilities: Liability[];
    if (liabilityLegacy) {
      liabilities = liabilityRows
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
    } else {
      const paymentsByLiability = new Map<string, Liability['payments']>();
      for (const r of (tabs.LiabilityPayments ?? []).slice(1)) {
        if (!Array.isArray(r)) continue;
        const liabilityId = cellStr(r, 0).trim();
        const id = cellStr(r, 1).trim();
        if (!liabilityId || !id) continue;
        const list = paymentsByLiability.get(liabilityId) ?? [];
        list.push({
          id,
          date: normalizeSheetsDate(cellStr(r, 2)),
          amount: cellNum(r, 3),
          note: resolveCell(cellStr(r, 4)),
          kind: cellStr(r, 5).trim() as Liability['payments'][number]['kind'],
        });
        paymentsByLiability.set(liabilityId, list);
      }
      liabilities = liabilityRows
        .filter((r) => Array.isArray(r) && cellStr(r, 0).trim().length > 0)
        .map((r) => {
          const id = cellStr(r, 0).trim();
          const kind = cellStr(r, 1).trim() as Liability['kind'];
          const name = cellStr(r, 2);
          const type = cellStr(r, 3).trim() as Liability['type'];
          const customTypeName = optStr(r, 8);
          const principal = cellNum(r, 4);
          const ratePct = cellNum(r, 7);
          const startDate = normalizeSheetsDate(cellStr(r, 9));
          const payments = paymentsByLiability.get(id) ?? [];
          const base = {
            id,
            name,
            type,
            ...(customTypeName ? { customTypeName } : {}),
            principal,
            ratePct,
            startDate,
            payments,
          };
          if (kind === 'one-time') {
            const dueDateRaw = optStr(r, 18);
            return {
              ...base,
              kind: 'one-time',
              dueDate: dueDateRaw ? normalizeSheetsDate(dueDateRaw) : null,
            };
          }
          const emiStartDateRaw = optStr(r, 11);
          const settlementAsOfRaw = optStr(r, 12);
          const settlementBalance = optNum(r, 13);
          const outstandingOverride = optNum(r, 5);
          const closureDateRaw = optStr(r, 14);
          const closurePaymentId = optStr(r, 15);
          const closureNote = optStr(r, 16);
          const closureChargeTransactionId = optStr(r, 17);
          return {
            ...base,
            kind: 'recurring',
            tenureMonths: cellNum(r, 10),
            emi: cellNum(r, 6),
            ...(emiStartDateRaw ? { emiStartDate: normalizeSheetsDate(emiStartDateRaw) } : {}),
            settlement: settlementAsOfRaw && settlementBalance !== undefined
              ? {
                asOf: normalizeSheetsDate(settlementAsOfRaw),
                balance: outstandingOverride ?? settlementBalance,
              }
              : null,
            ...(closureDateRaw && closurePaymentId
              ? {
                closure: {
                  date: normalizeSheetsDate(closureDateRaw),
                  paymentId: closurePaymentId,
                  ...(closureNote ? { note: closureNote } : {}),
                  ...(closureChargeTransactionId ? { chargeTransactionId: closureChargeTransactionId } : {}),
                },
              }
              : {}),
          };
        });
    }

    const goalHeader = (tabs.Goals ?? [])[0] ?? [];
    const goalLegacy = Array.isArray(goalHeader) && cellStr(goalHeader, 6).trim() === 'linksJson';
    const goalLinksByGoal = new Map<string, Goal['links']>();
    if (!goalLegacy) {
      for (const r of (tabs.GoalLinks ?? []).slice(1)) {
        if (!Array.isArray(r)) continue;
        const goalId = cellStr(r, 0).trim();
        const instrumentId = cellStr(r, 1).trim();
        if (!goalId || !instrumentId) continue;
        const list = goalLinksByGoal.get(goalId) ?? [];
        const share = optNum(r, 2);
        list.push({
          instrumentId,
          ...(share !== undefined ? { share } : {}),
        });
        goalLinksByGoal.set(goalId, list);
      }
    }
    const goalRows = (tabs.Goals ?? []).slice(1);
    const goals: Goal[] = goalRows
      .filter((r) => Array.isArray(r) && cellStr(r, 0).trim().length > 0)
      .map((r) => {
        const id = cellStr(r, 0).trim();
        const autoRaw = cellStr(r, 5).trim();
        const links = goalLegacy
          ? safeParseJson<Goal['links']>(resolveCell(cellStr(r, 6)), [])
          : (goalLinksByGoal.get(id) ?? []);
        return {
          id,
          name: cellStr(r, 1),
          target: cellNum(r, 2),
          saved: cellNum(r, 3),
          year: cellNum(r, 4),
          ...(autoRaw === 'ef' ? { auto: 'ef' as const } : {}),
          links,
        };
      });

    const policyHeader = (tabs.Insurance ?? [])[0] ?? [];
    const policyLegacy = Array.isArray(policyHeader) && cellStr(policyHeader, 7).trim() === 'detailsJson';
    const policyRows = (tabs.Insurance ?? []).slice(1);
    let policies: Policy[];
    if (policyLegacy) {
      policies = policyRows
        .filter((r) => Array.isArray(r) && cellStr(r, 7).trim().length > 0)
        .map((r) => JSON.parse(resolveCell(cellStr(r, 7))) as Policy);
    } else {
      const paymentsByPolicy = new Map<string, Policy['payments']>();
      for (const r of (tabs.PolicyPayments ?? []).slice(1)) {
        if (!Array.isArray(r)) continue;
        const policyId = cellStr(r, 0).trim();
        const id = cellStr(r, 1).trim();
        if (!policyId || !id) continue;
        const list = paymentsByPolicy.get(policyId) ?? [];
        const dueDateRaw = optStr(r, 5);
        list.push({
          id,
          date: normalizeSheetsDate(cellStr(r, 2)),
          amount: cellNum(r, 3),
          note: resolveCell(cellStr(r, 4)),
          ...(dueDateRaw ? { dueDate: normalizeSheetsDate(dueDateRaw) } : {}),
        });
        paymentsByPolicy.set(policyId, list);
      }
      policies = policyRows
        .filter((r) => Array.isArray(r) && cellStr(r, 0).trim().length > 0)
        .map((r) => {
          const id = cellStr(r, 0).trim();
          const sumAssured = optNum(r, 3);
          const customIntervalMonths = optNum(r, 8);
          const policyNumber = optStr(r, 10);
          const endDateRaw = optStr(r, 11);
          const nominee = optStr(r, 12);
          const noteRaw = resolveCell(cellStr(r, 13));
          const currentValue = optNum(r, 16);
          const valueAsOfRaw = optStr(r, 17);
          return {
            id,
            name: cellStr(r, 1),
            kind: cellStr(r, 2).trim() as Policy['kind'],
            ...(sumAssured !== undefined ? { sumAssured } : {}),
            premium: cellNum(r, 4),
            frequency: cellStr(r, 5).trim() as Policy['frequency'],
            startDate: normalizeSheetsDate(cellStr(r, 6)),
            insurer: cellStr(r, 7),
            ...(customIntervalMonths !== undefined ? { customIntervalMonths } : {}),
            status: cellStr(r, 9).trim() as Policy['status'],
            ...(policyNumber ? { policyNumber } : {}),
            ...(endDateRaw ? { endDate: normalizeSheetsDate(endDateRaw) } : {}),
            ...(nominee ? { nominee } : {}),
            ...(noteRaw ? { note: noteRaw } : {}),
            premiumYears: cellNum(r, 14),
            trackFrom: normalizeSheetsDate(cellStr(r, 15)),
            currentValue: currentValue ?? null,
            valueAsOf: valueAsOfRaw ? normalizeSheetsDate(valueAsOfRaw) : null,
            payments: paymentsByPolicy.get(id) ?? [],
          };
        });
    }

    const budgetHeader = (tabs.Budget ?? [])[0] ?? [];
    const budgetLegacy = Array.isArray(budgetHeader) && cellStr(budgetHeader, 2).trim() === 'valueJson';
    const budgetRows = (tabs.Budget ?? []).slice(1);
    let budget: Budget | null = null;
    let budgetPlan: BudgetPlan | null = null;
    const monthBudgets: MonthBudget[] = [];
    if (budgetLegacy) {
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
    } else {
      const ensureBudget = (): Budget => {
        if (!budget) budget = { plannedIncome: null, lines: [] };
        return budget;
      };
      const ensureBudgetPlan = (): BudgetPlan => {
        if (!budgetPlan) budgetPlan = { incomes: [], sections: [], items: [], repeatMonthly: false, repeatFrom: null };
        return budgetPlan;
      };
      const monthMap = new Map<string, MonthBudget>();
      const ensureMonth = (month: string): MonthBudget => {
        const existing = monthMap.get(month);
        if (existing) return existing;
        const created: MonthBudget = { month, source: 'plan', incomes: [], sections: [], items: [] };
        monthMap.set(month, created);
        monthBudgets.push(created);
        return created;
      };
      for (const r of budgetRows) {
        if (!Array.isArray(r)) continue;
        const recordType = cellStr(r, 0).trim();
        const scopeKey = cellStr(r, 1).trim();
        if (!recordType) continue;
        if (recordType === 'budgetMeta') {
          const existingBudget = ensureBudget();
          existingBudget.plannedIncome = optNum(r, 9) ?? null;
        } else if (recordType === 'budgetLine') {
          const dueDay = optNum(r, 10);
          ensureBudget().lines.push({
            category: cellStr(r, 4),
            planned: cellNum(r, 9),
            ...(dueDay !== undefined ? { dueDay } : {}),
          });
        } else if (recordType === 'budgetPlanMeta') {
          const existingPlan = ensureBudgetPlan();
          existingPlan.repeatMonthly = cellBool(r, 15) ?? false;
          existingPlan.repeatFrom = optStr(r, 12) ?? null;
        } else if (recordType === 'monthBudgetMeta') {
          const mb = ensureMonth(scopeKey);
          mb.source = (optStr(r, 8) as MonthBudget['source']) ?? 'plan';
          const linkedIncluded = cellBool(r, 15);
          if (linkedIncluded !== undefined) mb.linkedIncluded = linkedIncluded;
        } else if (recordType === 'income') {
          const day = optNum(r, 10);
          const frequency = optStr(r, 11) as BudgetPlan['incomes'][number]['frequency'];
          const firstDueMonth = optStr(r, 12);
          const intervalUnit = optStr(r, 13) as NonNullable<BudgetPlan['incomes'][number]['customInterval']>['unit'] | undefined;
          const intervalCount = optNum(r, 14);
          const incomeObj: BudgetPlan['incomes'][number] = {
            id: cellStr(r, 2).trim(),
            name: cellStr(r, 3),
            category: cellStr(r, 4),
            amount: cellNum(r, 9),
            ...(day !== undefined ? { day } : {}),
            ...(frequency ? { frequency } : {}),
            ...(firstDueMonth ? { firstDueMonth } : {}),
            ...(intervalUnit && intervalCount !== undefined ? { customInterval: { unit: intervalUnit, count: intervalCount } } : {}),
          };
          if (scopeKey === 'plan') {
            if (!budgetPlan) budgetPlan = { incomes: [], sections: [], items: [], repeatMonthly: false, repeatFrom: null };
            budgetPlan.incomes.push(incomeObj);
          } else {
            ensureMonth(scopeKey).incomes.push(incomeObj);
          }
        } else if (recordType === 'otherIncome') {
          const mb = ensureMonth(scopeKey);
          if (!mb.otherIncomes) mb.otherIncomes = [];
          const day = optNum(r, 10);
          mb.otherIncomes.push({
            id: cellStr(r, 2).trim(),
            name: cellStr(r, 3),
            category: cellStr(r, 4),
            amount: cellNum(r, 9),
            ...(day !== undefined ? { day } : {}),
          });
        } else if (recordType === 'section') {
          const system = optStr(r, 7) as BudgetPlan['sections'][number]['system'];
          const secObj: BudgetPlan['sections'][number] = {
            id: cellStr(r, 2).trim(),
            name: cellStr(r, 3),
            type: cellStr(r, 6).trim() as BudgetPlan['sections'][number]['type'],
            ...(system ? { system } : {}),
          };
          if (scopeKey === 'plan') {
            if (!budgetPlan) budgetPlan = { incomes: [], sections: [], items: [], repeatMonthly: false, repeatFrom: null };
            budgetPlan.sections.push(secObj);
          } else {
            ensureMonth(scopeKey).sections.push(secObj);
          }
        } else if (recordType === 'item') {
          const dueDay = optNum(r, 10);
          const frequency = optStr(r, 11) as BudgetPlan['items'][number]['frequency'];
          const firstDueMonth = optStr(r, 12);
          const intervalUnit = optStr(r, 13) as NonNullable<BudgetPlan['items'][number]['customInterval']>['unit'] | undefined;
          const intervalCount = optNum(r, 14);
          const carryForward = cellBool(r, 15);
          const snapshotPlanned = optNum(r, 16);
          const holdingId = optStr(r, 17);
          const itemObj: BudgetPlan['items'][number] = {
            id: cellStr(r, 2).trim(),
            sectionId: cellStr(r, 5).trim(),
            name: cellStr(r, 3),
            mode: cellStr(r, 8).trim() as BudgetPlan['items'][number]['mode'],
            value: cellNum(r, 9),
            ...(dueDay !== undefined ? { dueDay } : {}),
            ...(frequency ? { frequency } : {}),
            ...(firstDueMonth ? { firstDueMonth } : {}),
            ...(intervalUnit && intervalCount !== undefined ? { customInterval: { unit: intervalUnit, count: intervalCount } } : {}),
            ...(carryForward !== undefined ? { carryForward } : {}),
            ...(snapshotPlanned !== undefined ? { snapshotPlanned } : {}),
            ...(holdingId ? { holdingId } : {}),
          };
          if (scopeKey === 'plan') {
            if (!budgetPlan) budgetPlan = { incomes: [], sections: [], items: [], repeatMonthly: false, repeatFrom: null };
            budgetPlan.items.push(itemObj);
          } else {
            ensureMonth(scopeKey).items.push(itemObj);
          }
        }
      }
    }

    const efHeader = (tabs.EmergencyFund ?? [])[0] ?? [];
    const efLegacy = Array.isArray(efHeader) && cellStr(efHeader, 2).trim() === 'valueJson';
    const efRows = (tabs.EmergencyFund ?? []).slice(1);
    let efAllocation: EfAllocation | null = null;
    const efCustomBuckets: EfCustomBucket[] = [];
    const efBucketLinks: Record<string, string[]> = {};
    if (efLegacy) {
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
    } else {
      for (const r of efRows) {
        if (!Array.isArray(r)) continue;
        const recordType = cellStr(r, 0).trim();
        const key = cellStr(r, 1).trim();
        if (!recordType) continue;
        if (recordType === 'efAllocationEmpty') {
          if (!efAllocation) efAllocation = {};
        } else if (recordType === 'efAllocation' && key) {
          if (!efAllocation) efAllocation = {};
          efAllocation[key] = cellNum(r, 3);
        } else if (recordType === 'efCustomBucket' && key) {
          efCustomBuckets.push({
            id: key,
            name: cellStr(r, 2),
            access: cellStr(r, 3).trim() as EfCustomBucket['access'],
            marketLinked: cellBool(r, 4) ?? false,
          });
        } else if (recordType === 'efBucketLinkEmpty' && key) {
          if (!efBucketLinks[key]) efBucketLinks[key] = [];
        } else if (recordType === 'efBucketLink' && key) {
          const holdingId = cellStr(r, 5).trim();
          if (holdingId) {
            if (!efBucketLinks[key]) efBucketLinks[key] = [];
            efBucketLinks[key].push(holdingId);
          }
        }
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
