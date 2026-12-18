import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import {
  buildSheetsExportWorkbook,
  createDefaultGoogleSheetsConfig,
  createInitialGoogleSheetsState,
} from '../../domain/googleSheets';
import { emptyAppData } from '../../domain/actions';
import type { PersistedGoogleSheetsMeta } from '../../data/metaStore';
import { GoogleSheetsTokenRevokedError, type GoogleSheetsClient } from '../../lib/googleSheetsClient';
import { confirmAsync } from '../../lib/confirm';
import { GoogleSheetsCard } from '../GoogleSheetsCard';

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => ({
    colors: {
      text1: '#09090b',
      text2: '#52525b',
      text3: '#6b6b73',
      surface: '#ffffff',
      surface2: '#f4f4f5',
      border: '#e4e4e7',
      primary: '#166534',
      primaryDim: '#dcfce7',
      err: '#b91c1c',
      ok: '#15803d',
      info: '#1d4ed8',
      purple: '#7e22ce',
      neutral: '#52525b',
    },
    mode: 'light',
    resolvedTheme: 'light',
    setMode: jest.fn(),
  }),
}));
jest.mock('../../lib/confirm', () => ({
  confirmAsync: jest.fn(async () => true),
}));

function makeMeta(overrides?: {
  config?: Partial<PersistedGoogleSheetsMeta['config']>;
  state?: Partial<PersistedGoogleSheetsMeta['state']>;
}): PersistedGoogleSheetsMeta {
  return {
    config: {
      ...createDefaultGoogleSheetsConfig(),
      ...overrides?.config,
    },
    state: {
      ...createInitialGoogleSheetsState(),
      ...overrides?.state,
    },
  };
}

function makeMockClient(overrides?: Partial<GoogleSheetsClient>): GoogleSheetsClient {
  return {
    isConfigured: () => true,
    isOnline: async () => true,
    connect: async () => ({ accountEmail: 'owner@example.com' }),
    disconnect: async () => undefined,
    listSpreadsheets: async () => [{ id: 'sheet-1', name: 'WealthWise Finance' }],
    createSpreadsheet: async (title) => ({ id: 'sheet-created', name: title }),
    readSpreadsheet: async () => ({}),
    writeSpreadsheet: async () => ({ spreadsheetTitle: 'WealthWise Finance' }),
    ...overrides,
  };
}

