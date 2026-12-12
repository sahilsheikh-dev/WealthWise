import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import {
  buildGoogleAppsScriptTemplate,
  buildSheetsExportWorkbook,
  createDefaultGoogleSheetsConfig,
  createInitialGoogleSheetsState,
} from '../../domain/googleSheets';
import { emptyAppData } from '../../domain/actions';
import { buildDemoData } from '../../mock/demoData';
import type { PersistedGoogleSheetsMeta } from '../../data/metaStore';
import type { GoogleSheetsClient } from '../../lib/googleSheetsClient';
import { confirmAsync } from '../../lib/confirm';
import { GoogleSheetsCard } from '../GoogleSheetsCard';

const mockFileWrite = jest.fn();
const mockFileCreate = jest.fn();
const mockFileDelete = jest.fn();

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((_dir: unknown, name: string) => ({
    uri: `file:///tmp/${name}`,
    exists: true,
    create: mockFileCreate,
    write: mockFileWrite,
    delete: mockFileDelete,
  })),
  Paths: { cache: 'file:///tmp' },
}));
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

const TEST_URL = 'https://script.google.com/macros/s/test-deploy/exec';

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

describe('GoogleSheetsCard (Apps Script Web App URL)', () => {
  it('validates and connects an Apps Script Web App URL without OAuth', async () => {
    const onUpdateSheetsMeta = jest.fn(async () => undefined);
    const connectMock = jest.fn(async () => ({ spreadsheetTitle: 'My WealthWise Sheet' }));
    const client: GoogleSheetsClient = {
      isConfigured: () => true,
      isOnline: async () => true,
      connect: connectMock,
      disconnect: async () => undefined,
      readSpreadsheet: async () => ({}),
      writeSpreadsheet: async () => ({ spreadsheetTitle: 'My WealthWise Sheet' }),
    };

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={emptyAppData('2026-12-01')}
          sheetsMeta={makeMeta()}
          onUpdateSheetsMeta={onUpdateSheetsMeta}
          onImportPreview={jest.fn()}
          client={client}
        />,
      );
    });

    const urlInput = tree.root.findByProps({ testID: 'google-sheets-url-input' });
    const secretInput = tree.root.findByProps({ testID: 'google-sheets-secret-input' });
    await act(async () => {
      urlInput.props.onChangeText(TEST_URL);
      secretInput.props.onChangeText('my-secret');
    });

    const copyBtn = tree.root.findByProps({ testID: 'google-sheets-copy-script-btn' });
    await act(async () => {
      copyBtn.props.onPress();
    });
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      buildGoogleAppsScriptTemplate('my-secret'),
    );

    const shareFileBtn = tree.root.findByProps({ testID: 'google-sheets-share-file-btn' });
    await act(async () => {
      shareFileBtn.props.onPress();
    });
    expect(mockFileWrite).toHaveBeenCalledWith(buildGoogleAppsScriptTemplate('my-secret'));
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      'file:///tmp/wealthwise-apps-script.gs',
      expect.objectContaining({ mimeType: 'text/plain' }),
    );
    expect(mockFileDelete).toHaveBeenCalled();

    const connectBtn = tree.root.findByProps({ testID: 'google-sheets-connect-btn' });
    await act(async () => {
      connectBtn.props.onPress();
    });

    expect(connectMock).toHaveBeenCalledWith(TEST_URL, 'my-secret');
    expect(onUpdateSheetsMeta).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          webAppUrl: TEST_URL,
          spreadsheetTitle: 'My WealthWise Sheet',
        }),
        state: expect.objectContaining({
          connectionStatus: 'connected',
        }),
      }),
    );
  });

  it('syncs, handles conflicts (Use Local), imports Sheet, and disconnects safely', async () => {
    const data = buildDemoData('2026-12-01');
    const wb = buildSheetsExportWorkbook(data, '2026-12-12T04:00:00.000Z');
    const onUpdateSheetsMeta = jest.fn(async () => undefined);
    const onImportPreview = jest.fn();
    const readSpreadsheet = jest.fn(async () => ({
      ...wb.tabs,
      _SyncMeta: [
        ['key', 'value'],
        ['dataHash', 'external-edit-hash'],
        ['lastSyncedAt', '2026-12-12T04:30:00.000Z'],
      ],
    }));
    const writeSpreadsheet = jest.fn(async () => ({ spreadsheetTitle: 'WealthWise Sheet' }));
    const disconnect = jest.fn(async () => undefined);
    const client: GoogleSheetsClient = {
      isConfigured: () => true,
      isOnline: async () => true,
      connect: async () => ({ spreadsheetTitle: 'WealthWise Sheet' }),
      disconnect,
      readSpreadsheet,
      writeSpreadsheet,
    };

    const meta = makeMeta({
      config: { enabled: true, webAppUrl: TEST_URL, spreadsheetTitle: 'WealthWise Sheet' },
      state: {
        ...createInitialGoogleSheetsState(),
        connectionStatus: 'connected',
        lastSyncedHash: wb.dataHash,
      },
    });

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <GoogleSheetsCard
          data={data}
          sheetsMeta={meta}
          onUpdateSheetsMeta={onUpdateSheetsMeta}
          onImportPreview={onImportPreview}
          client={client}
        />,
      );
    });

    // Toggle real-time sync
    const sw = tree.root.findByProps({ testID: 'google-sheets-realtime-switch' });
    await act(async () => {
      sw.props.onValueChange(false);
    });
    expect(onUpdateSheetsMeta).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({ enabled: false }),
      }),
    );

    // Sync now hits conflict -> resolve with Use Local
    const syncBtn = tree.root.findByProps({ testID: 'google-sheets-sync-now-btn' });
    await act(async () => {
      syncBtn.props.onPress();
    });
    const useLocalBtn = tree.root.findByProps({ testID: 'google-sheets-conflict-use-local' });
    await act(async () => {
      useLocalBtn.props.onPress();
    });
    expect(writeSpreadsheet).toHaveBeenCalled();

    // Import Sheet triggers onImportPreview
    const importBtn = tree.root.findByProps({ testID: 'google-sheets-import-btn' });
    await act(async () => {
      importBtn.props.onPress();
    });
    expect(onImportPreview).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));

    // Disconnect leaves sheet untouched
    const disconnectBtn = tree.root.findByProps({ testID: 'google-sheets-disconnect-btn' });
    await act(async () => {
      disconnectBtn.props.onPress();
    });
    expect(confirmAsync).toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalled();
    expect(onUpdateSheetsMeta).toHaveBeenLastCalledWith({
      config: { enabled: false },
      state: createInitialGoogleSheetsState(),
    });
  });

  it('shows a rebuild/share fallback if ExpoClipboard is unavailable when copying', async () => {
    const spy = jest
      .spyOn(Clipboard, 'setStringAsync')
      .mockRejectedValueOnce(new Error("Cannot find native module 'ExpoClipboard'"));

    const client: GoogleSheetsClient = {
      isConfigured: () => true,
      isOnline: async () => true,
      connect: async () => ({ spreadsheetTitle: 'Sheet' }),
      disconnect: async () => undefined,
      readSpreadsheet: async () => ({}),
      writeSpreadsheet: async () => ({ spreadsheetTitle: 'Sheet' }),
    };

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

    const copyBtn = tree.root.findByProps({ testID: 'google-sheets-copy-script-btn' });
    await act(async () => {
      await copyBtn.props.onPress();
    });

    const errorTexts = tree.root.findAll(
      (node) =>
        typeof node.props.children === 'string'
        && node.props.children.includes('Share .gs File'),
    );
    expect(errorTexts.length).toBeGreaterThan(0);
    spy.mockRestore();
  });

  it('avoids requiring expo-clipboard when globalThis.expo.modules lacks ExpoClipboard', async () => {
    const originalExpo = Reflect.get(globalThis, 'expo');
    Reflect.set(globalThis, 'expo', { modules: {} });
    const spy = jest.spyOn(Clipboard, 'setStringAsync');
    spy.mockClear();

    const client: GoogleSheetsClient = {
      isConfigured: () => true,
      isOnline: async () => true,
      connect: async () => ({ spreadsheetTitle: 'Sheet' }),
      disconnect: async () => undefined,
      readSpreadsheet: async () => ({}),
      writeSpreadsheet: async () => ({ spreadsheetTitle: 'Sheet' }),
    };

    try {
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

      const copyBtn = tree.root.findByProps({ testID: 'google-sheets-copy-script-btn' });
      await act(async () => {
        await copyBtn.props.onPress();
      });

      expect(spy).not.toHaveBeenCalled();
      const errorTexts = tree.root.findAll(
        (node) =>
          typeof node.props.children === 'string'
          && node.props.children.includes('Share .gs File'),
      );
      expect(errorTexts.length).toBeGreaterThan(0);
    } finally {
      Reflect.set(globalThis, 'expo', originalExpo);
      spy.mockRestore();
    }
  });
});
