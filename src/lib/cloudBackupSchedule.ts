import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import type { CloudBackupFrequency } from '../domain/cloudBackup';
import { hasCloudBackupPassphrase } from './cloudBackupPassphrase';

export const CLOUD_BACKUP_TASK_NAME = 'wealthwise-cloud-backup-task';

const INTERVAL_MINUTES: Record<Exclude<CloudBackupFrequency, 'manual'>, number> = {
  daily: 60 * 24,
  weekly: 60 * 24 * 7,
  monthly: 60 * 24 * 30,
};

export type ScheduleSyncResult = {
  registered: boolean;
  reason?: 'unavailable' | 'missing_passphrase' | 'disabled' | 'manual_only' | 'error';
};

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
