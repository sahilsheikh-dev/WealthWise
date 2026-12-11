import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { DevSettings } from 'react-native';
import type { StateStorage } from 'zustand/middleware';

import { todayISO } from '../lib/clock';
import { clearCloudBackupPassphrase } from '../lib/cloudBackupPassphrase';
import { LOCK_SETTINGS_KEY } from '../lib/securitySettings';
import { createAppStore } from './createAppStore';
import { createMetaStore } from './metaStore';
import { stateStorage } from './stateStorage';
import {
  isSQLiteFallbackActive,
  SQLITE_FALLBACK_WARNING,
  subscribeSQLiteFallback,
} from './sqliteFallback';
import { reminderScheduler } from '../lib/reminderRuntime';

const asyncStorage: StateStorage = {
  getItem: (name) => AsyncStorage.getItem(name),
  setItem: (name, value) => AsyncStorage.setItem(name, value),
  removeItem: (name) => AsyncStorage.removeItem(name),
};

export const metaStore = createMetaStore(asyncStorage);

export const useAppStore = createAppStore(stateStorage, {
  newId: () => Crypto.randomUUID(),
  today: todayISO,
  now: () => Date.now(),
  reload: () => DevSettings.reload(),
  isDev: __DEV__,
  removeLockSettings: () => SecureStore.deleteItemAsync(LOCK_SETTINGS_KEY),
  clearUiMeta: async () => {
    await Promise.all([metaStore.clearMeta(), clearCloudBackupPassphrase()]);
  },
  cancelReminders: () => reminderScheduler.cancel(),
});

function syncSQLiteFallbackWarning(): void {
  if (isSQLiteFallbackActive()) {
    useAppStore.getState().actions.reportStorageWarning(SQLITE_FALLBACK_WARNING);
  }
}

syncSQLiteFallbackWarning();
subscribeSQLiteFallback(syncSQLiteFallbackWarning);
