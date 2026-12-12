import { createMetaStore, DEFAULT_GOOGLE_SHEETS_META, type PersistedGoogleSheetsMeta } from '../../data/metaStore';
import { emptyAppData } from '../../domain/actions';
import { buildSheetsExportWorkbook } from '../../domain/googleSheets';
import { GoogleSheetsTokenRevokedError, type GoogleSheetsClient } from '../googleSheetsClient';
import { queueLocalSheetsChange, runGoogleSheetsSync } from '../googleSheetsSyncRuntime';

function makeMockClient(overrides: Partial<GoogleSheetsClient> = {}): GoogleSheetsClient {
  return {
    isConfigured: () => true,
    isOnline: async () => true,
    connect: async () => ({ accountEmail: 'owner@example.com' }),
    disconnect: async () => undefined,
    listSpreadsheets: async () => [],
    createSpreadsheet: async (title) => ({ id: 'sheet-1', name: title }),
    readSpreadsheet: async () => ({}),
    writeSpreadsheet: async () => undefined,
    ...overrides,
  };
}

describe('googleSheetsSyncRuntime', () => {
  it('queues local changes offline and preserves retry state without losing local data', async () => {
    const data = emptyAppData('2026-12-12');
    const baseMeta: PersistedGoogleSheetsMeta = {
      config: { enabled: true, spreadsheetId: 'sheet-1', spreadsheetTitle: 'WealthWise' },
      state: { ...DEFAULT_GOOGLE_SHEETS_META.state, connectionStatus: 'connected' },
    };

    const queued = queueLocalSheetsChange(baseMeta, 'chg-1', 1, '2026-12-12T04:00:00.000Z');
    expect(queued.state.pendingQueue).toHaveLength(1);

    const offlineOutcome = await runGoogleSheetsSync({
      data,
      meta: queued,
      client: makeMockClient({ isOnline: async () => false }),
      nowIso: '2026-12-12T04:01:00.000Z',
    });
    expect(offlineOutcome.status).toBe('queued');
    expect(offlineOutcome.meta.state.pendingQueue[0].retryCount).toBe(1);
  });

  it('detects external spreadsheet edits as conflict without overwriting until forceOverwriteSheet', async () => {
    const data = emptyAppData('2026-12-12');
    const workbook = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');
    const meta: PersistedGoogleSheetsMeta = {
      config: { enabled: true, spreadsheetId: 'sheet-1', spreadsheetTitle: 'WealthWise' },
      state: {
        connectionStatus: 'connected',
        lastLocalRevision: 1,
        lastSyncedHash: 'old-hash-0000',
        pendingQueue: [],
      },
    };

    const writeMock = jest.fn(async () => undefined);
    const client = makeMockClient({
      readSpreadsheet: async () => ({
        _SyncMeta: [
          ['key', 'value'],
          ['dataHash', 'external-hash-9999'],
          ['lastSyncedAt', '2026-12-12T04:02:00.000Z'],
        ],
      }),
      writeSpreadsheet: writeMock,
    });

    const conflictOutcome = await runGoogleSheetsSync({
      data,
      meta,
      client,
      nowIso: '2026-12-12T04:03:00.000Z',
    });
    expect(conflictOutcome.status).toBe('conflict');
    expect(writeMock).not.toHaveBeenCalled();

    const resolvedOutcome = await runGoogleSheetsSync({
      data,
      meta: conflictOutcome.meta,
      client,
      nowIso: '2026-12-12T04:04:00.000Z',
      forceOverwriteSheet: true,
    });
    expect(resolvedOutcome.status).toBe('synced');
    expect(resolvedOutcome.meta.state.lastSyncedHash).toBe(workbook.dataHash);
    expect(writeMock).toHaveBeenCalledTimes(1);
  });

  it('marks state revoked when Google Sheets access is revoked', async () => {
    const data = emptyAppData('2026-12-12');
    const meta: PersistedGoogleSheetsMeta = {
      config: { enabled: true, spreadsheetId: 'sheet-1', spreadsheetTitle: 'WealthWise' },
      state: { connectionStatus: 'connected', lastLocalRevision: 0, pendingQueue: [] },
    };
    const outcome = await runGoogleSheetsSync({
      data,
      meta,
      client: makeMockClient({
        readSpreadsheet: async () => {
          throw new GoogleSheetsTokenRevokedError();
        },
      }),
      nowIso: '2026-12-12T04:05:00.000Z',
    });
    expect(outcome.status).toBe('revoked');
    expect(outcome.meta.state.connectionStatus).toBe('revoked');
  });

  it('strips legacy cloudBackup metadata when loading metaStore', async () => {
    let stored = JSON.stringify({
      lastExportAt: '2026-12-11T00:00:00.000Z',
      cloudBackup: { config: { enabled: true }, state: {} },
    });
    const store = createMetaStore({
      getItem: async () => stored,
      setItem: async (_k, v) => {
        stored = v;
      },
      removeItem: async () => {
        stored = '';
      },
    });
    const loaded = await store.getMeta();
    expect(loaded.lastExportAt).toBe('2026-12-11T00:00:00.000Z');
    expect('cloudBackup' in loaded).toBe(false);

    const updated = await store.updateMeta({ googleSheets: DEFAULT_GOOGLE_SHEETS_META });
    expect(updated.googleSheets).toEqual(DEFAULT_GOOGLE_SHEETS_META);
    expect(store.getCachedMeta()?.googleSheets).toEqual(DEFAULT_GOOGLE_SHEETS_META);
    const unsub = store.subscribe(() => undefined);
    unsub();
    await store.clearMeta();
    expect(store.getCachedMeta()).toEqual({});

    const throwingStore = createMetaStore({
      getItem: async () => {
        throw new Error('read-fail');
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    });
    expect(await throwingStore.getMeta()).toEqual({});

    const emptyStore = createMetaStore({
      getItem: async () => null,
      setItem: async () => undefined,
      removeItem: async () => undefined,
    });
    expect(await emptyStore.getMeta()).toEqual({});

    const badJsonStore = createMetaStore({
      getItem: async () => '{bad-json',
      setItem: async () => undefined,
      removeItem: async () => undefined,
    });
    expect(await badJsonStore.getMeta()).toEqual({});

    const invalidSchemaStore = createMetaStore({
      getItem: async () => JSON.stringify({ unknownKey: 123 }),
      setItem: async () => undefined,
      removeItem: async () => undefined,
    });
    expect(await invalidSchemaStore.getMeta()).toEqual({});
  });
});
