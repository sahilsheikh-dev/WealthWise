import { buildDemoData } from '../../mock/demoData';
import { emptyAppData } from '../actions';
import {
  assertWorkbookCellLimits,
  buildSheetsExportWorkbook,
  clearLegacyAppsScriptConfig,
  createDefaultGoogleSheetsConfig,
  createInitialGoogleSheetsState,
  detectSheetsConflict,
  enqueueSheetsSyncChange,
  hasLegacyAppsScriptConfig,
  markSheetsQueueRetry,
  parseGoogleSpreadsheetUrlOrId,
  parseSheetsImportToBackupPreview,
  parseSheetsSyncMeta,
  resetGoogleSheetsOnDisconnect,
} from '../googleSheets';

describe('googleSheets domain model', () => {
  it('builds financial tabs, Dashboard KPIs/projections/charts, and excludes security settings', () => {
    const data = emptyAppData('2026-12-01');
    data.settings = {
      ...data.settings,
      name: 'Owner',
      monthlySalary: 100_000,
    };
    data.transactions.push({
      id: 'tx-1',
      type: 'expense',
      amount: 2500,
      category: 'Groceries',
      note: 'Weekly groceries',
      date: '2026-12-01',
    });

    const workbook = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');
    expect(workbook.tabs.Dashboard[0][0]).toBe('WealthWise Financial Dashboard');
    expect(workbook.tabs.Transactions).toHaveLength(2);
    expect(workbook.tabs.Transactions[1]).toContain('Groceries');
    expect(workbook.charts).toHaveLength(3);
    expect(workbook.charts.map((c) => c.chartType)).toEqual(['PIE', 'COLUMN', 'BAR']);

    const syncMeta = parseSheetsSyncMeta(workbook.tabs._SyncMeta);
    expect(syncMeta.dataHash).toBe(workbook.dataHash);
    expect(JSON.stringify(workbook.tabs)).not.toContain('passphrase');
  });

  it('validates and previews imported Google Sheet data while preserving local settings', async () => {
    const data = emptyAppData('2026-12-01');
    data.settings = {
      ...data.settings,
      name: 'Local Owner',
      monthlySalary: 85_000,
    };
    data.transactions.push({
      id: 'tx-import-1',
      type: 'income',
      amount: 50_000,
      category: 'Salary',
      note: 'December salary',
      date: '2026-12-01',
    });

    const workbook = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');
    // Simulate an external edit to transaction amount in Google Sheets
    workbook.tabs.Transactions[1][3] = 55_000;

    const preview = await parseSheetsImportToBackupPreview(
      workbook.tabs,
      data,
      '2026-12-12T05:00:00.000Z',
    );
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.data.transactions[0].amount).toBe(55_000);
      expect(preview.data.settings.name).toBe('Local Owner');
    }
  });

  it('queues local changes idempotently, increments retry on error, detects conflicts, and resets on disconnect', () => {
    let state = createInitialGoogleSheetsState();
    state = enqueueSheetsSyncChange(state, 'chg-1', 1, '2026-12-12T04:00:00.000Z');
    state = enqueueSheetsSyncChange(state, 'chg-1', 1, '2026-12-12T04:01:00.000Z');
    expect(state.pendingQueue).toHaveLength(1);

    state = markSheetsQueueRetry(state, 'Offline');
    expect(state.connectionStatus).toBe('error');
    expect(state.pendingQueue[0].retryCount).toBe(1);

    const conflict = detectSheetsConflict({
      localHash: 'aaaa',
      lastSyncedHash: '0000',
      remoteHash: 'bbbb',
      remoteUpdatedAt: '2026-12-12T04:05:00.000Z',
    });
    expect(conflict).not.toBeNull();
    expect(conflict?.message).toContain('modified outside WealthWise');

    expect(
      detectSheetsConflict({
        localHash: 'aaaa',
        lastSyncedHash: '0000',
        remoteHash: '0000',
      }),
    ).toBeNull();

    const disconnected = resetGoogleSheetsOnDisconnect();
    expect(disconnected.connectionStatus).toBe('disconnected');
    expect(disconnected.pendingQueue).toEqual([]);
  });

  it('exports and round-trips holdings, liabilities, goals, policies, budget, and EF allocations', async () => {
    const data = buildDemoData('2026-12-01');

    const workbook = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');
    const preview = await parseSheetsImportToBackupPreview(
      workbook.tabs,
      data,
      '2026-12-12T05:00:00.000Z',
    );
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.data.holdings.length).toBe(data.holdings.length);
      expect(preview.data.liabilities.length).toBe(data.liabilities.length);
      expect(preview.data.policies.length).toBe(data.policies.length);
      expect(preview.data.goals.length).toBe(data.goals.length);
    }

    expect(parseSheetsSyncMeta(undefined)).toEqual({});
    expect(parseSheetsSyncMeta([['key', 'value'], ['schemaVersion', 'not-a-num'], ['', 'ignored']])).toEqual({
      schemaVersion: undefined,
      lastSyncedAt: undefined,
      dataHash: undefined,
    });

    const revokedRetry = markSheetsQueueRetry(
      { ...createInitialGoogleSheetsState(), connectionStatus: 'revoked' },
      'Revoked',
    );
    expect(revokedRetry.connectionStatus).toBe('revoked');

    const badPreview = await parseSheetsImportToBackupPreview(
      { Assets: [['id'], ['bad', 'manual', 'n', 'Other', '0', '0', '0', '', '{bad-json']] },
      data,
      '2026-12-12T05:00:00.000Z',
    );
    expect(badPreview.ok).toBe(false);

    // Exercise string-number cells, empty cells, tx.source, Withdrawal entries, and malformed JSON fallbacks
    const withSource = buildDemoData('2026-12-01');
    withSource.holdings.push({
      id: 'h-with-wd',
      kind: 'plan',
      name: 'RD Plan',
      type: 'Recurring deposit',
      amount: 2000,
      ratePct: 7,
      stepUpPct: 0,
      tenureYears: 3,
      startDate: '2026-01-01',
      trackFrom: '2026-01-01',
      opening: 0,
      actualValue: null,
      actualValueDate: null,
      frequency: 'monthly',
      logs: [
        { id: 'ew-1', date: '2026-02-01', amount: 2000, kind: 'Deposit', note: '' },
        { id: 'ew-2', date: '2026-03-01', amount: 500, kind: 'Withdrawal', note: '' },
      ],
    });
    withSource.budget = {
      plannedIncome: 10000,
      lines: [{ category: 'Groceries', planned: 4000, dueDay: 1 }],
    };
    withSource.budgetPlan = {
      incomes: [{ id: 'bi-1', name: 'Side Income', category: 'Salary', amount: 3000, day: 1, frequency: 'monthly' }],
      sections: [],
      items: [],
      repeatMonthly: true,
      repeatFrom: '2026-12',
    };
    withSource.liabilities.push({
      id: 'l-rec',
      kind: 'recurring',
      name: 'Bike Loan',
      type: 'Car loan',
      principal: 50_000,
      ratePct: 10,
      startDate: '2026-01-01',
      tenureMonths: 24,
      emi: 2500,
      settlement: { asOf: '2026-12-01', balance: 25_000 },
      payments: [],
    });
    const wbWithBudget = buildSheetsExportWorkbook(withSource, 'invalid-date');
    expect(wbWithBudget.tabs.Dashboard.length).toBeGreaterThan(10);

    const validData = buildDemoData('2026-12-01');
    const wbSrc = buildSheetsExportWorkbook(validData, '2026-12-12T04:00:00.000Z');
    wbSrc.tabs.Transactions[1][3] = String(wbSrc.tabs.Transactions[1][3]);
    const parsedClean = await parseSheetsImportToBackupPreview(
      wbSrc.tabs,
      validData,
      '2026-12-12T05:00:00.000Z',
    );
    expect(parsedClean.ok).toBe(true);

    wbSrc.tabs.Assets[1][2] = '';
    wbSrc.tabs.Assets[1][4] = 'not-a-num';
    wbSrc.tabs.Liabilities[1][2] = '';
    wbSrc.tabs.Liabilities[1][5] = 'not-a-num';
    wbSrc.tabs.Goals.push(['g-extra-test', 'Trip', '5000', '1000', '2027', '', '{bad']);
    wbSrc.tabs.Budget.push(['other', 'ignored', 'null']);
    wbSrc.tabs.Budget.push(null as unknown as (string | number | boolean)[]);
    wbSrc.tabs.EmergencyFund.push(['other', 'ignored', 'null']);
    wbSrc.tabs.EmergencyFund.push(null as unknown as (string | number | boolean)[]);
    wbSrc.tabs.Transactions.push(['', '', '', '', '', '', '']);
    await parseSheetsImportToBackupPreview(
      wbSrc.tabs,
      validData,
      '2026-12-12T05:00:00.000Z',
    );
    await parseSheetsImportToBackupPreview(
      {
        Assets: [
          ['id', 'kind', 'name', 'type', 'currentValue', 'investedAmount', 'monthlyContribution', 'notes', 'rawJson'],
          [
            'h-manual-1',
            'manual',
            'Gold Bar',
            'Gold',
            5000,
            4000,
            0,
            '',
            JSON.stringify({
              id: 'h-manual-1',
              kind: 'manual',
              name: 'Gold Bar',
              type: 'Gold',
              value: 4500,
              invested: 4000,
              logs: [],
            }),
          ],
        ],
        Liabilities: [
          ['id', 'kind', 'name', 'type', 'principal', 'outstanding', 'emi', 'interestRate', 'rawJson'],
          [
            'l-1',
            'recurring',
            'Auto Loan',
            'Car loan',
            10000,
            5000,
            500,
            9,
            JSON.stringify({
              id: 'l-1',
              kind: 'recurring',
              name: 'Auto Loan',
              type: 'Car loan',
              principal: 10000,
              ratePct: 9,
              startDate: '2026-01-01',
              tenureMonths: 24,
              emi: 500,
              settlement: { asOf: '2026-12-01', balance: 6000 },
              payments: [],
            }),
          ],
        ],
      },
      validData,
      '2026-12-12T05:00:00.000Z',
    );
    expect(detectSheetsConflict({ localHash: 'a', lastSyncedHash: 'b' })).toBeNull();
    expect(
      enqueueSheetsSyncChange(
        enqueueSheetsSyncChange(createInitialGoogleSheetsState(), 'c1', 1, '2026-12-12T04:00:00.000Z'),
        'c2',
        2,
        '2026-12-12T04:01:00.000Z',
      ).pendingQueue,
    ).toHaveLength(2);
  });

  it('detects and clears legacy Apps Script config cleanly on migration', () => {
    const legacy = {
      ...createDefaultGoogleSheetsConfig(),
      enabled: true,
      webAppUrl: 'https://script.google.com/macros/s/legacy/exec',
    };
    expect(hasLegacyAppsScriptConfig(legacy)).toBe(true);

    const cleared = clearLegacyAppsScriptConfig(legacy);
    expect(cleared.webAppUrl).toBeUndefined();
    expect(hasLegacyAppsScriptConfig(cleared)).toBe(false);
    expect(cleared.enabled).toBe(true);
  });

  it('normalizes Google Sheets Date-serialized ISO timestamps on Transactions import', async () => {
    const validData = buildDemoData('2026-12-01');
    const wb = buildSheetsExportWorkbook(validData, '2026-12-12T04:00:00.000Z');
    wb.tabs.Transactions[1][1] = '2026-12-11T18:30:00.000Z';
    const preview = await parseSheetsImportToBackupPreview(
      wb.tabs,
      validData,
      '2026-12-12T10:00:00.000Z',
    );
    expect(preview).toMatchObject({ ok: true });
    if (preview.ok) {
      expect(preview.data.transactions[0]?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('splits >50,000-character payloads into bounded ordered chunks with integrity checks and round-trips', async () => {
    const data = buildDemoData('2026-12-01');
    const templateMonth = data.monthBudgets?.[0];
    expect(templateMonth).toBeDefined();

    // 1. Large monthBudgets array (> 60 KB if monolithic)
    data.monthBudgets = Array.from({ length: 120 }, (_, idx) => {
      const year = 2016 + Math.floor(idx / 12);
      const month = String((idx % 12) + 1).padStart(2, '0');
      const ym = `${year}-${month}` as `${number}-${number}`;
      return {
        ...templateMonth!,
        month: ym,
      };
    });

    // 2. Single holding with > 60,000-char detailsJson (1,200 SIP logs)
    const templatePlan = data.holdings.find((h) => h.kind === 'plan');
    expect(templatePlan).toBeDefined();
    const existingLogs = templatePlan && templatePlan.kind === 'plan' ? templatePlan.logs.length : 0;
    if (templatePlan && templatePlan.kind === 'plan') {
      templatePlan.logs = [
        ...templatePlan.logs,
        ...Array.from({ length: 1200 }, (_, i) => ({
          id: `log-extra-${i}`,
          date: '2026-01-01',
          kind: 'Deposit' as const,
          amount: 5000,
          note: `Monthly contribution #${i} with extra padding text`,
        })),
      ];
    }

    // 3. Transaction with valid <=200-char note
    data.transactions.push({
      id: 'tx-long-note',
      type: 'expense',
      amount: 1999,
      category: 'Other',
      note: 'N'.repeat(180),
      date: '2026-12-01',
    });

    const wb = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');
    // Every single cell across every tab must be <= 40,000 chars (safely below 50,000)
    for (const rows of Object.values(wb.tabs)) {
      for (const row of rows) {
        for (const cell of row) {
          expect(String(cell).length).toBeLessThanOrEqual(40_000);
        }
      }
    }

    // monthBudgets must use per-month normalized rows instead of a monolithic single cell
    expect(wb.tabs.Budget.some((r) => r[0] === 'monthBudgetMeta')).toBe(true);
    // 1,200 SIP logs are stored as individual AssetLogs rows rather than a chunked JSON blob
    expect(wb.tabs.AssetLogs.length).toBeGreaterThanOrEqual(1201);

    // Shuffled AssetLogs and _DataChunks must still reassemble cleanly
    const shuffledTabs = {
      ...wb.tabs,
      AssetLogs: [wb.tabs.AssetLogs[0], ...wb.tabs.AssetLogs.slice(1).reverse()],
      _DataChunks: [wb.tabs._DataChunks[0], ...wb.tabs._DataChunks.slice(1).reverse()],
    };
    const preview = await parseSheetsImportToBackupPreview(
      shuffledTabs,
      emptyAppData('2026-12-01'),
      '2026-12-12T05:00:00.000Z',
    );
    expect(preview).toMatchObject({ ok: true });
    if (preview.ok) {
      expect(preview.data.monthBudgets).toHaveLength(120);
      const restoredPlan = preview.data.holdings.find((h) => h.id === templatePlan?.id);
      expect(restoredPlan?.kind === 'plan' ? restoredPlan.logs : []).toHaveLength(existingLogs + 1200);
      const restoredLongTx = preview.data.transactions.find((t) => t.id === 'tx-long-note');
      expect(restoredLongTx?.note).toHaveLength(180);
    }

    // Idempotent repeated export produces identical tabs and dataHash
    const wbRepeat = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');
    expect(wbRepeat.dataHash).toBe(wb.dataHash);
    expect(wbRepeat.tabs).toEqual(wb.tabs);
  });

  it('rejects missing, duplicate, corrupted, or incomplete chunked imports without applying partial data', async () => {
    const data = emptyAppData('2026-12-01');
    data.transactions.push({
      id: 'tx-chunk-fail',
      type: 'expense',
      amount: 500,
      category: 'Other',
      note: 'Z'.repeat(55000),
      date: '2026-12-01',
    });
    const wb = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');

    // Missing chunk
    const missingChunkTabs = {
      ...wb.tabs,
      _DataChunks: wb.tabs._DataChunks.slice(0, -1),
    };
    expect((await parseSheetsImportToBackupPreview(missingChunkTabs, data, '2026-12-12T05:00:00.000Z')).ok).toBe(false);

    // Duplicate chunk
    const dupChunkTabs = {
      ...wb.tabs,
      _DataChunks: [...wb.tabs._DataChunks, wb.tabs._DataChunks[1]],
    };
    expect((await parseSheetsImportToBackupPreview(dupChunkTabs, data, '2026-12-12T05:00:00.000Z')).ok).toBe(false);

    // Corrupted chunk checksum / payload
    const corruptedRows = wb.tabs._DataChunks.map((row, idx) =>
      idx === 1 ? [row[0], row[1], row[2], row[3], row[4], `${String(row[5]).slice(0, -1)}X`] : row,
    );
    expect(
      (await parseSheetsImportToBackupPreview({ ...wb.tabs, _DataChunks: corruptedRows }, data, '2026-12-12T05:00:00.000Z')).ok,
    ).toBe(false);

    // Missing _DataChunks tab altogether
    const { _DataChunks: _omitted, ...withoutChunksTab } = wb.tabs;
    expect((await parseSheetsImportToBackupPreview(withoutChunksTab, data, '2026-12-12T05:00:00.000Z')).ok).toBe(false);

    // Invalid chunk metadata row (-1 index) and assertWorkbookCellLimits guard
    expect(
      (
        await parseSheetsImportToBackupPreview(
          {
            ...wb.tabs,
            _DataChunks: [
              wb.tabs._DataChunks[0],
              ['bad-group', -1, 1, 10, 'abc', 'payload'],
            ],
          },
          data,
          '2026-12-12T05:00:00.000Z',
        )
      ).ok,
    ).toBe(false);

    expect(() =>
      assertWorkbookCellLimits({
        tabs: {
          ...wb.tabs,
          Transactions: [['id', 'note'], ['t1', 'X'.repeat(50_001)]],
        },
      }),
    ).toThrow(/cell limit exceeded/i);
  });

  it('preserves compatibility with legacy single-cell Budget and EmergencyFund sheets', async () => {
    const demo = buildDemoData('2026-12-01');
    const wb = buildSheetsExportWorkbook(demo, '2026-12-12T04:00:00.000Z');
    const legacyTabs = {
      ...wb.tabs,
      Budget: [
        ['section', 'key', 'valueJson'],
        ['budget', 'current', demo.budget ? JSON.stringify(demo.budget) : 'null'],
        ['budgetPlan', 'plan', demo.budgetPlan ? JSON.stringify(demo.budgetPlan) : 'null'],
        ['monthBudgets', 'months', JSON.stringify(demo.monthBudgets ?? [])],
      ],
      EmergencyFund: [
        ['section', 'key', 'valueJson'],
        ['efAllocation', 'allocation', demo.efAllocation ? JSON.stringify(demo.efAllocation) : 'null'],
        ['efCustomBuckets', 'buckets', JSON.stringify(demo.efCustomBuckets)],
        ['efBucketLinks', 'links', JSON.stringify(demo.efBucketLinks)],
      ],
    };

    const preview = await parseSheetsImportToBackupPreview(legacyTabs, emptyAppData('2026-12-01'), '2026-12-12T05:00:00.000Z');
    expect(preview).toMatchObject({ ok: true });
    if (preview.ok) {
      expect(preview.data.monthBudgets).toHaveLength(demo.monthBudgets?.length ?? 0);
      expect(preview.data.efCustomBuckets).toEqual(demo.efCustomBuckets);
      expect(preview.data.efBucketLinks).toEqual(demo.efBucketLinks);
    }
  });

  it('round-trips Google Sheets imports containing budget-income and budget-item composite colon entryIds', async () => {
    const data = buildDemoData('2026-12-01');
    data.transactions.push(
      {
        id: 'tx-gs-income-colon',
        type: 'income',
        amount: 5000,
        category: 'Reimbursement',
        note: 'Wifi Reimbursement',
        date: '2026-12-12',
        source: {
          kind: 'budget-income',
          parentId: 'inc-wifi',
          entryId: 'income:2026-12:inc-wifi',
        },
      },
      {
        id: 'tx-gs-item-colon',
        type: 'expense',
        amount: 1200,
        category: 'Utilities',
        note: 'Fiber bill',
        date: '2026-12-12',
        source: {
          kind: 'budget-item',
          parentId: 'item-fiber',
          entryId: 'budget:2026-12:item-fiber:2026-12-15',
        },
      },
    );

    const wb = buildSheetsExportWorkbook(data, '2026-12-12T10:00:00.000Z');
    const preview = await parseSheetsImportToBackupPreview(
      wb.tabs,
      emptyAppData('2026-12-01'),
      '2026-12-12T10:05:00.000Z',
    );
    expect(preview).toMatchObject({ ok: true });
    if (preview.ok) {
      expect(preview.data.transactions.find((t) => t.id === 'tx-gs-income-colon')?.source?.entryId).toBe(
        'income:2026-12:inc-wifi',
      );
      expect(preview.data.transactions.find((t) => t.id === 'tx-gs-item-colon')?.source?.entryId).toBe(
        'budget:2026-12:item-fiber:2026-12-15',
      );
    }
  });

  it('repairs stale efBucketLinks referencing removed holdings during Google Sheets import', async () => {
    const data = buildDemoData('2026-12-01');
    const wb = buildSheetsExportWorkbook(data, '2026-12-12T10:00:00.000Z');
    // Replace efBucketLinks.cash with a stale holding ID (mirroring removed asset / pre-hydration link)
    wb.tabs.EmergencyFund = wb.tabs.EmergencyFund.filter(
      (r) => !(r[0] === 'efBucketLink' && r[1] === 'cash'),
    );
    wb.tabs.EmergencyFund.push(['efBucketLink', 'cash', '', '', '', 'missing-holding-id']);

    const preview = await parseSheetsImportToBackupPreview(
      wb.tabs,
      emptyAppData('2026-12-01'),
      '2026-12-12T10:05:00.000Z',
    );
    expect(preview).toMatchObject({ ok: true });
    if (preview.ok) {
      expect(preview.data.efBucketLinks.cash).toEqual([]);
      expect(preview.data.efBucketLinks.bank).toEqual(data.efBucketLinks.bank);
    }
  });

  it('validates and extracts spreadsheet IDs from Google Sheets/Drive URLs and raw IDs', () => {
    expect(
      parseGoogleSpreadsheetUrlOrId('https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'),
    ).toEqual({
      ok: true,
      spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
    });
    expect(
      parseGoogleSpreadsheetUrlOrId('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view?usp=sharing'),
    ).toEqual({
      ok: true,
      spreadsheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz012345',
    });
    expect(
      parseGoogleSpreadsheetUrlOrId('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz012345'),
    ).toEqual({
      ok: true,
      spreadsheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz012345',
    });
    expect(parseGoogleSpreadsheetUrlOrId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms')).toEqual({
      ok: true,
      spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
    });
    expect(parseGoogleSpreadsheetUrlOrId('').ok).toBe(false);
    expect(parseGoogleSpreadsheetUrlOrId('http://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms').ok).toBe(false);
    expect(parseGoogleSpreadsheetUrlOrId('https://example.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms').ok).toBe(false);
  });

  it('exports and restores basic profile details (name, monthlySalary, theme) while preserving legacy sheets', async () => {
    const source = buildDemoData('2026-12-01');
    source.settings = {
      name: 'Sahil Sheikh',
      monthlySalary: 125000,
      theme: 'dark',
      onboarded: true,
    };

    const wb = buildSheetsExportWorkbook(source, '2026-12-14T04:00:00.000Z');
    const localBeforeImport = emptyAppData('2026-12-01');
    localBeforeImport.settings = {
      name: 'Old Local Name',
      monthlySalary: 50000,
      theme: 'light',
      onboarded: false,
    };

    const preview = await parseSheetsImportToBackupPreview(
      wb.tabs,
      localBeforeImport,
      '2026-12-14T04:05:00.000Z',
    );
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.data.settings.name).toBe('Sahil Sheikh');
      expect(preview.data.settings.monthlySalary).toBe(125000);
      expect(preview.data.settings.theme).toBe('dark');
      expect(preview.data.settings.onboarded).toBe(true);
    }

    // Legacy sheet without profile fields preserves current settings
    const legacySyncMeta = (wb.tabs._SyncMeta ?? []).filter(
      (row) => !['profileName', 'profileMonthlySalary', 'profileTheme'].includes(String(row[0])),
    );
    const legacyPreview = await parseSheetsImportToBackupPreview(
      { ...wb.tabs, _SyncMeta: legacySyncMeta },
      localBeforeImport,
      '2026-12-14T04:05:00.000Z',
    );
    expect(legacyPreview.ok).toBe(true);
    if (legacyPreview.ok) {
      expect(legacyPreview.data.settings).toEqual(localBeforeImport.settings);
    }

    // Invalid profile data is rejected atomically before applying
    const invalidProfileMeta = [
      ...legacySyncMeta,
      ['profileName', 'x'.repeat(45)],
    ];
    const invalidPreview = await parseSheetsImportToBackupPreview(
      { ...wb.tabs, _SyncMeta: invalidProfileMeta },
      localBeforeImport,
      '2026-12-14T04:05:00.000Z',
    );
    expect(invalidPreview.ok).toBe(false);
  });

  it('exports zero JSON strings in any spreadsheet cell and round-trips every structured field', async () => {
    const data = buildDemoData('2026-12-01');
    data.efBucketLinks.other = [];
    if (data.budgetPlan) {
      data.budgetPlan.items.push({
        id: 'item-custom-interval',
        sectionId: data.budgetPlan.sections[0]?.id ?? 'sec-1',
        name: 'Biweekly Buffer',
        mode: 'amount',
        value: 2500,
        dueDay: 15,
        frequency: 'custom',
        firstDueMonth: '2026-12',
        customInterval: { unit: 'weeks', count: 2 },
        carryForward: true,
      });
    }

    const wb = buildSheetsExportWorkbook(data, '2026-12-18T12:00:00.000Z');
    for (const [tabName, rows] of Object.entries(wb.tabs)) {
      for (let r = 0; r < rows.length; r += 1) {
        const row = rows[r];
        if (!Array.isArray(row)) continue;
        for (let c = 0; c < row.length; c += 1) {
          const text = String(row[c] ?? '').trim();
          if (text.startsWith('{') || text.startsWith('[')) {
            expect(() => JSON.parse(text)).toThrow();
            throw new Error(`Unexpected JSON string in ${tabName}[${r}][${c}]: ${text.slice(0, 80)}`);
          }
        }
      }
    }

    const preview = await parseSheetsImportToBackupPreview(
      wb.tabs,
      emptyAppData('2026-12-01'),
      '2026-12-18T12:05:00.000Z',
    );
    if (!preview.ok) throw new Error(`Import failed: ${preview.reason} - ${preview.message}`);
    expect(preview).toMatchObject({ ok: true });
    if (preview.ok) {
      expect(preview.data.transactions).toEqual(data.transactions);
      expect(preview.data.holdings).toEqual(data.holdings);
      expect(preview.data.liabilities).toEqual(data.liabilities);
      expect(preview.data.goals).toEqual(data.goals);
      expect(preview.data.policies).toEqual(data.policies);
      expect(preview.data.budget).toEqual(data.budget);
      expect(preview.data.budgetPlan).toEqual(data.budgetPlan);
      expect(preview.data.monthBudgets).toEqual(data.monthBudgets);
      expect(preview.data.efAllocation).toEqual(data.efAllocation);
      expect(preview.data.efCustomBuckets).toEqual(data.efCustomBuckets);
      expect(preview.data.efBucketLinks).toEqual(data.efBucketLinks);
    }
  });

  it('round-trips every optional field across normalized tabs and preserves legacy *Json import compatibility', async () => {
    const rich = buildDemoData('2026-12-01');
    rich.holdings.push(
      {
        id: 'h-units',
        kind: 'manual',
        name: 'Gold ETF',
        type: 'Custom',
        customTypeName: 'SGB',
        invested: 50_000,
        value: 62_000,
        valueAsOf: '2026-12-01',
        valuationMethod: 'unitsPrice',
        ratePct: 2.5,
        compounding: 'yearly',
        maturityDate: '2030-01-01',
        latestPrice: 6200,
        priceAsOf: '2026-12-01',
        unitCount: 10,
        logs: [
          {
            id: 'log-1',
            date: '2026-01-01',
            amount: 50_000,
            note: 'Initial',
            kind: 'Deposit',
            snapshotAdjustment: 100,
            price: 5000,
          },
        ],
      },
      {
        id: 'h-plan-stop',
        kind: 'plan',
        name: 'Stopped SIP',
        type: 'Mutual fund / SIP',
        frequency: 'monthly',
        amount: 5_000,
        ratePct: 12,
        stepUpPct: 10,
        tenureYears: 5,
        startDate: '2026-01-01',
        trackFrom: '2026-01-01',
        opening: 10_000,
        actualValue: 35_000,
        actualValueDate: '2026-11-01',
        stopDate: '2026-11-15',
        logs: [],
      },
    );
    rich.liabilities.push(
      {
        id: 'l-closed',
        kind: 'recurring',
        name: 'Car Loan',
        type: 'Custom',
        customTypeName: 'EV Loan',
        principal: 100_000,
        ratePct: 8.5,
        startDate: '2025-01-01',
        tenureMonths: 12,
        emi: 8722,
        emiStartDate: '2025-02-01',
        settlement: { asOf: '2026-10-15', balance: 0 },
        closure: {
          date: '2026-10-15',
          paymentId: 'lp-1',
          note: 'Foreclosed',
        },
        payments: [{ id: 'lp-1', date: '2026-10-15', amount: 10_000, note: 'Final', kind: 'Prepayment' }],
      },
      {
        id: 'l-one',
        kind: 'one-time',
        name: 'Friend',
        type: 'Borrowed money',
        principal: 5_000,
        ratePct: 0,
        startDate: '2026-05-01',
        dueDate: null,
        payments: [],
      },
    );
    rich.goals.push({
      id: 'g-1',
      name: 'House',
      target: 500_000,
      saved: 31_000,
      year: 2030,
      links: [{ instrumentId: 'h-units', share: 0.5 }],
    });
    rich.policies.push({
      id: 'p-1',
      name: 'Life Cover',
      insurer: 'LIC',
      kind: 'life-savings',
      premium: 12_000,
      frequency: 'custom',
      customIntervalMonths: 4,
      startDate: '2026-01-01',
      status: 'active',
      policyNumber: 'POL-123',
      sumAssured: 1_000_000,
      endDate: '2040-01-01',
      nominee: 'Spouse',
      note: 'Annual bonus',
      premiumYears: 14,
      trackFrom: '2026-01-01',
      currentValue: 25_000,
      valueAsOf: '2026-12-01',
      payments: [{ id: 'pp-1', date: '2026-01-01', amount: 12_000, note: 'Paid', dueDate: '2026-01-01' }],
    });
    if (rich.monthBudgets?.[0]) {
      rich.monthBudgets[0].otherIncomes = [{ id: 'oinc-1', name: 'Bonus', category: 'Other', amount: 5_000, day: 20 }];
      rich.monthBudgets[0].linkedIncluded = true;
    }
    if (rich.monthBudgets?.[1]) {
      rich.monthBudgets[1].linkedIncluded = false;
    }
    if (rich.budget) {
      rich.budget.plannedIncome = null;
      if (rich.budget.lines[0]) rich.budget.lines[0].dueDay = 5;
    }
    rich.efBucketLinks.other = [];

    const wb = buildSheetsExportWorkbook(rich, '2026-12-18T12:00:00.000Z');
    const roundTrip = await parseSheetsImportToBackupPreview(
      wb.tabs,
      emptyAppData('2026-12-01'),
      '2026-12-18T12:05:00.000Z',
    );
    if (!roundTrip.ok) throw new Error(roundTrip.message);
    expect(roundTrip.data.holdings).toEqual(rich.holdings);
    expect(roundTrip.data.liabilities).toEqual(rich.liabilities);
    expect(roundTrip.data.goals).toEqual(rich.goals);
    expect(roundTrip.data.policies).toEqual(rich.policies);
    expect(roundTrip.data.transactions).toEqual(rich.transactions);
    expect(roundTrip.data.monthBudgets).toEqual(rich.monthBudgets);
    expect(roundTrip.data.efAllocation).toEqual(rich.efAllocation);

    // Legacy *Json format import compatibility
    const demo = buildDemoData('2026-12-01');
    const demoWb = buildSheetsExportWorkbook(demo, '2026-12-18T12:00:00.000Z');
    const legacyHolding = demo.holdings.find((h) => h.kind === 'manual')!;
    const legacyLiability = demo.liabilities.find((l) => l.kind === 'recurring')!;
    const legacyTabs = {
      ...demoWb.tabs,
      Transactions: [
        ['id', 'date', 'type', 'amount', 'category', 'note', 'sourceJson'],
        ...demo.transactions.map((t) => [t.id, t.date, t.type, t.amount, t.category, t.note, t.source ? JSON.stringify(t.source) : '']),
      ],
      Assets: [
        ['id', 'kind', 'name', 'type', 'currentValue', 'investedAmount', 'monthlyAmount', 'expectedReturnPct', 'detailsJson'],
        ...demo.holdings.map((h) => [
          h.id,
          h.kind,
          h.id === legacyHolding.id ? 'Renamed Holding' : h.name,
          h.type,
          h.kind === 'manual' ? h.value : 0,
          h.kind === 'manual' ? h.invested : 0,
          0,
          h.ratePct ?? '',
          JSON.stringify(h),
        ]),
      ],
      Liabilities: [
        ['id', 'kind', 'name', 'type', 'principal', 'outstanding', 'emi', 'interestRatePct', 'detailsJson'],
        ...demo.liabilities.map((l) => [
          l.id,
          l.kind,
          l.id === legacyLiability.id ? 'Renamed Liability' : l.name,
          l.type,
          l.principal,
          l.kind === 'recurring' && l.settlement ? l.settlement.balance : l.principal,
          l.kind === 'recurring' ? l.emi : 0,
          l.ratePct,
          JSON.stringify(l),
        ]),
      ],
      Goals: [
        ['id', 'name', 'target', 'saved', 'year', 'auto', 'linksJson'],
        ...demo.goals.map((g) => [g.id, g.name, g.target, g.saved, g.year, g.auto ?? '', JSON.stringify(g.links)]),
      ],
      Insurance: [
        ['id', 'name', 'category', 'sumAssured', 'premium', 'frequency', 'nextDueDate', 'detailsJson'],
        ...demo.policies.map((p) => [p.id, p.name, p.kind, p.sumAssured ?? '', p.premium, p.frequency, p.startDate, JSON.stringify(p)]),
      ],
    };
    const legacyPreview = await parseSheetsImportToBackupPreview(
      legacyTabs,
      emptyAppData('2026-12-01'),
      '2026-12-18T12:10:00.000Z',
    );
    if (!legacyPreview.ok) throw new Error(legacyPreview.message);
    expect(legacyPreview.data.holdings.find((h) => h.id === legacyHolding.id)?.name).toBe('Renamed Holding');
    expect(legacyPreview.data.liabilities.find((l) => l.id === legacyLiability.id)?.name).toBe('Renamed Liability');
    expect(legacyPreview.data.goals).toEqual(demo.goals);
    expect(legacyPreview.data.policies).toEqual(demo.policies);

    // String-serialized booleans ('true'/'false') in Budget/EmergencyFund and empty efAllocation
    const stringBoolTabs = {
      ...wb.tabs,
      Budget: wb.tabs.Budget.map((row) => row.map((cell) => (typeof cell === 'boolean' ? String(cell) : cell))),
      EmergencyFund: [
        ['recordType', 'key', 'name', 'valueOrAccess', 'marketLinked', 'holdingId'],
        ['efAllocation', 'cash', '', 100, '', ''],
        ['efCustomBucket', 'b-str', 'Liquid', 'instant', 'false', ''],
      ],
    };
    const strBoolPreview = await parseSheetsImportToBackupPreview(
      stringBoolTabs,
      emptyAppData('2026-12-01'),
      '2026-12-18T12:15:00.000Z',
    );
    if (!strBoolPreview.ok) throw new Error(strBoolPreview.message);
    expect(strBoolPreview.data.efCustomBuckets[0]?.marketLinked).toBe(false);

    // Invalid profile monthly salary and theme are rejected atomically
    const badSalaryMeta = [
      ['key', 'value'],
      ['profileMonthlySalary', '-5'],
    ];
    const badSalaryPreview = await parseSheetsImportToBackupPreview(
      { ...wb.tabs, _SyncMeta: badSalaryMeta },
      emptyAppData('2026-12-01'),
      '2026-12-18T12:20:00.000Z',
    );
    expect(badSalaryPreview).toMatchObject({ ok: false, reason: 'invalid-data' });

    const badThemeMeta = [
      ['key', 'value'],
      ['profileTheme', 'unknown-theme'],
    ];
    const badThemePreview = await parseSheetsImportToBackupPreview(
      { ...wb.tabs, _SyncMeta: badThemeMeta },
      emptyAppData('2026-12-01'),
      '2026-12-18T12:20:00.000Z',
    );
    expect(badThemePreview).toMatchObject({ ok: false, reason: 'invalid-data' });

    // Minimal tabs with EF goal, empty salary/theme, and non-array rows
    const emptyPreview = await parseSheetsImportToBackupPreview(
      {
        Goals: [
          ['id', 'name', 'target', 'saved', 'year', 'auto'],
          ['ef-goal', 'Emergency fund', 100_000, 0, 2026, 'ef'],
        ],
        GoalLinks: [['goalId', 'instrumentId', 'share'], null as unknown as unknown[]],
        AssetLogs: [['holdingId', 'id', 'date', 'amount', 'note', 'kind', 'snapshotAdjustment', 'price'], null as unknown as unknown[], ['h-1', '']],
        LiabilityPayments: [['liabilityId', 'id', 'date', 'amount', 'note', 'kind'], null as unknown as unknown[]],
        PolicyPayments: [['policyId', 'id', 'date', 'amount', 'note', 'dueDate'], null as unknown as unknown[]],
        Budget: [['recordType', 'scopeKey'], null as unknown as unknown[], ['', '']],
        EmergencyFund: [
          ['recordType', 'key', 'name', 'valueOrAccess', 'marketLinked', 'holdingId'],
          null as unknown as unknown[],
          ['', '', '', '', '', ''],
          ['efBucketLink', 'cash', '', '', '', ''],
        ],
        _SyncMeta: [['key', 'value'], ['profileMonthlySalary', '']],
      },
      emptyAppData('2026-12-01'),
      '2026-12-18T12:25:00.000Z',
    );
    expect(emptyPreview).toMatchObject({ ok: true });
  });
});
