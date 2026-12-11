import type { PersistedCloudBackupMeta } from '../data/metaStore';
import type { CloudBackupRecord } from '../domain/cloudBackup';
import { SCHEMA_VERSION } from '../domain/schemas';

export const DEMO_CLOUD_BACKUP_EMAIL = 'demo.user@example.invalid';
export const DEMO_CLOUD_LAST_BACKUP_MS = Date.UTC(2026, 11, 10, 9, 0, 0);

export const DEMO_CLOUD_BACKUP_META: PersistedCloudBackupMeta = {
  config: {
    enabled: true,
    frequency: 'weekly',
    wifiOnly: true,
    retentionCount: 5,
  },
  state: {
    connected: true,
    accountEmail: DEMO_CLOUD_BACKUP_EMAIL,
    status: 'idle',
    lastBackupAtMs: DEMO_CLOUD_LAST_BACKUP_MS,
    lastAttemptAtMs: DEMO_CLOUD_LAST_BACKUP_MS,
    lastError: null,
  },
};

export const DEMO_CLOUD_BACKUP_RECORDS: readonly CloudBackupRecord[] = [
  {
    id: 'demo-drive-backup-2',
    fileName: `wealthwise-cloud-backup-2026-12-10-v${SCHEMA_VERSION}.wwbackup.json`,
    createdAtMs: DEMO_CLOUD_LAST_BACKUP_MS,
    schemaVersion: SCHEMA_VERSION,
    sizeBytes: 42_180,
  },
  {
    id: 'demo-drive-backup-1',
    fileName: `wealthwise-cloud-backup-2026-12-03-v${SCHEMA_VERSION}.wwbackup.json`,
    createdAtMs: DEMO_CLOUD_LAST_BACKUP_MS - 7 * 86_400_000,
    schemaVersion: SCHEMA_VERSION,
    sizeBytes: 41_024,
  },
];
