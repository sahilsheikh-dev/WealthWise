import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { BackupCloudCard, type BackupCloudScheduleAdapter } from '../BackupCloudCard';
import { DEFAULT_CLOUD_BACKUP_META, type PersistedCloudBackupMeta } from '../../data/metaStore';
import {
  connectCloudBackup,
  createInitialCloudBackupState,
  normalizeCloudBackupConfig,
  type CloudBackupRecord,
} from '../../domain/cloudBackup';
import { emptyAppData } from '../../domain/actions';
import { GoogleDriveTokenRevokedError, type GoogleDriveBackupClient } from '../../lib/googleDriveClient';

jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    SafeAreaView: ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
      ReactModule.createElement('SafeAreaView', props, children),
  };
});

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-background-task', () => ({
  BackgroundTaskStatus: { Restricted: 1, Available: 2 },
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  getStatusAsync: jest.fn(async () => 2),
  registerTaskAsync: jest.fn(async () => undefined),
  unregisterTaskAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-task-manager', () => ({
  isTaskRegisteredAsync: jest.fn(async () => false),
  defineTask: jest.fn(),
}));

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async () => 'sha256-digest'),
  getRandomBytesAsync: jest.fn(async (n: number) => new Uint8Array(n)),
}));

jest.mock('../../theme/useTheme', () => ({
  useTheme: () => ({
    mode: 'light',
    resolvedMode: 'light',
    colors: {
      bg: '#f7f8fa',
      surface: '#ffffff',
      surface2: '#f0f2f5',
      surface3: '#e5e7eb',
      border: '#d1d5db',
      text1: '#111827',
      text2: '#4b5563',
      text3: '#6b7280',
      primary: '#2563eb',
      ok: '#16a34a',
      err: '#dc2626',
      info: '#0284c7',
      purple: '#7c3aed',
      primaryDim: '#dbeafe',
      okDim: '#dcfce7',
      errDim: '#fee2e2',
      infoDim: '#e0f2fe',
      purpleDim: '#ede9fe',
    },
  }),
}));

jest.mock('../../lib/googleDriveClient', () => {
  const actual = jest.requireActual('../../lib/googleDriveClient');
  return {
    ...actual,
    createGoogleDriveClient: () => ({
      isConfigured: () => false,
      getNetworkState: async () => ({ isConnected: true, isWifi: true }),
      connect: async () => ({}),
      disconnect: async () => undefined,
      listBackups: async () => [],
      uploadBackup: async () => ({
        id: '1',
        fileName: 'f.json',
        createdAtMs: 0,
        schemaVersion: 27,
        sizeBytes: 10,
      }),
      downloadBackup: async () => '',
      deleteBackup: async () => undefined,
    }),
  };
});

const mockPrepare = jest.fn(async (..._args: unknown[]) => ({
  payload: '{"format":"wealthwise-encrypted-backup"}',
  fileName: 'wealthwise-cloud-backup-2026-12-11-v27.wwbackup.json',
  schemaVersion: 27,
  exportedAt: '2026-12-11T12:00:00.000Z',
}));
const mockRestore = jest.fn(async (..._args: unknown[]) => ({
  ok: true as const,
  data: emptyAppData('2026-12-11'),
  exportedAt: '2026-12-11T12:00:00.000Z',
  schemaVersion: 27,
  summary: {
    transactions: 0,
    goals: 0,
    holdings: 0,
    plans: 0,
    liabilities: 0,
    firstDate: null,
    lastDate: null,
  },
}));

jest.mock('../../domain/cloudBackup', () => {
  const actual = jest.requireActual('../../domain/cloudBackup');
  return {
    ...actual,
    prepareEncryptedCloudBackup: (...args: unknown[]) => mockPrepare(...args),
    restoreEncryptedCloudBackup: (...args: unknown[]) => mockRestore(...args),
  };
});

function createMockClient(overrides: Partial<GoogleDriveBackupClient> = {}): GoogleDriveBackupClient {
  return {
    isConfigured: () => true,
    getNetworkState: jest.fn(async () => ({ isConnected: true, isWifi: true })),
    connect: jest.fn(async () => ({ accountEmail: 'owner@example.com' })),
    disconnect: jest.fn(async () => undefined),
    listBackups: jest.fn(async () => []),
    uploadBackup: jest.fn(async (fileName: string): Promise<CloudBackupRecord> => ({
      id: 'drive-1',
      fileName,
      createdAtMs: 1_700_000_000_000,
      schemaVersion: 27,
      sizeBytes: 120,
    })),
    downloadBackup: jest.fn(async () => '{"format":"wealthwise-encrypted-backup"}'),
    deleteBackup: jest.fn(async () => undefined),
    ...overrides,
  };
}

