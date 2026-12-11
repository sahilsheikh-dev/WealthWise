import { z } from 'zod';

import { createBackup, parseBackup, type ParseBackupResult } from './backup';
import {
  DEFAULT_SCRYPT_PARAMS,
  InvalidEnvelope,
  decryptBackup,
  encryptBackup,
  isEncryptedBackup,
  type ScryptParams,
} from './backupCrypto';
import { SCHEMA_VERSION } from './schemas';
import type { AppData } from './types';

export const CLOUD_BACKUP_FREQUENCIES = ['manual', 'daily', 'weekly', 'monthly'] as const;
export type CloudBackupFrequency = (typeof CLOUD_BACKUP_FREQUENCIES)[number];

export const CLOUD_BACKUP_STATUSES = [
  'idle',
  'backing_up',
  'restoring',
  'error',
  'revoked',
] as const;
export type CloudBackupStatus = (typeof CLOUD_BACKUP_STATUSES)[number];

export const MIN_CLOUD_BACKUP_RETENTION = 1;
export const MAX_CLOUD_BACKUP_RETENTION = 30;
export const DEFAULT_CLOUD_BACKUP_RETENTION = 5;

const DAY_MS = 86_400_000;
const FREQUENCY_INTERVAL_MS: Record<Exclude<CloudBackupFrequency, 'manual'>, number> = {
  daily: DAY_MS,
  weekly: 7 * DAY_MS,
  monthly: 30 * DAY_MS,
};

export const cloudBackupConfigSchema = z.strictObject({
  enabled: z.boolean(),
  frequency: z.enum(CLOUD_BACKUP_FREQUENCIES),
  wifiOnly: z.boolean(),
  retentionCount: z.number().int().min(MIN_CLOUD_BACKUP_RETENTION).max(MAX_CLOUD_BACKUP_RETENTION),
});
export type CloudBackupConfig = z.infer<typeof cloudBackupConfigSchema>;

export const cloudBackupRecordSchema = z.strictObject({
  id: z.string().min(1),
  fileName: z.string().min(1),
  createdAtMs: z.number().int().nonnegative(),
  schemaVersion: z.number().int().positive(),
  sizeBytes: z.number().int().nonnegative(),
});
export type CloudBackupRecord = z.infer<typeof cloudBackupRecordSchema>;

export const cloudBackupStateSchema = z.strictObject({
  connected: z.boolean(),
  accountEmail: z.string().email().optional(),
  status: z.enum(CLOUD_BACKUP_STATUSES),
  lastBackupAtMs: z.number().int().nonnegative().nullable(),
  lastAttemptAtMs: z.number().int().nonnegative().nullable(),
  lastError: z.string().max(240).nullable(),
});
export type CloudBackupState = z.infer<typeof cloudBackupStateSchema>;

export type CloudBackupNetworkState = {
  isConnected: boolean;
  isWifi: boolean;
};

export type CloudBackupDueReason =
  | 'due'
  | 'disabled'
  | 'disconnected'
  | 'revoked'
  | 'manual_only'
  | 'in_progress'
  | 'offline'
  | 'wifi_required'
  | 'not_due_yet';

export type CloudBackupDueResult = {
  due: boolean;
  reason: CloudBackupDueReason;
  nextDueAtMs: number | null;
};

export type PrepareEncryptedCloudBackupOptions = {
  exportedAt: string;
  digest: (text: string) => Promise<string>;
  salt: Uint8Array;
  nonce: Uint8Array;
  kdf?: { name: 'scrypt'; params: ScryptParams };
};

export type PreparedEncryptedCloudBackup = {
  payload: string;
  fileName: string;
  schemaVersion: number;
  exportedAt: string;
};

/** Clamp retention count to the supported integer range [1, 30]. */
export function clampCloudRetentionCount(count: number): number {
  if (!Number.isFinite(count)) return DEFAULT_CLOUD_BACKUP_RETENTION;
  const truncated = Math.trunc(count);
  return Math.min(MAX_CLOUD_BACKUP_RETENTION, Math.max(MIN_CLOUD_BACKUP_RETENTION, truncated));
}

/** Normalize partial cloud backup settings into a valid configuration. */
export function normalizeCloudBackupConfig(
  input?: Partial<CloudBackupConfig>,
): CloudBackupConfig {
  return {
    enabled: input?.enabled ?? false,
    frequency: input?.frequency ?? 'manual',
    wifiOnly: input?.wifiOnly ?? true,
    retentionCount: clampCloudRetentionCount(
      input?.retentionCount ?? DEFAULT_CLOUD_BACKUP_RETENTION,
    ),
  };
}

/** Create the default disconnected cloud backup state. */
export function createInitialCloudBackupState(): CloudBackupState {
  return {
    connected: false,
    status: 'idle',
    lastBackupAtMs: null,
    lastAttemptAtMs: null,
    lastError: null,
  };
}

/** Build a deterministic, versioned cloud backup filename from an ISO timestamp. */
export function cloudBackupFileName(
  exportedAt: string,
  schemaVersion: number = SCHEMA_VERSION,
): string {
  const date = new Date(exportedAt);
  if (!Number.isFinite(date.getTime())) {
    throw new Error('Invalid cloud backup export date');
  }
  const stamp = exportedAt.slice(0, 10);
  return `wealthwise-cloud-backup-${stamp}-v${schemaVersion}.wwbackup.json`;
}

