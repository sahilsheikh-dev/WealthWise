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
      border: '#e4e4f5',
      primary: '#166534',
      primaryDim: '#dcfce7',
      err: '#b91c1c',
      errDim: '#fee2e2',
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
    listSpreadsheets: async () => [
      { id: 'sheet-1', name: 'WealthWise Finance' },
      { id: 'sheet-2', name: 'Family Budget 2026' },
    ],
    createSpreadsheet: async (title) => ({ id: 'sheet-created', name: title }),
    readSpreadsheet: async () => ({}),
    writeSpreadsheet: async () => ({ spreadsheetTitle: 'WealthWise Finance' }),
    ...overrides,
  };
}

describe('GoogleSheetsCard (Google Sheets only UI & popup flow)', () => {
  beforeEach(() => {
    (confirmAsync as jest.Mock).mockReset();
    (confirmAsync as jest.Mock).mockResolvedValue(true);
  });

  it('shows only Sign in with Google when not connected (and disables when unconfigured)', async () => {
    const unconfiguredClient = makeMockClient({ isConfigured: () => false });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={makeMeta()}
          onUpdateSheetsMeta={jest.fn(async () => undefined)}
          onImportPreview={jest.fn()}
          client={unconfiguredClient}
        />,
      );
    });

    const status = tree.root.findByProps({ testID: 'google-sheets-status' });
    expect(status.props.children).toContain('Not configured');
    const connectBtn = tree.root.findByProps({ testID: 'google-sheets-connect-btn' });
    expect(connectBtn.props.disabled).toBe(true);
    expect(tree.root.findAllByProps({ testID: 'google-sheets-choose-btn' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'google-sheets-change-btn' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'google-sheets-disconnect-btn' })).toHaveLength(0);
  });

  it('omits Not connected box and duplicate Google Sheets integration heading when disconnected', async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={makeMeta()}
          onUpdateSheetsMeta={jest.fn(async () => undefined)}
          onImportPreview={jest.fn()}
          client={makeMockClient()}
        />,
      );
    });

    const rendered = JSON.stringify(tree.toJSON());
    expect(rendered).not.toContain('Google Sheets integration');
    expect(rendered).not.toContain('Not connected');
    expect(tree.root.findAllByProps({ testID: 'google-sheets-status' })).toHaveLength(0);
    const connectBtn = tree.root.findByProps({ testID: 'google-sheets-connect-btn' });
    expect(connectBtn.props.label).toBe('Sign in with Google');
    expect(connectBtn.props.disabled).toBe(false);
  });

  it('transitions from Sign in with Google to Choose Sheet + Disconnect icon, and creates a new sheet via + in popup', async () => {
    const onUpdateSheetsMeta = jest.fn(async (_next: PersistedGoogleSheetsMeta) => undefined);
    const createMock = jest.fn(async (title: string) => ({ id: 'sheet-new', name: title }));
    const client = makeMockClient({ createSpreadsheet: createMock });

    let meta = makeMeta({
      config: { enabled: true, webAppUrl: 'https://script.google.com/macros/s/old/exec' },
    });

    let tree!: TestRenderer.ReactTestRenderer;
    const renderCard = () => (
      <GoogleSheetsCard
        data={emptyAppData('2026-12-01')}
        sheetsMeta={meta}
        onUpdateSheetsMeta={async (next) => {
          meta = next;
          await onUpdateSheetsMeta(next);
        }}
        onImportPreview={jest.fn()}
        client={client}
      />
    );

    await act(async () => {
      tree = TestRenderer.create(renderCard());
    });

    expect(tree.root.findByProps({ testID: 'google-sheets-legacy-notice' })).toBeTruthy();

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-connect-btn' }).props.onPress();
    });
    expect(onUpdateSheetsMeta).toHaveBeenCalled();
    expect(meta.config.webAppUrl).toBeUndefined();
    expect(meta.state.accountEmail).toBe('owner@example.com');

    await act(async () => {
      tree.update(renderCard());
    });

    // Signed in with no sheet linked: shows Select Sheet + Disconnect button only
    expect(tree.root.findByProps({ testID: 'google-sheets-choose-btn' }).props.label).toBe('Select Sheet');
    const disconnectBtn = tree.root.findByProps({ testID: 'google-sheets-disconnect-btn' });
    expect(disconnectBtn.props.label).toBe('Disconnect');
    expect(tree.root.findAllByProps({ testID: 'google-sheets-change-btn' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'google-sheets-enter-url-btn' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'google-sheets-create-btn' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'google-sheets-setup-cancel-btn' })).toHaveLength(0);

    // Open Select Sheet popup -> verify left close (x), centered 'Select sheet' title, right (+), and aligned search bar
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-choose-btn' }).props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'google-sheets-picker-modal' }).props.visible).toBe(true);
    expect(tree.root.findByProps({ testID: 'google-sheets-modal-title' }).props.children).toBe('Select sheet');
    const headerJson = JSON.stringify(tree.toJSON());
    const closeIdx = headerJson.indexOf('google-sheets-modal-close-btn');
    const titleIdx = headerJson.indexOf('Select sheet');
    const plusIdx = headerJson.indexOf('google-sheets-new-sheet-icon-btn');
    expect(closeIdx).toBeGreaterThan(-1);
    expect(titleIdx).toBeGreaterThan(closeIdx);
    expect(plusIdx).toBeGreaterThan(titleIdx);
    expect(tree.root.findByProps({ testID: 'google-sheets-search-input' }).props.style).toEqual(
      expect.objectContaining({ marginHorizontal: 0, width: '100%' }),
    );

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-new-sheet-icon-btn' }).props.onPress();
    });
    const nameInput = tree.root.findByProps({ testID: 'google-sheets-new-name-input' });
    expect(nameInput.props.value).toBe('WealthWise Finance');

    await act(async () => {
      nameInput.props.onChangeText('My Custom WealthWise');
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-create-submit-btn' }).props.onPress();
    });

    expect(createMock).toHaveBeenCalledWith('My Custom WealthWise', expect.any(Object));
    expect(meta.config.spreadsheetId).toBe('sheet-new');
    expect(meta.config.spreadsheetTitle).toBe('My Custom WealthWise');
  });

  it('supports Change Sheet popup search, radio selection, Link/Cancel confirmation, and Disconnect', async () => {
    const client = makeMockClient();
    let meta = makeMeta({
      config: { enabled: false, spreadsheetId: 'sheet-1', spreadsheetTitle: 'WealthWise Finance' },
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

    // Linked state: shows Connected with .gsheet extension, Account with same font style, no separate Spreadsheet line
    const status = tree.root.findByProps({ testID: 'google-sheets-status' });
    const account = tree.root.findByProps({ testID: 'google-sheets-account' });
    expect(status.props.children).toBe('Connected: WealthWise Finance.gsheet');
    expect(account.props.children).toEqual(['Account: ', 'owner@example.com']);
    expect(status.props.style).toEqual(account.props.style);
    expect(tree.root.findAllByProps({ testID: 'google-sheets-sheet-title' })).toHaveLength(0);

    expect(tree.root.findByProps({ testID: 'google-sheets-change-btn' }).props.label).toBe('Change Sheet');
    expect(tree.root.findAllByProps({ testID: 'google-sheets-choose-btn' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'google-sheets-disconnect-btn' }).props.label).toBe('Disconnect');

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-change-btn' }).props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'google-sheets-modal-title' }).props.children).toBe('Change sheet');

    // Search filters sheets by name
    const searchInput = tree.root
      .findByProps({ testID: 'google-sheets-search-input' })
      .findByProps({ accessibilityLabel: 'Search Google Sheets' });
    await act(async () => {
      searchInput.props.onChangeText('Family');
    });
    expect(tree.root.findAllByProps({ testID: 'google-sheets-pick-sheet-1' })).toHaveLength(0);
    const familyRow = tree.root.findByProps({ testID: 'google-sheets-pick-sheet-2' });
    expect(familyRow.props.accessibilityRole).toBe('radio');
    expect(familyRow.props.accessibilityState).toEqual({ checked: false });

    // Cancel on Link confirmation keeps sheet-1 linked and popup open
    (confirmAsync as jest.Mock).mockResolvedValueOnce(false);
    await act(async () => {
      familyRow.props.onPress();
    });
    expect(confirmAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Link Google Sheet?',
        confirmLabel: 'Link',
        cancelLabel: 'Cancel',
      }),
    );
    expect(meta.config.spreadsheetId).toBe('sheet-1');
    expect(tree.root.findByProps({ testID: 'google-sheets-picker-modal' }).props.visible).toBe(true);

    // Confirm Link switches to sheet-2 and closes popup
    (confirmAsync as jest.Mock).mockResolvedValueOnce(true);
    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-pick-sheet-2' }).props.onPress();
    });
    expect(meta.config.spreadsheetId).toBe('sheet-2');
    expect(meta.config.spreadsheetTitle).toBe('Family Budget 2026');
    expect(tree.root.findByProps({ testID: 'google-sheets-picker-modal' }).props.visible).toBe(false);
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

    await act(async () => {
      tree.root.findByProps({ testID: 'google-sheets-connect-btn' }).props.onPress();
    });
    expect(meta.config.spreadsheetId).toBe('sheet-saved-1');
    expect(tree.root.findByProps({ testID: 'google-sheets-picker-modal' }).props.visible).toBe(false);

    meta = {
      ...meta,
      state: { ...meta.state, connectionStatus: 'revoked' },
    };
    await act(async () => {
      tree.update(renderCard());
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
});
