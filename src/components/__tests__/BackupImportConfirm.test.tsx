import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import BackupScreen from '../../../app/backup';
import { emptyAppData } from '../../domain/actions';

const mockReplaceAllData = jest.fn(async () => ({ ok: true as const }));
const mockUndoImport = jest.fn(async () => ({ ok: true as const }));
const mockConfirmAsync = jest.fn(async (_opts: unknown) => false);
const mockDeleteFile = jest.fn();
let mockPickedText = '{}';
let mockEncrypted = false;
let mockParsedOk = true;

const mockData = {
  ...emptyAppData('2026-10-10'),
  settings: { ...emptyAppData('2026-10-10').settings, name: 'Current Owner' },
};

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  usePathname: () => '/backup',
}));
jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    SafeAreaView: ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
      ReactModule.createElement('SafeAreaView', props, children),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async () => 'sha256-digest'),
  getRandomBytesAsync: jest.fn(async (n: number) => new Uint8Array(n)),
  randomUUID: jest.fn(() => '00000000-0000-4000-8000-000000000001'),
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file:///tmp/picked-backup.json' }],
  })),
}));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => ({
    exists: true,
    text: jest.fn(async () => mockPickedText),
    delete: mockDeleteFile,
    create: jest.fn(),
    write: jest.fn(),
  })),
  Paths: { cache: 'file:///tmp' },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));
jest.mock('../../data/metaStore', () => ({
  createMetaStore: () => ({ getMeta: async () => ({}), updateMeta: async () => ({}) }),
}));
jest.mock('../../data/store', () => ({
  useAppStore: Object.assign(
    (selector: (state: unknown) => unknown) =>
      selector({
        data: mockData,
        undoImport: null,
        actions: {
          replaceAllData: mockReplaceAllData,
          undoImport: mockUndoImport,
        },
      }),
    { getState: () => ({ lastError: null }) },
  ),
}));
jest.mock('../../domain/backup', () => {
  const actual = jest.requireActual('../../domain/backup');
  return {
    ...actual,
    parseBackup: jest.fn(async () =>
      mockParsedOk
        ? {
            ok: true,
            exportedAt: '2026-11-28T00:00:00.000Z',
            data: { ...mockData, settings: { ...mockData.settings, name: 'Imported Owner' } },
            summary: { transactions: 1, goals: 0, holdings: 0, plans: 0, liabilities: 0 },
          }
        : { ok: false, message: 'Invalid backup file.', issues: ['Bad schema'] },
    ),
  };
});
jest.mock('../../domain/backupCrypto', () => {
  const actual = jest.requireActual('../../domain/backupCrypto');
  return {
    ...actual,
    isEncryptedBackup: jest.fn(() => mockEncrypted),
    decryptBackup: jest.fn(async () => '{"plain":true}'),
  };
});
jest.mock('../../lib/confirm', () => ({
  confirmAsync: (opts: unknown) => mockConfirmAsync(opts),
}));
jest.mock('../../lib/clock', () => ({ todayISO: () => '2026-11-28' }));
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => {
    const { themes } = jest.requireActual('../../theme/themes');
    return {
      colors: themes.light.colors,
      isDark: themes.light.isDark,
      themeId: 'light',
      setThemeId: jest.fn(),
    };
  },
}));

