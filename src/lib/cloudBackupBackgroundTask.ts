import * as TaskManager from 'expo-task-manager';

import {
  CLOUD_BACKUP_TASK_NAME,
  executeProductionCloudBackupTask,
} from './cloudBackupRuntime';

TaskManager.defineTask(CLOUD_BACKUP_TASK_NAME, () => executeProductionCloudBackupTask());
