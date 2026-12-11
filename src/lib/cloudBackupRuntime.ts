import * as BackgroundTask from 'expo-background-task';
import * as Crypto from 'expo-crypto';
import * as TaskManager from 'expo-task-manager';

import { DEFAULT_CLOUD_BACKUP_META, type BackupMeta } from '../data/metaStore';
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
import type { AppData } from '../domain/types';
import {
  GoogleDriveOfflineError,
  GoogleDriveTokenRevokedError,
  type GoogleDriveBackupClient,
} from './googleDriveClient';

export const CLOUD_BACKUP_TASK_NAME = 'wealthwise-cloud-backup-task';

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

const defaultDigest = (text: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);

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

/** Register or unregister the Expo background cloud-backup task based on config. */
export async function syncCloudBackupScheduleRegistration(
  enabled: boolean,
  frequency: CloudBackupFrequency,
): Promise<boolean> {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(CLOUD_BACKUP_TASK_NAME);
    if (!enabled || frequency === 'manual') {
      if (registered) {
        await BackgroundTask.unregisterTaskAsync(CLOUD_BACKUP_TASK_NAME);
      }
      return false;
    }
    await BackgroundTask.registerTaskAsync(CLOUD_BACKUP_TASK_NAME, {
      minimumInterval: INTERVAL_MINUTES[frequency],
    });
    return true;
  } catch {
    return false;
  }
}
