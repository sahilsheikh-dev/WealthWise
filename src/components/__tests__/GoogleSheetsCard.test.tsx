import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { DEFAULT_GOOGLE_SHEETS_META, type PersistedGoogleSheetsMeta } from '../../data/metaStore';
import { emptyAppData } from '../../domain/actions';
import { buildSheetsExportWorkbook } from '../../domain/googleSheets';
import type { GoogleSheetsClient } from '../../lib/googleSheetsClient';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { GoogleSheetsCard } from '../GoogleSheetsCard';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));

jest.mock('../../lib/confirm', () => ({
  confirmAsync: jest.fn(async () => true),
}));

function makeMockClient(overrides: Partial<GoogleSheetsClient> = {}): GoogleSheetsClient {
  return {
    isConfigured: () => true,
    isOnline: async () => true,
    connect: async () => ({ accountEmail: 'owner@example.com' }),
    disconnect: async () => undefined,
    listSpreadsheets: async () => [{ id: 'sheet-1', name: 'WealthWise Tracker' }],
    createSpreadsheet: async (title) => ({ id: 'sheet-new', name: title }),
    readSpreadsheet: async () => ({}),
    writeSpreadsheet: async () => undefined,
    ...overrides,
  };
}

describe('GoogleSheetsCard', () => {
  it('connects Google account, creates sheet, toggles real-time sync, and disconnects safely', async () => {
    const data = emptyAppData('2026-12-12');
    let latestMeta: PersistedGoogleSheetsMeta = DEFAULT_GOOGLE_SHEETS_META;
    const onUpdateSheetsMeta = jest.fn(async (next: PersistedGoogleSheetsMeta) => {
      latestMeta = next;
    });
    const onImportPreview = jest.fn();
    const client = makeMockClient();

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <ThemeProvider>
          <GoogleSheetsCard
            data={data}
            sheetsMeta={latestMeta}
            onUpdateSheetsMeta={onUpdateSheetsMeta}
            onImportPreview={onImportPreview}
            client={client}
          />
        </ThemeProvider>,
      );
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-connect-btn' }).props.onPress();
    });
    expect(latestMeta.state.connectionStatus).toBe('connected');
    expect(latestMeta.state.accountEmail).toBe('owner@example.com');

    await act(async () => {
      tree.update(
        <ThemeProvider>
          <GoogleSheetsCard
            data={data}
            sheetsMeta={latestMeta}
            onUpdateSheetsMeta={onUpdateSheetsMeta}
            onImportPreview={onImportPreview}
            client={client}
          />
        </ThemeProvider>,
      );
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-create-btn' }).props.onPress();
    });
    expect(latestMeta.config.spreadsheetId).toBe('sheet-new');

    await act(async () => {
      tree.update(
        <ThemeProvider>
          <GoogleSheetsCard
            data={data}
            sheetsMeta={latestMeta}
            onUpdateSheetsMeta={onUpdateSheetsMeta}
            onImportPreview={onImportPreview}
            client={client}
          />
        </ThemeProvider>,
      );
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-realtime-toggle' }).props.onValueChange(true);
    });
    expect(latestMeta.config.enabled).toBe(true);

    await act(async () => {
      tree.update(
        <ThemeProvider>
          <GoogleSheetsCard
            data={data}
            sheetsMeta={latestMeta}
            onUpdateSheetsMeta={onUpdateSheetsMeta}
            onImportPreview={onImportPreview}
            client={client}
          />
        </ThemeProvider>,
      );
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-disconnect-btn' }).props.onPress();
    });
    expect(latestMeta.state.connectionStatus).toBe('disconnected');
    expect(latestMeta.config.enabled).toBe(false);
  });

  it('shows conflict popup when remote sheet was edited externally and imports preview on Use Sheet', async () => {
    const data = emptyAppData('2026-12-12');
    const workbook = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');
    const meta: PersistedGoogleSheetsMeta = {
      config: { enabled: true, spreadsheetId: 'sheet-1', spreadsheetTitle: 'WealthWise Tracker' },
      state: {
        connectionStatus: 'connected',
        accountEmail: 'owner@example.com',
        lastLocalRevision: 1,
        lastSyncedHash: 'prior-hash',
        pendingQueue: [],
      },
    };
    const onUpdateSheetsMeta = jest.fn(async () => undefined);
    const onImportPreview = jest.fn();
    const client = makeMockClient({
      readSpreadsheet: async () => ({
        ...workbook.tabs,
        _SyncMeta: [
          ['key', 'value'],
          ['dataHash', 'external-edit-hash'],
          ['lastSyncedAt', '2026-12-12T04:05:00.000Z'],
        ],
      }),
    });

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <ThemeProvider>
          <GoogleSheetsCard
            data={data}
            sheetsMeta={meta}
            onUpdateSheetsMeta={onUpdateSheetsMeta}
            onImportPreview={onImportPreview}
            client={client}
          />
        </ThemeProvider>,
      );
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-sync-now-btn' }).props.onPress();
    });

    const useSheetBtn = tree.root.findByProps({ testID: 'google-sheets-conflict-use-sheet' });
    expect(useSheetBtn).toBeTruthy();

    await act(async () => {
      useSheetBtn.props.onPress();
    });
    expect(onImportPreview).toHaveBeenCalledTimes(1);
  });
});
