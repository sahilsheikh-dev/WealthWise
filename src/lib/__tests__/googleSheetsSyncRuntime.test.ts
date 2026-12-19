import {
  buildSheetsExportWorkbook,
  createDefaultGoogleSheetsConfig,
  createInitialGoogleSheetsState,
} from '../../domain/googleSheets';
import { emptyAppData } from '../../domain/actions';
import { buildDemoData } from '../../mock/demoData';
import type { PersistedGoogleSheetsMeta } from '../../data/metaStore';
import {
  GoogleSheetsPermanentError,
  GoogleSheetsTokenRevokedError,
  type GoogleSheetsClient,
} from '../googleSheetsClient';
import {
  previewGoogleSheetsImport,
  queueLocalSheetsChange,
  runGoogleSheetsSync,
} from '../googleSheetsSyncRuntime';

const TEST_SHEET_ID = 'sheet-123';

function makeMeta(overrides?: Partial<PersistedGoogleSheetsMeta>): PersistedGoogleSheetsMeta {
  return {
    config: {
      ...createDefaultGoogleSheetsConfig(),
      enabled: true,
      spreadsheetId: TEST_SHEET_ID,
      spreadsheetTitle: 'WealthWise Sheet',
      ...overrides?.config,
    },
    state: {
      ...createInitialGoogleSheetsState(),
      connectionStatus: 'connected',
      ...overrides?.state,
    },
  };
}

function makeClient(overrides?: Partial<GoogleSheetsClient>): GoogleSheetsClient {
  return {
    isConfigured: () => true,
    isOnline: async () => true,
    connect: async () => ({ accountEmail: 'user@example.com' }),
    disconnect: async () => undefined,
    listSpreadsheets: async () => [{ id: TEST_SHEET_ID, name: 'WealthWise Sheet' }],
    createSpreadsheet: async (title) => ({ id: TEST_SHEET_ID, name: title }),
    readSpreadsheet: async () => ({}),
    writeSpreadsheet: async () => ({ spreadsheetTitle: 'WealthWise Sheet' }),
    ...overrides,
  };
}