describe('Backup import confirmation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPickedText = '{"plain":true}';
    mockEncrypted = false;
    mockParsedOk = true;
  });

  it('prompts Import backup / Cancel after plain backup selection and preserves data + deletes temp file on Cancel', async () => {
    mockConfirmAsync.mockResolvedValueOnce(false);
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<BackupScreen />);
    });

    const importBtn = tree.root.findByProps({ accessibilityLabel: 'Restore backup' });
    await act(async () => {
      await importBtn.props.onPress();
    });

    expect(mockDeleteFile).toHaveBeenCalledTimes(1);
    expect(mockConfirmAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Restore backup?',
        confirmLabel: 'Restore backup',
        destructive: true,
        message: expect.stringContaining('replace ALL data'),
      }),
    );
    expect(mockReplaceAllData).not.toHaveBeenCalled();

    // Preview button uses "Restore backup" wording instead of "Replace my data"
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Replace my data' })).toHaveLength(0);
    const previewRestoreBtns = tree.root.findAll(
      (node) => typeof node.props.onPress === 'function' && node.props.accessibilityLabel === 'Restore backup',
    );
    const previewImportBtn = previewRestoreBtns[previewRestoreBtns.length - 1];
    mockConfirmAsync.mockResolvedValueOnce(true);
    await act(async () => {
      await previewImportBtn.props.onPress();
    });
    expect(mockReplaceAllData).toHaveBeenCalledTimes(1);
  });

  it('prompts Import backup / Cancel after encrypted backup decryption and imports on confirm', async () => {
    mockEncrypted = true;
    mockConfirmAsync.mockResolvedValueOnce(true);
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<BackupScreen />);
    });

    const importBtn = tree.root.findByProps({ accessibilityLabel: 'Restore backup' });
    await act(async () => {
      await importBtn.props.onPress();
    });
    expect(mockReplaceAllData).not.toHaveBeenCalled();

    const unlockBtn = tree.root.findByProps({ accessibilityLabel: 'Unlock backup' });
    await act(async () => {
      await unlockBtn.props.onPress();
    });

    expect(mockConfirmAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Restore backup?',
        confirmLabel: 'Restore backup',
      }),
    );
    expect(mockReplaceAllData).toHaveBeenCalledTimes(1);
  });

  it('toggles export Passphrase and Confirm passphrase visibility independently', async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<BackupScreen />);
    });

    const passphraseInput = () => tree.root.findByProps({ accessibilityLabel: 'Passphrase' });
    const confirmInput = () => tree.root.findByProps({ accessibilityLabel: 'Confirm passphrase' });
    const showButtons = () =>
      tree.root
        .findAllByProps({ accessibilityLabel: 'Show passphrase' })
        .filter((n) => typeof n.props.onPress === 'function');
    const hideButtons = () =>
      tree.root
        .findAllByProps({ accessibilityLabel: 'Hide passphrase' })
        .filter((n) => typeof n.props.onPress === 'function');

    expect(passphraseInput().props.secureTextEntry).toBe(true);
    expect(confirmInput().props.secureTextEntry).toBe(true);
    expect(showButtons()).toHaveLength(2);
    expect(showButtons().map((btn) => btn.find((node) => typeof node.props.name === 'string').props.name)).toEqual(['eye', 'eye']);
    expect(tree.root.findAllByType('text').some((n) => n.children.join('') === 'Show' || n.children.join('') === 'Hide')).toBe(false);

    // Toggle only the first (Passphrase) visibility button
    await act(async () => {
      showButtons()[0].props.onPress();
    });
    expect(passphraseInput().props.secureTextEntry).toBe(false);
    expect(confirmInput().props.secureTextEntry).toBe(true);
    expect(hideButtons()).toHaveLength(1);
    expect(showButtons()).toHaveLength(1);
    expect(hideButtons()[0].find((node) => typeof node.props.name === 'string').props.name).toBe('eye-off');
    expect(showButtons()[0].find((node) => typeof node.props.name === 'string').props.name).toBe('eye');

    // Toggle the remaining Show button (Confirm passphrase)
    await act(async () => {
      showButtons()[0].props.onPress();
    });
    expect(passphraseInput().props.secureTextEntry).toBe(false);
    expect(confirmInput().props.secureTextEntry).toBe(false);
    expect(hideButtons()).toHaveLength(2);
    expect(hideButtons().map((btn) => btn.find((node) => typeof node.props.name === 'string').props.name)).toEqual(['eye-off', 'eye-off']);

    // Hide only the first (Passphrase)
    await act(async () => {
      hideButtons()[0].props.onPress();
    });
    expect(passphraseInput().props.secureTextEntry).toBe(true);
    expect(confirmInput().props.secureTextEntry).toBe(false);
    expect(showButtons()[0].find((node) => typeof node.props.name === 'string').props.name).toBe('eye');
    expect(hideButtons()[0].find((node) => typeof node.props.name === 'string').props.name).toBe('eye-off');
  });

  it('renders Google Sheets integration before Export backup and Restore backup sections', async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<BackupScreen />);
    });
    const serialized = JSON.stringify(tree.toJSON());
    const sheetsIdx = serialized.indexOf('Google Sheets integration');
    const exportIdx = serialized.indexOf('"Export backup"');
    const importIdx = serialized.indexOf('"Restore backup"');
    expect(sheetsIdx).toBeGreaterThan(-1);
    expect(exportIdx).toBeGreaterThan(sheetsIdx);
    expect(importIdx).toBeGreaterThan(exportIdx);
  });

  it('prompts directly with confirmation alert on Google Sheet import and skips bottom preview', async () => {
    mockConfirmAsync.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<BackupScreen />);
    });

    const sheetsCard = tree.root.find((node) => typeof node.props.onImportPreview === 'function');
    const sheetsPreview = {
      ok: true as const,
      exportedAt: '2026-12-12T00:00:00.000Z',
      data: { ...mockData, settings: { ...mockData.settings, name: 'Sheet Owner' } },
      summary: { transactions: 2, goals: 1, holdings: 0, plans: 0, liabilities: 0 },
    };

    let cancelledResult: unknown;
    await act(async () => {
      cancelledResult = await sheetsCard.props.onImportPreview(sheetsPreview);
    });
    expect(cancelledResult).toBe(false);
    expect(mockConfirmAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Restore backup?',
        confirmLabel: 'Restore backup',
        destructive: true,
      }),
    );
    expect(mockReplaceAllData).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).not.toContain('Backup from ');

    let confirmedResult: unknown;
    await act(async () => {
      confirmedResult = await sheetsCard.props.onImportPreview(sheetsPreview);
    });
    expect(confirmedResult).toBe(true);
    expect(mockReplaceAllData).toHaveBeenCalledWith(sheetsPreview.data);
    expect(JSON.stringify(tree.toJSON())).toContain('Your data was imported. You can undo this import below.');
  });
});
