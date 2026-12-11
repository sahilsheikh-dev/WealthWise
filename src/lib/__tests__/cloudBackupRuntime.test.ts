import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { createMetaStore, type BackupMeta } from '../../data/metaStore';
import {
  connectCloudBackup,
  createInitialCloudBackupState,
  normalizeCloudBackupConfig,
  type CloudBackupRecord,
} from '../../domain/cloudBackup';
import { emptyAppData } from '../../domain/actions';
import { DEMO_CLOUD_BACKUP_META, DEMO_CLOUD_BACKUP_RECORDS } from '../../mock/cloudBackup';
import {
  CLOUD_BACKUP_TASK_NAME,
  runScheduledCloudBackupCheck,
  syncCloudBackupScheduleRegistration,
} from '../cloudBackupRuntime';
import {
  GoogleDriveOfflineError,
  GoogleDriveTokenRevokedError,
  type GoogleDriveBackupClient,
} from '../googleDriveClient';

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: jest.fn(async () => 'sha256-digest'),
  getRandomBytesAsync: jest.fn(async (n: number) => new Uint8Array(n)),
}));

jest.mock('expo-background-task', () => ({
  registerTaskAsync: jest.fn(async () => undefined),
  unregisterTaskAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-task-manager', () => ({
  isTaskRegisteredAsync: jest.fn(async () => false),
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
  });

  it('provides deterministic demo cloud backup metadata and records', () => {
    expect(DEMO_CLOUD_BACKUP_META.state.connected).toBe(true);
    expect(DEMO_CLOUD_BACKUP_META.state.accountEmail).toBe('demo.user@example.invalid');
    expect(DEMO_CLOUD_BACKUP_RECORDS).toHaveLength(2);
    expect(DEMO_CLOUD_BACKUP_RECORDS[0].createdAtMs).toBeGreaterThan(
      DEMO_CLOUD_BACKUP_RECORDS[1].createdAtMs,
    );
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

    // 1. Offline -> skipped without upload
    const offlineRun = await runScheduledCloudBackupCheck(baseDeps);
    expect(offlineRun).toEqual({ ran: false, reason: 'offline' });
    expect(client.uploadBackup).not.toHaveBeenCalled();

    // 2. Cellular with wifiOnly -> skipped without upload
    const cellularRun = await runScheduledCloudBackupCheck(baseDeps);
    expect(cellularRun).toEqual({ ran: false, reason: 'wifi_required' });
    expect(client.uploadBackup).not.toHaveBeenCalled();

    // 3. Wi-Fi returns -> retries, uploads encrypted backup, and prunes older backup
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
  });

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

    // Subsequent check skips immediately because status is revoked
    const skipped = await runScheduledCloudBackupCheck(runDeps);
    expect(skipped).toEqual({ ran: false, reason: 'revoked' });
  });

  it('registers and unregisters background task schedule cleanly', async () => {
    (TaskManager.isTaskRegisteredAsync as jest.Mock).mockResolvedValueOnce(false);
    await expect(syncCloudBackupScheduleRegistration(true, 'weekly')).resolves.toBe(true);
    expect(BackgroundTask.registerTaskAsync).toHaveBeenCalledWith(CLOUD_BACKUP_TASK_NAME, {
      minimumInterval: 60 * 24 * 7,
    });

    (TaskManager.isTaskRegisteredAsync as jest.Mock).mockResolvedValueOnce(true);
    await expect(syncCloudBackupScheduleRegistration(false, 'weekly')).resolves.toBe(false);
    expect(BackgroundTask.unregisterTaskAsync).toHaveBeenCalledWith(CLOUD_BACKUP_TASK_NAME);
  });
});
