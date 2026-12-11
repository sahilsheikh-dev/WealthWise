import * as BackgroundTask from 'expo-background-task';
import * as Crypto from 'expo-crypto';
import * as TaskManager from 'expo-task-manager';

import { DEFAULT_CLOUD_BACKUP_META, type BackupMeta } from '../data/metaStore';
import { stateStorage } from '../data/stateStorage';
import { metaStore as appMetaStore, useAppStore } from '../data/store';
import {
  evaluateCloudBackupDue,
  markCloudBackupFailure,
  markCloudBackupSuccess,
  markCloudTokenRevoked,
  prepareEncryptedCloudBackup,
  selectCloudBackupsToPrune,
  type CloudBackupDueReason,
  type CloudBackupFrequency,
} from '../domain/cloudBackup';
import { appDataSchema } from '../domain/schemas';
import type { AppData } from '../domain/types';
import {
  getCloudBackupPassphrase,
  hasCloudBackupPassphrase,
} from './cloudBackupPassphrase';
import {
  GoogleDriveOfflineError,
  GoogleDriveTokenRevokedError,
  createGoogleDriveClient,
  type GoogleDriveBackupClient,
} from './googleDriveClient';

export const CLOUD_BACKUP_TASK_NAME = 'wealthwise-cloud-backup-task';
const PERSISTED_STORE_KEY = 'wealthwise.app.v1';

const INTERVAL_MINUTES: Record<Exclude<CloudBackupFrequency, 'manual'>, number> = {
  daily: 60 * 24,
  weekly: 60 * 24 * 7,
  monthly: 60 * 24 * 30,
};

export type CloudBackupMetaStoreLike = {
  getMeta: () => Promise<BackupMeta>;
  updateMeta: (patch: Partial<BackupMeta>) => Promise<BackupMeta>;
};

export type ScheduledCloudBackupRunResult =
  | { ran: true; uploadedId: string; prunedIds: string[] }
  | { ran: false; reason: CloudBackupDueReason | 'no_passphrase' | 'error'; error?: string };

export type ScheduledCloudBackupDeps = {
  metaStore: CloudBackupMetaStoreLike;
  client: GoogleDriveBackupClient;
  getData: () => AppData;
  getPassphrase: () => Promise<string | null>;
  nowMs?: () => number;
  digest?: (text: string) => Promise<string>;
  getRandomBytes?: (length: number) => Promise<Uint8Array>;
};

export type ScheduleSyncResult = {
  registered: boolean;
  reason?: 'unavailable' | 'missing_passphrase' | 'disabled' | 'manual_only' | 'error';
};

const defaultDigest = (text: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);

/** Read current AppData from store when ready, or fall back to persisted storage in headless runs. */
export async function readPersistedAppData(): Promise<AppData | null> {
  const storeState = useAppStore.getState();
  if (storeState.status === 'ready') {
    return storeState.data;
  }
  try {
    const raw = await stateStorage.getItem(PERSISTED_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: { data?: unknown } };
    const candidate = parsed?.state?.data;
    const validated = appDataSchema.safeParse(candidate);
    return validated.success ? (validated.data as AppData) : null;
  } catch {
    return null;
  }
}

/** Execute one scheduled cloud backup check with offline fallback, retry preservation, and revocation handling. */
export async function runScheduledCloudBackupCheck({
  metaStore,
  client,
  getData,
  getPassphrase,
  nowMs = () => Date.now(),
  digest = defaultDigest,
  getRandomBytes = (length: number) => Crypto.getRandomBytesAsync(length),
}: ScheduledCloudBackupDeps): Promise<ScheduledCloudBackupRunResult> {
  const meta = await metaStore.getMeta();
  const cloudMeta = meta.cloudBackup ?? DEFAULT_CLOUD_BACKUP_META;
  const { config, state } = cloudMeta;
  const network = await client.getNetworkState();
  const attemptAt = nowMs();

  const dueCheck = evaluateCloudBackupDue(config, state, attemptAt, network);
  if (!dueCheck.due) {
    return { ran: false, reason: dueCheck.reason };
  }

  const passphrase = await getPassphrase();
  if (!passphrase) {
    return { ran: false, reason: 'no_passphrase' };
  }

  try {
    const salt = await getRandomBytes(16);
    const nonce = await getRandomBytes(12);
    const prepared = await prepareEncryptedCloudBackup(getData(), passphrase, {
      exportedAt: new Date(attemptAt).toISOString(),
      digest,
      salt,
      nonce,
    });
    const uploaded = await client.uploadBackup(prepared.fileName, prepared.payload);
    const existing = await client.listBackups();
    const toPrune = selectCloudBackupsToPrune(existing, config.retentionCount);
    const prunedIds: string[] = [];
    for (const oldRecord of toPrune) {
      await client.deleteBackup(oldRecord.id);
      prunedIds.push(oldRecord.id);
    }
    await metaStore.updateMeta({
      cloudBackup: {
        config,
        state: markCloudBackupSuccess(state, attemptAt),
      },
    });
    return { ran: true, uploadedId: uploaded.id, prunedIds };
  } catch (error) {
    if (error instanceof GoogleDriveTokenRevokedError) {
      await metaStore.updateMeta({
        cloudBackup: {
          config,
          state: markCloudTokenRevoked(state, attemptAt, error.message),
        },
      });
      return { ran: false, reason: 'revoked', error: error.message };
    }
    if (error instanceof GoogleDriveOfflineError) {
      await metaStore.updateMeta({
        cloudBackup: {
          config,
          state: markCloudBackupFailure(state, attemptAt, error.message),
        },
      });
      return { ran: false, reason: 'offline', error: error.message };
    }
    const message = error instanceof Error ? error.message : 'Cloud backup failed.';
    await metaStore.updateMeta({
      cloudBackup: {
        config,
        state: markCloudBackupFailure(state, attemptAt, message),
      },
    });
    return { ran: false, reason: 'error', error: message };
  }
}