describe('GoogleSheetsCard (direct Google Sheets API & native OAuth)', () => {
  it('shows not-configured state cleanly when OAuth client ID is unavailable', async () => {
    const client = makeMockClient({ isConfigured: () => false });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={makeMeta()}
          onUpdateSheetsMeta={jest.fn(async () => undefined)}
          onImportPreview={jest.fn()}
          client={client}
        />,
      );
    });

    const status = tree.root.findByProps({ testID: 'google-sheets-status' });
    expect(status.props.children).toContain('Not configured');
    const connectBtn = tree.root.findByProps({ testID: 'google-sheets-connect-btn' });
    expect(connectBtn.props.disabled).toBe(true);
  });

  it('shows legacy Apps Script transition notice and transitions on Google Sign-In + Sheet creation', async () => {
    const onUpdateSheetsMeta = jest.fn(async (_next: PersistedGoogleSheetsMeta) => undefined);
    const createMock = jest.fn(async (title: string) => ({ id: 'sheet-new', name: title }));
    const client = makeMockClient({ createSpreadsheet: createMock });

    let meta = makeMeta({
      config: { enabled: true, webAppUrl: 'https://script.google.com/macros/s/old/exec' },
    });

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={meta}
          onUpdateSheetsMeta={async (next) => {
            meta = next;
            await onUpdateSheetsMeta(next);
          }}
          onImportPreview={jest.fn()}
          client={client}
        />,
      );
    });

    expect(tree.root.findByProps({ testID: 'google-sheets-legacy-notice' })).toBeTruthy();

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-connect-btn' }).props.onPress();
    });
    expect(onUpdateSheetsMeta).toHaveBeenCalled();
    expect(meta.config.webAppUrl).toBeUndefined();
    expect(meta.state.accountEmail).toBe('owner@example.com');

    await act(async () => {
      tree.update(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={meta}
          onUpdateSheetsMeta={async (next) => {
            meta = next;
            await onUpdateSheetsMeta(next);
          }}
          onImportPreview={jest.fn()}
          client={client}
        />,
      );
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-create-btn' }).props.onPress();
    });
    expect(createMock).toHaveBeenCalled();
    expect(meta.config.spreadsheetId).toBe('sheet-new');
    expect(meta.config.spreadsheetTitle).toBe('WealthWise Finance');
  });

  it('handles realtime toggle, Sync Now, conflict resolution, Import Sheet, revocation, and Disconnect', async () => {
    const demo = emptyAppData('2026-12-01');
    demo.transactions.push({
      id: 'tx-card-1',
      type: 'expense',
      amount: 500,
      category: 'Food',
      note: 'Lunch',
      date: '2026-12-01',
    });
    const wb = buildSheetsExportWorkbook(demo, '2026-12-13T06:00:00.000Z');
    const onImportPreview = jest.fn(async () => true);
    const onUpdateSheetsMeta = jest.fn(async (_next: PersistedGoogleSheetsMeta) => undefined);
    const readMock = jest
      .fn()
      .mockResolvedValueOnce({
        _SyncMeta: [
          ['key', 'value'],
          ['dataHash', 'different-remote-hash'],
        ],
      })
      .mockResolvedValueOnce(wb.tabs)
      .mockRejectedValueOnce(new GoogleSheetsTokenRevokedError());
    const client = makeMockClient({ readSpreadsheet: readMock });

    const initialMeta = makeMeta({
      config: { enabled: false, spreadsheetId: 'sheet-1', spreadsheetTitle: 'WealthWise Finance' },
      state: {
        ...createInitialGoogleSheetsState(),
        connectionStatus: 'connected',
        accountEmail: 'owner@example.com',
        lastSyncedHash: wb.dataHash,
      },
    });

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={demo}
          sheetsMeta={initialMeta}
          onUpdateSheetsMeta={onUpdateSheetsMeta}
          onImportPreview={onImportPreview}
          client={client}
        />,
      );
    });

    expect(tree.root.findByProps({ testID: 'google-sheets-account' }).props.children).toContain(
      'owner@example.com',
    );

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-realtime-switch' }).props.onValueChange(true);
    });
    expect(onUpdateSheetsMeta).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({ enabled: true }),
      }),
    );

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-sync-btn' }).props.onPress();
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-conflict-local-btn' }).props.onPress();
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-import-btn' }).props.onPress();
    });
    expect(onImportPreview).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true }),
    );

    // Revocation transitions to revoked and shows Reconnect button
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-import-btn' }).props.onPress();
    });
    expect(onUpdateSheetsMeta).toHaveBeenCalledWith(
      expect.objectContaining({
        state: expect.objectContaining({ connectionStatus: 'revoked' }),
      }),
    );

    // Disconnect clears connection metadata while leaving remote Sheet untouched
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-disconnect-btn' }).props.onPress();
    });
    expect(confirmAsync).toHaveBeenCalled();
  });

  it('shows first-time setup choices (Select existing sheet, Enter sheet URL, New Sheet, Cancel) and handles Cancel', async () => {
    const client = makeMockClient();
    let meta = makeMeta();

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={meta}
          onUpdateSheetsMeta={async (next) => {
            meta = next;
          }}
          onImportPreview={jest.fn()}
          client={client}
        />,
      );
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-connect-btn' }).props.onPress();
    });

    await act(async () => {
      tree.update(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={meta}
          onUpdateSheetsMeta={async (next) => {
            meta = next;
          }}
          onImportPreview={jest.fn()}
          client={client}
        />,
      );
    });

    expect(tree.root.findByProps({ testID: 'google-sheets-select-existing-btn' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'google-sheets-enter-url-btn' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'google-sheets-create-btn' }).props.label).toBe('New Sheet');
    expect(tree.root.findByProps({ testID: 'google-sheets-setup-cancel-btn' })).toBeTruthy();

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-setup-cancel-btn' }).props.onPress();
    });
    expect(meta.config.spreadsheetId).toBeUndefined();
    expect(tree.root.findAllByProps({ testID: 'google-sheets-setup-panel' })).toHaveLength(0);
  });

  it('reconnects returning user to linked spreadsheet without prompting, and confirms on account switch', async () => {
    const connectMock = jest
      .fn()
      .mockResolvedValueOnce({ accountEmail: 'owner@example.com' })
      .mockResolvedValueOnce({ accountEmail: 'other@example.com' });
    const client = makeMockClient({ connect: connectMock });

    let meta = makeMeta({
      config: {
        enabled: true,
        spreadsheetId: 'sheet-saved-1',
        spreadsheetTitle: 'Saved Finance',
      },
      state: {
        connectionStatus: 'revoked',
        accountEmail: 'owner@example.com',
      },
    });

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={meta}
          onUpdateSheetsMeta={async (next) => {
            meta = next;
          }}
          onImportPreview={jest.fn()}
          client={client}
        />,
      );
    });

    // Returning sign-in with same account does not open setup panel
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-connect-btn' }).props.onPress();
    });
    expect(meta.config.spreadsheetId).toBe('sheet-saved-1');
    expect(tree.root.findAllByProps({ testID: 'google-sheets-setup-panel' })).toHaveLength(0);

    // Account switch triggers confirmation and clears old spreadsheet link
    meta = {
      ...meta,
      state: { ...meta.state, connectionStatus: 'revoked' },
    };
    await act(async () => {
      tree.update(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={meta}
          onUpdateSheetsMeta={async (next) => {
            meta = next;
          }}
          onImportPreview={jest.fn()}
          client={client}
        />,
      );
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-connect-btn' }).props.onPress();
    });
    expect(confirmAsync).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Switch Google account?' }),
    );
    expect(meta.state.accountEmail).toBe('other@example.com');
    expect(meta.config.spreadsheetId).toBeUndefined();
  });

  it('supports Enter sheet URL, Change sheet menu, and user-confirmed .xlsx conversion', async () => {
    const getMetadataMock = jest.fn(async (id: string) => ({
      id,
      name: 'Url Linked Sheet',
    }));
    const convertMock = jest.fn(async (_id: string, _name?: string) => ({
      id: 'converted-copy-1',
      name: 'Legacy (WealthWise)',
      isExcelWorkbook: false,
    }));
    const listMock = jest.fn(async () => [
      { id: 'xlsx-99', name: 'Legacy.xlsx', isExcelWorkbook: true },
    ]);
    const client = makeMockClient({
      getSpreadsheetMetadata: getMetadataMock,
      convertExcelToGoogleSheet: convertMock,
      listSpreadsheets: listMock,
    });

    let meta = makeMeta({
      config: { enabled: false, spreadsheetId: 'initial-1', spreadsheetTitle: 'Initial' },
      state: { connectionStatus: 'connected', accountEmail: 'owner@example.com' },
    });

    let tree!: TestRenderer.ReactTestRenderer;
    const renderCard = () => (
      <GoogleSheetsCard
        data={emptyAppData('2026-12-01')}
        sheetsMeta={meta}
        onUpdateSheetsMeta={async (next) => {
          meta = next;
        }}
        onImportPreview={jest.fn()}
        client={client}
      />
    );

    await act(async () => {
      tree = TestRenderer.create(renderCard());
    });

    // Change sheet opens menu with New Sheet, Select existing sheet, Enter sheet URL BELOW Change sheet & Disconnect
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-change-btn' }).props.onPress();
    });
    const serializedAfterChange = JSON.stringify(tree.toJSON());
    const toggleIdx = serializedAfterChange.indexOf('Real-time Sheets sync');
    const disconnectIdx = serializedAfterChange.indexOf('"Disconnect"');
    const setupPanelIdx = serializedAfterChange.indexOf('Change linked Google Sheet');
    expect(toggleIdx).toBeGreaterThan(-1);
    expect(disconnectIdx).toBeGreaterThan(toggleIdx);
    expect(setupPanelIdx).toBeGreaterThan(disconnectIdx);

    expect(tree.root.findByProps({ testID: 'google-sheets-select-existing-btn' }).props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderWidth: 1 })]),
    );
    expect(tree.root.findByProps({ testID: 'google-sheets-enter-url-btn' }).props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderWidth: 1 })]),
    );
    expect(tree.root.findByProps({ testID: 'google-sheets-create-btn' }).props.label).toBe('New Sheet');
    expect(tree.root.findByProps({ testID: 'google-sheets-create-btn' }).props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderWidth: 1 })]),
    );
    expect(tree.root.findByProps({ testID: 'google-sheets-setup-cancel-btn' }).props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderWidth: 1 })]),
    );

    // Enter sheet URL flow
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-enter-url-btn' }).props.onPress();
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-url-input' }).props.onChangeText(
        'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit',
      );
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-url-submit-btn' }).props.onPress();
    });
    expect(getMetadataMock).toHaveBeenCalledWith('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
    expect(meta.config.spreadsheetId).toBe('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');

    await act(async () => {
      tree.update(renderCard());
    });

    // Select .xlsx -> Cancel leaves sheet unchanged
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-change-btn' }).props.onPress();
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-select-existing-btn' }).props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'google-sheets-pick-xlsx-99' }).props.style).toEqual(
      expect.objectContaining({ borderWidth: 1 }),
    );
    expect(tree.root.findByProps({ testID: 'google-sheets-refresh-btn' }).props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderWidth: 1 })]),
    );
    expect(tree.root.findByProps({ testID: 'google-sheets-list-cancel-btn' }).props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderWidth: 1 })]),
    );
    (confirmAsync as jest.Mock).mockResolvedValueOnce(false);
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-pick-xlsx-99' }).props.onPress();
    });
    expect(convertMock).not.toHaveBeenCalled();
    expect(meta.config.spreadsheetId).toBe('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');

    // Select .xlsx -> Confirm converts copy and links converted sheet
    (confirmAsync as jest.Mock).mockResolvedValueOnce(true);
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-pick-xlsx-99' }).props.onPress();
    });
    expect(convertMock).toHaveBeenCalledWith('xlsx-99', 'Legacy.xlsx');
    expect(meta.config.spreadsheetId).toBe('converted-copy-1');
  });

  it('supports Pick .xlsx from Drive / device for nested folder workbooks', async () => {
    const pickDriveMock = jest.fn(async () => ({
      id: 'picked-nested-sheet-1',
      name: 'NestedFolderSheet (WealthWise)',
      parents: ['nested-folder-1'],
    }));
    const client = makeMockClient({
      listSpreadsheets: jest.fn(async () => []),
      pickDriveSpreadsheet: pickDriveMock,
    });
    let meta: {
      config: { enabled: boolean; spreadsheetId?: string; spreadsheetTitle?: string };
      state: {
        connectionStatus: 'connected';
        accountEmail: string;
        lastLocalRevision: number;
        pendingQueue: never[];
      };
    } = {
      config: { enabled: true },
      state: {
        connectionStatus: 'connected' as const,
        accountEmail: 'user@example.com',
        lastLocalRevision: 0,
        pendingQueue: [],
      },
    };
    const onUpdate = jest.fn(async (next) => {
      meta = next;
    });

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-18')}
          sheetsMeta={meta}
          client={client}
          onUpdateSheetsMeta={onUpdate}
          onImportPreview={jest.fn(async () => true)}
        />,
      );
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-select-existing-btn' }).props.onPress();
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-pick-drive-xlsx-btn' }).props.onPress();
    });
    expect(pickDriveMock).toHaveBeenCalled();
    expect(meta.config.spreadsheetId).toBe('picked-nested-sheet-1');
  });
});