function createMockScheduleAdapter(
  overrides: Partial<BackupCloudScheduleAdapter> = {},
): BackupCloudScheduleAdapter {
  return {
    isConfigured: jest.fn(async () => false),
    syncRegistration: jest.fn(async () => ({ registered: true })),
    hasPassphrase: jest.fn(async () => false),
    savePassphrase: jest.fn(async () => undefined),
    clearPassphrase: jest.fn(async () => undefined),
    ...overrides,
  };
}

function collectText(node: TestRenderer.ReactTestInstance): string {
  return node.children
    .map((child) => (typeof child === 'string' ? child : collectText(child)))
    .join(' ');
}

describe('BackupCloudCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('connects Google Drive and updates cloud metadata', async () => {
    const onUpdateCloudMeta = jest.fn(async (_next: PersistedCloudBackupMeta) => undefined);
    const client = createMockClient();

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <BackupCloudCard
          data={emptyAppData('2026-12-11')}
          cloudMeta={DEFAULT_CLOUD_BACKUP_META}
          busy={false}
          onUpdateCloudMeta={onUpdateCloudMeta}
          onRestorePreview={jest.fn()}
          client={client}
          nowMs={() => 1_700_000_000_000}
        />,
      );
    });

    const connectBtn = tree.root.findByProps({ accessibilityLabel: 'Connect Google Drive' });
    await act(async () => {
      await connectBtn.props.onPress();
    });

    expect(client.connect).toHaveBeenCalledTimes(1);
    expect(onUpdateCloudMeta).toHaveBeenCalledWith(
      expect.objectContaining({
        state: expect.objectContaining({
          connected: true,
          accountEmail: 'owner@example.com',
          status: 'idle',
        }),
      }),
    );
  });

  it('uploads encrypted backup and prunes older Drive backups beyond retention', async () => {
    const connectedMeta: PersistedCloudBackupMeta = {
      config: normalizeCloudBackupConfig({ enabled: true, frequency: 'daily', retentionCount: 1 }),
      state: connectCloudBackup(createInitialCloudBackupState(), 'owner@example.com'),
    };
    const onUpdateCloudMeta = jest.fn(async () => undefined);
    const client = createMockClient({
      listBackups: jest.fn(async () => [
        { id: 'new-1', fileName: 'new.json', createdAtMs: 2000, schemaVersion: 27, sizeBytes: 100 },
        { id: 'old-1', fileName: 'old.json', createdAtMs: 1000, schemaVersion: 27, sizeBytes: 100 },
      ]),
    });

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <BackupCloudCard
          data={emptyAppData('2026-12-11')}
          cloudMeta={connectedMeta}
          busy={false}
          onUpdateCloudMeta={onUpdateCloudMeta}
          onRestorePreview={jest.fn()}
          client={client}
          nowMs={() => 1_700_000_000_000}
        />,
      );
    });

    const passphraseInput = tree.root.findByProps({ accessibilityLabel: 'Cloud encryption passphrase' });
    await act(async () => {
      passphraseInput.props.onChangeText('very-secure-passphrase');
    });

    const backupBtn = tree.root.findByProps({ accessibilityLabel: 'Back up now' });
    await act(async () => {
      await backupBtn.props.onPress();
    });

    expect(mockPrepare).toHaveBeenCalledTimes(1);
    expect(client.uploadBackup).toHaveBeenCalledTimes(1);
    expect(client.deleteBackup).toHaveBeenCalledWith('old-1');
    expect(onUpdateCloudMeta).toHaveBeenCalledWith(
      expect.objectContaining({
        state: expect.objectContaining({
          lastBackupAtMs: 1_700_000_000_000,
          status: 'idle',
        }),
      }),
    );
  });

  it('transitions to revoked state when Drive returns GoogleDriveTokenRevokedError and supports restore', async () => {
    const connectedMeta: PersistedCloudBackupMeta = {
      config: normalizeCloudBackupConfig({ enabled: true, frequency: 'daily' }),
      state: connectCloudBackup(createInitialCloudBackupState(), 'owner@example.com'),
    };
    const onUpdateCloudMeta = jest.fn(async () => undefined);
    const onRestorePreview = jest.fn();

    const client = createMockClient({
      listBackups: jest
        .fn()
        .mockRejectedValueOnce(new GoogleDriveTokenRevokedError())
        .mockResolvedValueOnce([
          { id: 'drive-9', fileName: 'backup-9.json', createdAtMs: 5000, schemaVersion: 27, sizeBytes: 100 },
        ]),
    });

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <BackupCloudCard
          data={emptyAppData('2026-12-11')}
          cloudMeta={connectedMeta}
          busy={false}
          onUpdateCloudMeta={onUpdateCloudMeta}
          onRestorePreview={onRestorePreview}
          client={client}
          nowMs={() => 1_700_000_000_000}
        />,
      );
    });

    const restoreBtn = tree.root.findByProps({ accessibilityLabel: 'Restore from Google Drive' });
    await act(async () => {
      await restoreBtn.props.onPress();
    });

    expect(onUpdateCloudMeta).toHaveBeenCalledWith(
      expect.objectContaining({
        state: expect.objectContaining({ status: 'revoked' }),
      }),
    );

    // Second attempt succeeds and unlocks preview
    await act(async () => {
      await restoreBtn.props.onPress();
    });
    const unlockBtn = tree.root.findByProps({ accessibilityLabel: 'Unlock selected cloud backup' });
    await act(async () => {
      await unlockBtn.props.onPress();
    });
    expect(client.downloadBackup).toHaveBeenCalledWith('drive-9');
    expect(onRestorePreview).toHaveBeenCalledTimes(1);
    expect(collectText(tree.root)).toContain('Cloud backup unlocked');
  });

  it('registers on enable with passphrase, keeps switch off when unconfigured, and unregisters on manual/disable', async () => {
    const connectedMeta: PersistedCloudBackupMeta = {
      config: normalizeCloudBackupConfig({ enabled: true, frequency: 'daily' }),
      state: connectCloudBackup(createInitialCloudBackupState(), 'owner@example.com'),
    };
    const onUpdateCloudMeta = jest.fn(async () => undefined);
    const client = createMockClient();
    const scheduleAdapter = createMockScheduleAdapter({
      isConfigured: jest.fn(async () => false),
      hasPassphrase: jest.fn(async () => false),
      savePassphrase: jest.fn(async (pass: string) => {
        if (pass.length < 10) throw new Error('Passphrase must be at least 10 characters.');
      }),
    });

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <BackupCloudCard
          data={emptyAppData('2026-12-11')}
          cloudMeta={connectedMeta}
          busy={false}
          onUpdateCloudMeta={onUpdateCloudMeta}
          onRestorePreview={jest.fn()}
          client={client}
          scheduleAdapter={scheduleAdapter}
          nowMs={() => 1_700_000_000_000}
        />,
      );
    });

    // Even though config.enabled is true, isConfigured()=false keeps the displayed switch false
    const autoSwitch = tree.root.findByProps({ accessibilityLabel: 'Automatic cloud backup' });
    expect(autoSwitch.props.value).toBe(false);

    // Enabling without passphrase fails and keeps enabled=false
    await act(async () => {
      await autoSwitch.props.onValueChange(true);
    });
    expect(onUpdateCloudMeta).toHaveBeenLastCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({ enabled: false }),
      }),
    );

    // Entering valid passphrase and enabling saves passphrase and registers background task
    const passphraseInput = tree.root.findByProps({ accessibilityLabel: 'Cloud encryption passphrase' });
    await act(async () => {
      passphraseInput.props.onChangeText('very-secure-passphrase');
    });
    await act(async () => {
      await autoSwitch.props.onValueChange(true);
    });
    expect(scheduleAdapter.savePassphrase).toHaveBeenCalledWith('very-secure-passphrase');
    expect(scheduleAdapter.syncRegistration).toHaveBeenCalledWith(true, 'daily');
    expect(onUpdateCloudMeta).toHaveBeenLastCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({ enabled: true, frequency: 'daily' }),
      }),
    );

    // Disabling unregisters background task and clears SecureStore passphrase
    await act(async () => {
      await autoSwitch.props.onValueChange(false);
    });
    expect(scheduleAdapter.syncRegistration).toHaveBeenLastCalledWith(false, 'daily');
    expect(scheduleAdapter.clearPassphrase).toHaveBeenCalledTimes(1);
    expect(onUpdateCloudMeta).toHaveBeenLastCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({ enabled: false }),
      }),
    );
  });
});
