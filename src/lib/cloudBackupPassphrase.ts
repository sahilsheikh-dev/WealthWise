import * as SecureStore from 'expo-secure-store';

import { PassphraseTooShort } from '../domain/backupCrypto';

export const CLOUD_BACKUP_PASSPHRASE_KEY = 'wealthwise.gdrive.backupPassphrase.v1';
const MIN_PASSPHRASE_CODEPOINTS = 10;

/** Validate and store the user's cloud backup passphrase in hardware-backed SecureStore. */
export async function setCloudBackupPassphrase(passphrase: string): Promise<void> {
  const normalized = passphrase.normalize('NFKC');
  if (Array.from(normalized).length < MIN_PASSPHRASE_CODEPOINTS) {
    throw new PassphraseTooShort();
  }
  await SecureStore.setItemAsync(CLOUD_BACKUP_PASSPHRASE_KEY, passphrase);
}

/** Read the configured cloud backup passphrase from SecureStore, or null if absent. */
export async function getCloudBackupPassphrase(): Promise<string | null> {
  try {
    const value = await SecureStore.getItemAsync(CLOUD_BACKUP_PASSPHRASE_KEY);
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Return true when a non-empty cloud backup passphrase is stored in SecureStore. */
export async function hasCloudBackupPassphrase(): Promise<boolean> {
  return (await getCloudBackupPassphrase()) !== null;
}

/** Remove any stored cloud backup passphrase from SecureStore. */
export async function clearCloudBackupPassphrase(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(CLOUD_BACKUP_PASSPHRASE_KEY);
  } catch {
    // ignore cleanup failures
  }
}