/** Production background-task handler connected to app data, metadata, Drive client, and SecureStore. */
export async function executeProductionCloudBackupTask(
  overrides?: Partial<Omit<ScheduledCloudBackupDeps, 'getData'>> & {
    readData?: () => Promise<AppData | null>;
  },
): Promise<BackgroundTask.BackgroundTaskResult> {
  try {
    const data = overrides?.readData
      ? await overrides.readData()
      : await readPersistedAppData();
    if (!data) {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }

    const result = await runScheduledCloudBackupCheck({
      metaStore: overrides?.metaStore ?? appMetaStore,
      client: overrides?.client ?? createGoogleDriveClient(),
      getData: () => data,
      getPassphrase: overrides?.getPassphrase ?? getCloudBackupPassphrase,
      nowMs: overrides?.nowMs,
      digest: overrides?.digest,
      getRandomBytes: overrides?.getRandomBytes,
    });

    if (result.ran) {
      return BackgroundTask.BackgroundTaskResult.Success;
    }
    if (
      result.reason === 'error'
      || result.reason === 'revoked'
      || result.reason === 'no_passphrase'
    ) {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
}

/** Return true only when background execution is available, the task is registered, and a passphrase exists. */
export async function isCloudBackupScheduleConfigured(): Promise<boolean> {
  try {
    const [status, registered, hasPassphrase] = await Promise.all([
      BackgroundTask.getStatusAsync(),
      TaskManager.isTaskRegisteredAsync(CLOUD_BACKUP_TASK_NAME),
      hasCloudBackupPassphrase(),
    ]);
    return (
      status === BackgroundTask.BackgroundTaskStatus.Available
      && registered
      && hasPassphrase
    );
  } catch {
    return false;
  }
}

/** Register or unregister the Expo background cloud-backup task based on config and SecureStore passphrase. */
export async function syncCloudBackupScheduleRegistration(
  enabled: boolean,
  frequency: CloudBackupFrequency,
): Promise<ScheduleSyncResult> {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(CLOUD_BACKUP_TASK_NAME);
    if (!enabled) {
      if (registered) {
        await BackgroundTask.unregisterTaskAsync(CLOUD_BACKUP_TASK_NAME);
      }
      return { registered: false, reason: 'disabled' };
    }
    if (frequency === 'manual') {
      if (registered) {
        await BackgroundTask.unregisterTaskAsync(CLOUD_BACKUP_TASK_NAME);
      }
      return { registered: false, reason: 'manual_only' };
    }

    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) {
      if (registered) {
        await BackgroundTask.unregisterTaskAsync(CLOUD_BACKUP_TASK_NAME);
      }
      return { registered: false, reason: 'unavailable' };
    }

    const hasPassphrase = await hasCloudBackupPassphrase();
    if (!hasPassphrase) {
      if (registered) {
        await BackgroundTask.unregisterTaskAsync(CLOUD_BACKUP_TASK_NAME);
      }
      return { registered: false, reason: 'missing_passphrase' };
    }

    await BackgroundTask.registerTaskAsync(CLOUD_BACKUP_TASK_NAME, {
      minimumInterval: INTERVAL_MINUTES[frequency],
    });
    return { registered: true };
  } catch {
    return { registered: false, reason: 'error' };
  }
}