describe('googleSheetsSyncRuntime', () => {
  it('queues local changes when enabled + spreadsheetId is set and skips otherwise', () => {
    const disabled = makeMeta({ config: { enabled: false, spreadsheetId: TEST_SHEET_ID } });
    expect(queueLocalSheetsChange(disabled, 'c1', 1, '2026-12-12T04:00:00.000Z').state.pendingQueue).toHaveLength(0);

    const enabled = makeMeta();
    const queued = queueLocalSheetsChange(enabled, 'c1', 1, '2026-12-12T04:00:00.000Z');
    expect(queued.state.pendingQueue).toHaveLength(1);
  });

  it('queues for retry when offline while keeping local state intact', async () => {
    const data = emptyAppData('2026-12-01');
    const outcome = await runGoogleSheetsSync({
      data,
      meta: makeMeta(),
      client: makeClient({ isOnline: async () => false }),
      nowIso: '2026-12-12T04:00:00.000Z',
    });
    expect(outcome.status).toBe('queued');
    expect(outcome.meta.state.pendingQueue.length).toBeGreaterThanOrEqual(1);
  });

  it('detects external sheet edits as conflict and allows forceOverwriteSheet ("Use Local")', async () => {
    const data = buildDemoData('2026-12-01');
    const wb = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');
    const meta = makeMeta({
      state: {
        ...createInitialGoogleSheetsState(),
        connectionStatus: 'connected',
        lastSyncedHash: wb.dataHash,
      },
    });
    const client = makeClient({
      readSpreadsheet: async () => ({
        _SyncMeta: [
          ['key', 'value'],
          ['dataHash', 'different-remote-hash'],
          ['lastSyncedAt', '2026-12-12T04:30:00.000Z'],
        ],
      }),
    });

    const conflictOutcome = await runGoogleSheetsSync({
      data,
      meta,
      client,
      nowIso: '2026-12-12T05:00:00.000Z',
    });
    expect(conflictOutcome.status).toBe('conflict');

    const overwriteOutcome = await runGoogleSheetsSync({
      data,
      meta,
      client,
      nowIso: '2026-12-12T05:01:00.000Z',
      forceOverwriteSheet: true,
    });
    expect(overwriteOutcome.status).toBe('synced');
    expect(overwriteOutcome.meta.state.pendingQueue).toEqual([]);
  });

  it('transitions to revoked on secret rejection and previews Sheet imports', async () => {
    const data = buildDemoData('2026-12-01');
    const wb = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');

    const revokedOutcome = await runGoogleSheetsSync({
      data,
      meta: makeMeta(),
      client: makeClient({
        readSpreadsheet: async () => {
          throw new GoogleSheetsTokenRevokedError();
        },
      }),
      nowIso: '2026-12-12T05:00:00.000Z',
    });
    expect(revokedOutcome.status).toBe('revoked');

    const preview = await previewGoogleSheetsImport({
      spreadsheetId: TEST_SHEET_ID,
      currentData: emptyAppData('2026-12-01'),
      client: makeClient({ readSpreadsheet: async () => wb.tabs }),
      nowIso: '2026-12-12T05:00:00.000Z',
    });
    expect(preview.ok).toBe(true);
  });

  it('returns error when spreadsheetId is missing', async () => {
    const data = emptyAppData('2026-12-01');
    const outcome = await runGoogleSheetsSync({
      data,
      meta: makeMeta({ config: { enabled: true, spreadsheetId: undefined } }),
      client: makeClient(),
      nowIso: '2026-12-12T04:00:00.000Z',
    });
    expect(outcome.status).toBe('error');
  });

  it('flushes queued offline changes idempotently once back online and preserves state on partial/permanent failures', async () => {
    const data = emptyAppData('2026-12-01');
    data.transactions.push({
      id: 'tx-big',
      type: 'expense',
      amount: 100,
      category: 'Other',
      note: 'Q'.repeat(60000),
      date: '2026-12-01',
    });

    // 1. Offline save queues change
    const queuedMeta = queueLocalSheetsChange(makeMeta(), 'rev-1', 1, '2026-12-12T04:00:00.000Z');
    const offlineOutcome = await runGoogleSheetsSync({
      data,
      meta: queuedMeta,
      client: makeClient({ isOnline: async () => false }),
      nowIso: '2026-12-12T04:01:00.000Z',
    });
    expect(offlineOutcome.status).toBe('queued');
    expect(offlineOutcome.meta.state.pendingQueue.length).toBeGreaterThanOrEqual(1);

    // 2. Partial API failure (writeSpreadsheet throws after readSpreadsheet succeeds) preserves queue & does not update lastSyncedAt
    const partialFailOutcome = await runGoogleSheetsSync({
      data,
      meta: offlineOutcome.meta,
      client: makeClient({
        writeSpreadsheet: async () => {
          throw new Error('503 Service Unavailable');
        },
      }),
      nowIso: '2026-12-12T04:02:00.000Z',
    });
    expect(partialFailOutcome.status).toBe('error');
    expect(partialFailOutcome.meta.state.lastSyncedAt).toBeUndefined();
    expect(partialFailOutcome.meta.state.pendingQueue[0].retryCount).toBe(2);

    // 3. Reconnect flush succeeds and verifies every cell sent is <= 40,000 chars
    let maxSentCellLen = 0;
    const syncedOutcome = await runGoogleSheetsSync({
      data,
      meta: partialFailOutcome.meta,
      client: makeClient({
        writeSpreadsheet: async (_url, workbook) => {
          for (const rows of Object.values(workbook.tabs)) {
            for (const row of rows) {
              for (const cell of row) {
                maxSentCellLen = Math.max(maxSentCellLen, String(cell).length);
              }
            }
          }
          return { spreadsheetTitle: 'WealthWise Sheet' };
        },
      }),
      nowIso: '2026-12-12T04:03:00.000Z',
    });
    expect(syncedOutcome.status).toBe('synced');
    expect(syncedOutcome.meta.state.pendingQueue).toEqual([]);
    expect(syncedOutcome.meta.state.lastSyncedAt).toBe('2026-12-12T04:03:00.000Z');
    expect(maxSentCellLen).toBeLessThanOrEqual(40_000);

    // 4. Permanent error does not increment retryCount or mark synced
    const permanentOutcome = await runGoogleSheetsSync({
      data,
      meta: offlineOutcome.meta,
      client: makeClient({
        writeSpreadsheet: async () => {
          throw new GoogleSheetsPermanentError('Cell limit exceeded');
        },
      }),
      nowIso: '2026-12-12T04:04:00.000Z',
    });
    expect(permanentOutcome.status).toBe('error');
    expect(permanentOutcome.meta.state.connectionStatus).toBe('error');
    expect(permanentOutcome.meta.state.pendingQueue[0].retryCount).toBe(
      offlineOutcome.meta.state.pendingQueue[0].retryCount,
    );
    expect(permanentOutcome.meta.state.lastSyncedAt).toBeUndefined();
  });
});
