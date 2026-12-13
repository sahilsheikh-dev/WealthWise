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

function makeMeta(overrides?: Partial<PersistedGoogleSheetsMeta>): PersistedGoogleSheetsMeta {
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
});