/** Compute the next scheduled backup timestamp in epoch milliseconds, or null for manual. */
export function nextScheduledBackupAtMs(
  lastBackupAtMs: number | null,
  frequency: CloudBackupFrequency,
): number | null {
  if (frequency === 'manual') return null;
  if (lastBackupAtMs === null) return 0;
  return lastBackupAtMs + FREQUENCY_INTERVAL_MS[frequency];
}

/** Evaluate whether an automated cloud backup should run for the given state and network. */
export function evaluateCloudBackupDue(
  config: CloudBackupConfig,
  state: CloudBackupState,
  nowMs: number,
  network: CloudBackupNetworkState,
): CloudBackupDueResult {
  const nextDueAtMs = nextScheduledBackupAtMs(state.lastBackupAtMs, config.frequency);

  if (!config.enabled) {
    return { due: false, reason: 'disabled', nextDueAtMs };
  }
  if (!state.connected) {
    return { due: false, reason: 'disconnected', nextDueAtMs };
  }
  if (state.status === 'revoked') {
    return { due: false, reason: 'revoked', nextDueAtMs };
  }
  if (state.status === 'backing_up' || state.status === 'restoring') {
    return { due: false, reason: 'in_progress', nextDueAtMs };
  }
  if (config.frequency === 'manual' || nextDueAtMs === null) {
    return { due: false, reason: 'manual_only', nextDueAtMs: null };
  }
  if (!network.isConnected) {
    return { due: false, reason: 'offline', nextDueAtMs };
  }
  if (config.wifiOnly && !network.isWifi) {
    return { due: false, reason: 'wifi_required', nextDueAtMs };
  }
  if (nowMs < nextDueAtMs) {
    return { due: false, reason: 'not_due_yet', nextDueAtMs };
  }
  return { due: true, reason: 'due', nextDueAtMs };
}

/** Select older cloud backups beyond the retention limit for deletion. */
export function selectCloudBackupsToPrune(
  records: readonly CloudBackupRecord[],
  retentionCount: number,
): CloudBackupRecord[] {
  const keep = clampCloudRetentionCount(retentionCount);
  if (records.length <= keep) return [];
  const sorted = [...records].sort((a, b) => {
    if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
    return a.id.localeCompare(b.id);
  });
  return sorted.slice(keep);
}

/** Validate, serialize, and zero-knowledge encrypt app data prior to cloud upload. */
export async function prepareEncryptedCloudBackup(
  data: AppData,
  passphrase: string,
  options: PrepareEncryptedCloudBackupOptions,
): Promise<PreparedEncryptedCloudBackup> {
  const plainJson = await createBackup(data, {
    exportedAt: options.exportedAt,
    digest: options.digest,
  });
  const payload = await encryptBackup(plainJson, passphrase, {
    salt: options.salt,
    nonce: options.nonce,
    kdf: options.kdf ?? { name: 'scrypt', params: DEFAULT_SCRYPT_PARAMS },
  });
  return {
    payload,
    fileName: cloudBackupFileName(options.exportedAt, SCHEMA_VERSION),
    schemaVersion: SCHEMA_VERSION,
    exportedAt: options.exportedAt,
  };
}

/** Decrypt and validate/migrate an encrypted cloud backup payload in memory. */
export async function restoreEncryptedCloudBackup(
  encryptedPayload: string,
  passphrase: string,
  options: { digest: (text: string) => Promise<string> },
): Promise<ParseBackupResult> {
  if (!isEncryptedBackup(encryptedPayload)) {
    throw new InvalidEnvelope();
  }
  const plainJson = await decryptBackup(encryptedPayload, passphrase);
  return parseBackup(plainJson, { digest: options.digest });
}

/** Mark a Google Drive account as connected in cloud backup state. */
export function connectCloudBackup(
  state: CloudBackupState,
  accountEmail?: string,
): CloudBackupState {
  return {
    ...state,
    connected: true,
    accountEmail,
    status: 'idle',
    lastError: null,
  };
}

/** Clear connection details while preserving disconnected default state. */
export function disconnectCloudBackup(): CloudBackupState {
  return createInitialCloudBackupState();
}

/** Record a successful cloud backup upload timestamp. */
export function markCloudBackupSuccess(
  state: CloudBackupState,
  completedAtMs: number,
): CloudBackupState {
  return {
    ...state,
    status: 'idle',
    lastBackupAtMs: completedAtMs,
    lastAttemptAtMs: completedAtMs,
    lastError: null,
  };
}

/** Record a failed cloud backup attempt without clearing the last good backup time. */
export function markCloudBackupFailure(
  state: CloudBackupState,
  attemptedAtMs: number,
  errorMessage: string,
): CloudBackupState {
  return {
    ...state,
    status: 'error',
    lastAttemptAtMs: attemptedAtMs,
    lastError: errorMessage.slice(0, 240),
  };
}

/** Transition state to revoked when OAuth refresh/access tokens are rejected. */
export function markCloudTokenRevoked(
  state: CloudBackupState,
  attemptedAtMs: number,
  errorMessage = 'Google Drive access was revoked. Reconnect your account.',
): CloudBackupState {
  return {
    ...state,
    status: 'revoked',
    lastAttemptAtMs: attemptedAtMs,
    lastError: errorMessage.slice(0, 240),
  };
}
