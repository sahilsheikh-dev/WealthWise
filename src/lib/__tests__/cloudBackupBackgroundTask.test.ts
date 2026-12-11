import * as fs from 'fs';
import * as path from 'path';
import * as TaskManager from 'expo-task-manager';

import {
  CLOUD_BACKUP_TASK_NAME,
  executeProductionCloudBackupTask,
} from '../cloudBackupRuntime';

jest.mock('expo-task-manager', () => ({
  defineTask: jest.fn(),
  isTaskRegisteredAsync: jest.fn(async () => false),
}));

jest.mock('../cloudBackupRuntime', () => ({
  CLOUD_BACKUP_TASK_NAME: 'wealthwise-cloud-backup-task',
  executeProductionCloudBackupTask: jest.fn(async () => 1),
}));

describe('cloudBackupBackgroundTask module registration', () => {
  it('defines the background task at module scope and delegates to executeProductionCloudBackupTask', async () => {
    require('../cloudBackupBackgroundTask');

    expect(TaskManager.defineTask).toHaveBeenCalledTimes(1);
    const [taskName, executor] = (TaskManager.defineTask as jest.Mock).mock.calls[0] as [
      string,
      () => Promise<number>,
    ];
    expect(taskName).toBe(CLOUD_BACKUP_TASK_NAME);

    const result = await executor();
    expect(executeProductionCloudBackupTask).toHaveBeenCalledTimes(1);
    expect(result).toBe(1);
  });

  it('keeps WorkManager and RoomDatabase constructors in app.json android.extraProguardRules', () => {
    const appJsonPath = path.resolve(__dirname, '../../../app.json');
    const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8')) as {
      expo: { plugins: unknown[] };
    };
    const buildPropsEntry = appJson.expo.plugins.find(
      (entry): entry is [string, { android?: { extraProguardRules?: string } }] =>
        Array.isArray(entry) && entry[0] === 'expo-build-properties',
    );

    const rules = buildPropsEntry?.[1]?.android?.extraProguardRules ?? '';
    expect(rules).toContain('androidx.room.RoomDatabase');
    expect(rules).toContain('androidx.work.InputMerger');
    expect(rules).toContain('androidx.work.ListenableWorker');
    expect(rules).toContain('<init>()');
  });
});
