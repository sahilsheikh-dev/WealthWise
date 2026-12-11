import * as BackgroundTask from 'expo-background-task';
import * as SecureStore from 'expo-secure-store';
import * as TaskManager from 'expo-task-manager';

import { createMetaStore, type BackupMeta } from '../../data/metaStore';
import { emptyAppData } from '../../domain/actions';
import { PassphraseTooShort } from '../../domain/backupCrypto';
import {
  connectCloudBackup,
  createInitialCloudBackupState,
  normalizeCloudBackupConfig,
  type CloudBackupRecord,
} from '../../domain/cloudBackup';
import { DEMO_CLOUD_BACKUP_META, DEMO_CLOUD_BACKUP_RECORDS } from '../../mock/cloudBackup';
import {
  CLOUD_BACKUP_PASSPHRASE_KEY,
  clearCloudBackupPassphrase,
  getCloudBackupPassphrase,
  hasCloudBackupPassphrase,
  setCloudBackupPassphrase,
} from '../cloudBackupPassphrase';
import {
  CLOUD_BACKUP_TASK_NAME,
  executeProductionCloudBackupTask,
  isCloudBackupScheduleConfigured,
  runScheduledCloudBackupCheck,
  syncCloudBackupScheduleRegistration,
} from '../cloudBackupRuntime';
import {
  GoogleDriveOfflineError,
  GoogleDriveTokenRevokedError,
  type GoogleDriveBackupClient,
} from '../googleDriveClient';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(), removeItem: jest.fn() },
}));

jest.mock('expo-sqlite/kv-store', () => ({
  SQLiteStorage: jest.fn().mockImplementation(() => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  })),
}));

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async () => 'sha256-digest'),
  getRandomBytesAsync: jest.fn(async (n: number) => new Uint8Array(n)),
}));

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

const { createHash } = jest.requireActual<{
  createHash: (algorithm: string) => { update: (text: string) => { digest: (encoding: 'hex') => string } };
}>('crypto');
const realDigest = async (text: string) => createHash('sha256').update(text).digest('hex');

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: async (key: string) => store.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: async (key: string) => {
      store.delete(key);
    },
  };
}

function createStubClient(overrides: Partial<GoogleDriveBackupClient> = {}): GoogleDriveBackupClient {
  return {
    isConfigured: () => true,
    getNetworkState: jest.fn(async () => ({ isConnected: true, isWifi: true })),
    connect: jest.fn(async () => ({ accountEmail: 'owner@example.com' })),
    disconnect: jest.fn(async () => undefined),
    listBackups: jest.fn(async () => []),
    uploadBackup: jest.fn(async (fileName: string): Promise<CloudBackupRecord> => ({
      id: 'uploaded-1',
      fileName,
      createdAtMs: 1_700_000_000_000,
      schemaVersion: 27,
      sizeBytes: 500,
    })),
    downloadBackup: jest.fn(async () => ''),
    deleteBackup: jest.fn(async () => undefined),
    ...overrides,
  };
}

