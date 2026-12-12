import {
  buildSheetsExportWorkbook,
  createDefaultGoogleSheetsConfig,
  createInitialGoogleSheetsState,
} from '../../domain/googleSheets';
import { emptyAppData } from '../../domain/actions';
import { buildDemoData } from '../../mock/demoData';
import type { PersistedGoogleSheetsMeta } from '../../data/metaStore';
import { GoogleSheetsTokenRevokedError, type GoogleSheetsClient } from '../googleSheetsClient';
import {
  previewGoogleSheetsImport,
  queueLocalSheetsChange,
  runGoogleSheetsSync,
} from '../googleSheetsSyncRuntime';

const TEST_URL = 'https://script.google.com/macros/s/test-deploy/exec';

function makeMeta(overrides?: Partial<PersistedGoogleSheetsMeta>): PersistedGoogleSheetsMeta {
  return {
    config: {
      ...createDefaultGoogleSheetsConfig(),
      enabled: true,
      webAppUrl: TEST_URL,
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
    connect: async () => ({ spreadsheetTitle: 'WealthWise Sheet' }),
    disconnect: async () => undefined,
    readSpreadsheet: async () => ({}),
    writeSpreadsheet: async () => ({ spreadsheetTitle: 'WealthWise Sheet' }),
    ...overrides,
  };
}

describe('googleSheetsSyncRuntime', () => {
  it('queues local changes when enabled + Web App URL is set and skips otherwise', () => {
    const disabled = makeMeta({ config: { enabled: false, webAppUrl: TEST_URL } });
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
      webAppUrl: TEST_URL,
      currentData: emptyAppData('2026-12-01'),
      client: makeClient({ readSpreadsheet: async () => wb.tabs }),
      nowIso: '2026-12-12T05:00:00.000Z',
    });
    expect(preview.ok).toBe(true);
  });

  it('returns error when Web App URL is missing', async () => {
    const data = emptyAppData('2026-12-01');
    const outcome = await runGoogleSheetsSync({
      data,
      meta: makeMeta({ config: { enabled: true, webAppUrl: undefined } }),
      client: makeClient(),
      nowIso: '2026-12-12T04:00:00.000Z',
    });
    expect(outcome.status).toBe('error');
  });
});
