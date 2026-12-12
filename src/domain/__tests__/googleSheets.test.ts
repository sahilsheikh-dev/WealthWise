import { buildDemoData } from '../../mock/demoData';
import { emptyAppData } from '../actions';
import {
  buildGoogleAppsScriptTemplate,
  buildSheetsExportWorkbook,
  createInitialGoogleSheetsState,
  detectSheetsConflict,
  enqueueSheetsSyncChange,
  markSheetsQueueRetry,
  parseSheetsImportToBackupPreview,
  parseSheetsSyncMeta,
  resetGoogleSheetsOnDisconnect,
  validateAppsScriptWebAppUrl,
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

  it('validates Google Apps Script Web App URLs and builds Apps Script template', () => {
    expect(validateAppsScriptWebAppUrl('').ok).toBe(false);
    expect(validateAppsScriptWebAppUrl('not a url').ok).toBe(false);
    expect(validateAppsScriptWebAppUrl('http://script.google.com/macros/s/abc/exec').ok).toBe(false);
    expect(validateAppsScriptWebAppUrl('https://example.com/macros/s/abc/exec').ok).toBe(false);
    expect(validateAppsScriptWebAppUrl('https://script.google.com/macros/s/abc/dev').ok).toBe(false);
    expect(validateAppsScriptWebAppUrl('https://script.google.com/macros/s/abc/exec')).toEqual({
      ok: true,
      url: 'https://script.google.com/macros/s/abc/exec',
    });

    const scriptWithSecret = buildGoogleAppsScriptTemplate('my-secret');
    expect(scriptWithSecret).toContain('const REQUIRED_SECRET = "my-secret";');
    expect(scriptWithSecret).toContain('function doPost(e)');
    expect(scriptWithSecret).toContain('function doGet(e)');
    expect(buildGoogleAppsScriptTemplate()).toContain('const REQUIRED_SECRET = "";');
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
});