describe('cloudBackupRuntime and deterministic demo fixtures', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (BackgroundTask.getStatusAsync as jest.Mock).mockResolvedValue(2);
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
  });

  it('provides deterministic demo cloud backup metadata and records', () => {
    expect(DEMO_CLOUD_BACKUP_META.state.connected).toBe(true);
    expect(DEMO_CLOUD_BACKUP_META.state.accountEmail).toBe('demo.user@example.invalid');
    expect(DEMO_CLOUD_BACKUP_RECORDS).toHaveLength(2);
    expect(DEMO_CLOUD_BACKUP_RECORDS[0].createdAtMs).toBeGreaterThan(
      DEMO_CLOUD_BACKUP_RECORDS[1].createdAtMs,
    );
  });

  it('validates and stores cloud backup passphrase exclusively in SecureStore', async () => {
    await expect(setCloudBackupPassphrase('short')).rejects.toBeInstanceOf(PassphraseTooShort);
    await setCloudBackupPassphrase('valid-cloud-passphrase');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      CLOUD_BACKUP_PASSPHRASE_KEY,
      'valid-cloud-passphrase',
    );

    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce('valid-cloud-passphrase');
    await expect(getCloudBackupPassphrase()).resolves.toBe('valid-cloud-passphrase');

    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce('valid-cloud-passphrase');
    await expect(hasCloudBackupPassphrase()).resolves.toBe(true);

    await clearCloudBackupPassphrase();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(CLOUD_BACKUP_PASSPHRASE_KEY);
  });

  it('skips when offline or cellular-only and retries cleanly when Wi-Fi returns', async () => {
    const metaStore = createMetaStore(createMemoryStorage());
    const initialCloud: NonNullable<BackupMeta['cloudBackup']> = {
      config: normalizeCloudBackupConfig({ enabled: true, frequency: 'daily', wifiOnly: true, retentionCount: 1 }),
      state: connectCloudBackup(createInitialCloudBackupState(), 'owner@example.com'),
    };
    await metaStore.updateMeta({ cloudBackup: initialCloud });

    const client = createStubClient({
      getNetworkState: jest
        .fn()
        .mockResolvedValueOnce({ isConnected: false, isWifi: false })
        .mockResolvedValueOnce({ isConnected: true, isWifi: false })
        .mockResolvedValueOnce({ isConnected: true, isWifi: true }),
      listBackups: jest.fn(async () => [
        { id: 'uploaded-1', fileName: 'new.json', createdAtMs: 2000, schemaVersion: 27, sizeBytes: 500 },
        { id: 'old-1', fileName: 'old.json', createdAtMs: 1000, schemaVersion: 27, sizeBytes: 500 },
      ]),
    });

    const baseDeps = {
      metaStore,
      client,
      getData: () => emptyAppData('2026-12-11'),
      getPassphrase: async () => 'cloud-runtime-passphrase',
      nowMs: () => 1_700_000_000_000,
      digest: realDigest,
    };

    const offlineRun = await runScheduledCloudBackupCheck(baseDeps);
    expect(offlineRun).toEqual({ ran: false, reason: 'offline' });
    expect(client.uploadBackup).not.toHaveBeenCalled();

    const cellularRun = await runScheduledCloudBackupCheck(baseDeps);
    expect(cellularRun).toEqual({ ran: false, reason: 'wifi_required' });
    expect(client.uploadBackup).not.toHaveBeenCalled();

    const wifiRun = await runScheduledCloudBackupCheck(baseDeps);
    expect(wifiRun).toEqual({
      ran: true,
      uploadedId: 'uploaded-1',
      prunedIds: ['old-1'],
    });
    expect(client.deleteBackup).toHaveBeenCalledWith('old-1');
    const updated = await metaStore.getMeta();
    expect(updated.cloudBackup?.state.lastBackupAtMs).toBe(1_700_000_000_000);
    expect(updated.cloudBackup?.state.status).toBe('idle');
  }, 30_000);

  it('preserves lastBackupAtMs on transient error and transitions to revoked on token revocation', async () => {
    const metaStore = createMetaStore(createMemoryStorage());
    const initialCloud: NonNullable<BackupMeta['cloudBackup']> = {
      config: normalizeCloudBackupConfig({ enabled: true, frequency: 'daily', wifiOnly: false }),
      state: {
        ...connectCloudBackup(createInitialCloudBackupState(), 'owner@example.com'),
        lastBackupAtMs: 1_000_000,
      },
    };
    await metaStore.updateMeta({ cloudBackup: initialCloud });

    const client = createStubClient({
      uploadBackup: jest
        .fn()
        .mockRejectedValueOnce(new GoogleDriveOfflineError())
        .mockRejectedValueOnce(new GoogleDriveTokenRevokedError()),
    });

    const runDeps = {
      metaStore,
      client,
      getData: () => emptyAppData('2026-12-11'),
      getPassphrase: async () => 'cloud-runtime-passphrase',
      nowMs: () => 200_000_000,
      digest: realDigest,
    };

    const failedOffline = await runScheduledCloudBackupCheck(runDeps);
    expect(failedOffline).toMatchObject({ ran: false, reason: 'offline' });
    expect((await metaStore.getMeta()).cloudBackup?.state.lastBackupAtMs).toBe(1_000_000);

    const revoked = await runScheduledCloudBackupCheck(runDeps);
    expect(revoked).toMatchObject({ ran: false, reason: 'revoked' });
    expect((await metaStore.getMeta()).cloudBackup?.state.status).toBe('revoked');

    const skipped = await runScheduledCloudBackupCheck(runDeps);
    expect(skipped).toEqual({ ran: false, reason: 'revoked' });
  }, 30_000);

  it('requires Available status and SecureStore passphrase to register and unregisters on disable/manual', async () => {
    (TaskManager.isTaskRegisteredAsync as jest.Mock).mockResolvedValue(false);
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(null);
    await expect(syncCloudBackupScheduleRegistration(true, 'weekly')).resolves.toEqual({
      registered: false,
      reason: 'missing_passphrase',
    });

    (BackgroundTask.getStatusAsync as jest.Mock).mockResolvedValueOnce(1);
    await expect(syncCloudBackupScheduleRegistration(true, 'weekly')).resolves.toEqual({
      registered: false,
      reason: 'unavailable',
    });

    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce('valid-cloud-passphrase');
    await expect(syncCloudBackupScheduleRegistration(true, 'weekly')).resolves.toEqual({
      registered: true,
    });
    expect(BackgroundTask.registerTaskAsync).toHaveBeenCalledWith(CLOUD_BACKUP_TASK_NAME, {
      minimumInterval: 60 * 24 * 7,
    });

    (TaskManager.isTaskRegisteredAsync as jest.Mock).mockResolvedValueOnce(true);
    await expect(syncCloudBackupScheduleRegistration(true, 'manual')).resolves.toEqual({
      registered: false,
      reason: 'manual_only',
    });
    expect(BackgroundTask.unregisterTaskAsync).toHaveBeenCalledWith(CLOUD_BACKUP_TASK_NAME);

    (TaskManager.isTaskRegisteredAsync as jest.Mock).mockResolvedValueOnce(true);
    await expect(syncCloudBackupScheduleRegistration(false, 'weekly')).resolves.toEqual({
      registered: false,
      reason: 'disabled',
    });
    expect(BackgroundTask.unregisterTaskAsync).toHaveBeenCalledTimes(2);

    (TaskManager.isTaskRegisteredAsync as jest.Mock).mockResolvedValueOnce(true);
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce('valid-cloud-passphrase');
    await expect(isCloudBackupScheduleConfigured()).resolves.toBe(true);
  });

  it('executes production task handler and maps outcomes to BackgroundTaskResult', async () => {
    const metaStore = createMetaStore(createMemoryStorage());
    await metaStore.updateMeta({
      cloudBackup: {
        config: normalizeCloudBackupConfig({ enabled: true, frequency: 'daily', wifiOnly: false }),
        state: connectCloudBackup(createInitialCloudBackupState(), 'owner@example.com'),
      },
    });
    const client = createStubClient();

    const successResult = await executeProductionCloudBackupTask({
      metaStore,
      client,
      readData: async () => emptyAppData('2026-12-11'),
      getPassphrase: async () => 'valid-cloud-passphrase',
      nowMs: () => 1_700_000_000_000,
      digest: realDigest,
    });
    expect(successResult).toBe(BackgroundTask.BackgroundTaskResult.Success);
    expect(client.uploadBackup).toHaveBeenCalledTimes(1);

    const missingDataResult = await executeProductionCloudBackupTask({
      metaStore,
      client,
      readData: async () => null,
    });
    expect(missingDataResult).toBe(BackgroundTask.BackgroundTaskResult.Failed);
  }, 30_000);
});
