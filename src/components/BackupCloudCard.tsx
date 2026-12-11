import { Feather } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Dropdown } from './Dropdown';
import { SwitchRow } from './form/SwitchRow';
import { AppText, Button, Card } from './ui';
import type { PersistedCloudBackupMeta } from '../data/metaStore';
import {
  CLOUD_BACKUP_FREQUENCIES,
  connectCloudBackup,
  createInitialCloudBackupState,
  disconnectCloudBackup,
  markCloudBackupFailure,
  markCloudBackupSuccess,
  markCloudTokenRevoked,
  normalizeCloudBackupConfig,
  prepareEncryptedCloudBackup,
  restoreEncryptedCloudBackup,
  selectCloudBackupsToPrune,
  type CloudBackupConfig,
  type CloudBackupFrequency,
  type CloudBackupRecord,
  type CloudBackupState,
} from '../domain/cloudBackup';
import type { ParseBackupResult } from '../domain/backup';
import {
  InvalidEnvelope,
  KdfParametersOutOfRange,
  PassphraseTooShort,
  UnsupportedEnvelopeVersion,
  WrongPassphraseOrTampered,
} from '../domain/backupCrypto';
import type { AppData } from '../domain/types';
import { formatDate } from '../lib/format';
import {
  clearCloudBackupPassphrase,
  hasCloudBackupPassphrase,
  setCloudBackupPassphrase,
} from '../lib/cloudBackupPassphrase';
import {
  isCloudBackupScheduleConfigured,
  syncCloudBackupScheduleRegistration,
  type ScheduleSyncResult,
} from '../lib/cloudBackupSchedule';
import {
  GoogleDriveNotConfiguredError,
  GoogleDriveOfflineError,
  GoogleDriveTokenRevokedError,
  createGoogleDriveClient,
  type GoogleDriveBackupClient,
} from '../lib/googleDriveClient';
import { typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

const FREQUENCY_OPTIONS: { value: CloudBackupFrequency; title: string }[] = [
  { value: 'manual', title: 'Manual only' },
  { value: 'daily', title: 'Daily' },
  { value: 'weekly', title: 'Weekly' },
  { value: 'monthly', title: 'Monthly' },
];

const RETENTION_OPTIONS = [
  { value: '3', title: 'Keep latest 3' },
  { value: '5', title: 'Keep latest 5' },
  { value: '10', title: 'Keep latest 10' },
];

type CloudPassphraseForm = {
  cloudPassphrase: string;
};

export type BackupCloudScheduleAdapter = {
  isConfigured: () => Promise<boolean>;
  syncRegistration: (enabled: boolean, frequency: CloudBackupFrequency) => Promise<ScheduleSyncResult>;
  hasPassphrase: () => Promise<boolean>;
  savePassphrase: (passphrase: string) => Promise<void>;
  clearPassphrase: () => Promise<void>;
};

const defaultScheduleAdapter: BackupCloudScheduleAdapter = {
  isConfigured: isCloudBackupScheduleConfigured,
  syncRegistration: syncCloudBackupScheduleRegistration,
  hasPassphrase: hasCloudBackupPassphrase,
  savePassphrase: setCloudBackupPassphrase,
  clearPassphrase: clearCloudBackupPassphrase,
};

export type BackupCloudCardProps = {
  data: AppData;
  cloudMeta: PersistedCloudBackupMeta;
  busy: boolean;
  onUpdateCloudMeta: (next: PersistedCloudBackupMeta) => Promise<void>;
  onRestorePreview: (preview: Extract<ParseBackupResult, { ok: true }>) => void;
  client?: GoogleDriveBackupClient;
  scheduleAdapter?: BackupCloudScheduleAdapter;
  nowMs?: () => number;
};

const defaultClient = createGoogleDriveClient();
const digest = (text: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);

function formatCloudTimestamp(ms: number | null): string {
  if (ms === null) return 'Never backed up';
  const iso = new Date(ms).toISOString().slice(0, 10);
  return formatDate(iso);
}

function cloudErrorMessage(error: unknown): string {
  if (
    error instanceof GoogleDriveNotConfiguredError
    || error instanceof GoogleDriveOfflineError
    || error instanceof GoogleDriveTokenRevokedError
    || error instanceof InvalidEnvelope
    || error instanceof KdfParametersOutOfRange
    || error instanceof PassphraseTooShort
    || error instanceof UnsupportedEnvelopeVersion
    || error instanceof WrongPassphraseOrTampered
  ) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Cloud backup request failed. Try again.';
}

export function BackupCloudCard({
  data,
  cloudMeta,
  busy,
  onUpdateCloudMeta,
  onRestorePreview,
  client = defaultClient,
  scheduleAdapter = defaultScheduleAdapter,
  nowMs = () => Date.now(),
}: BackupCloudCardProps) {
  const { colors } = useTheme();
  const [localBusy, setLocalBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [remoteBackups, setRemoteBackups] = useState<CloudBackupRecord[] | null>(null);
  const [selectedBackupId, setSelectedBackupId] = useState<string>('');
  const [scheduleConfigured, setScheduleConfigured] = useState(false);
  const { control, setValue } = useForm<CloudPassphraseForm>({
    defaultValues: { cloudPassphrase: '' },
  });
  const cloudPassphrase = useWatch({ control, name: 'cloudPassphrase' }) ?? '';

  const isDisabled = busy || localBusy;
  const resolvedMeta: PersistedCloudBackupMeta = cloudMeta ?? {
    config: normalizeCloudBackupConfig(),
    state: createInitialCloudBackupState(),
  };
  const { config, state } = resolvedMeta;
  const oauthConfigured = client.isConfigured();
  const effectiveAutoEnabled = config.enabled && scheduleConfigured;

  useEffect(() => {
    let active = true;
    void scheduleAdapter.isConfigured().then((configured) => {
      if (!active) return;
      setScheduleConfigured(configured);
    });
    return () => {
      active = false;
    };
  }, [config.enabled, config.frequency, scheduleAdapter]);

  const updateConfig = async (patch: Partial<CloudBackupConfig>) => {
    setErrorMessage(null);
    const nextConfig = normalizeCloudBackupConfig({ ...config, ...patch });
    await onUpdateCloudMeta({ config: nextConfig, state });
  };

  const handleToggleAutoBackup = async (enabled: boolean) => {
    setLocalBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      if (!enabled) {
        await scheduleAdapter.syncRegistration(false, config.frequency);
        await scheduleAdapter.clearPassphrase();
        setScheduleConfigured(false);
        await updateConfig({ enabled: false });
        return;
      }

      const targetFrequency: CloudBackupFrequency =
        config.frequency === 'manual' ? 'daily' : config.frequency;
      const alreadyHasPassphrase = await scheduleAdapter.hasPassphrase();
      if (!alreadyHasPassphrase) {
        await scheduleAdapter.savePassphrase(cloudPassphrase);
      }

      const syncResult = await scheduleAdapter.syncRegistration(true, targetFrequency);
      if (!syncResult.registered) {
        setScheduleConfigured(false);
        await updateConfig({ enabled: false });
        setErrorMessage(
          syncResult.reason === 'missing_passphrase'
            ? 'Enter a cloud encryption passphrase (at least 10 characters) before enabling automatic backups.'
            : 'Background task scheduling is unavailable on this platform.',
        );
        return;
      }

      setScheduleConfigured(true);
      setValue('cloudPassphrase', '');
      await updateConfig({ enabled: true, frequency: targetFrequency });
      setStatusMessage('Automatic cloud backup scheduled.');
    } catch (error) {
      setScheduleConfigured(false);
      await updateConfig({ enabled: false });
      setErrorMessage(cloudErrorMessage(error));
    } finally {
      setLocalBusy(false);
    }
  };

  const handleFrequencyChange = async (nextFrequency: CloudBackupFrequency) => {
    setLocalBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      if (nextFrequency === 'manual') {
        await scheduleAdapter.syncRegistration(false, 'manual');
        await scheduleAdapter.clearPassphrase();
        setScheduleConfigured(false);
        await updateConfig({ enabled: false, frequency: 'manual' });
        return;
      }
      if (effectiveAutoEnabled) {
        const syncResult = await scheduleAdapter.syncRegistration(true, nextFrequency);
        if (!syncResult.registered) {
          setScheduleConfigured(false);
          await updateConfig({ enabled: false, frequency: nextFrequency });
          setErrorMessage('Background task scheduling is unavailable on this platform.');
          return;
        }
        setScheduleConfigured(true);
      }
      await updateConfig({ frequency: nextFrequency });
    } catch (error) {
      setErrorMessage(cloudErrorMessage(error));
    } finally {
      setLocalBusy(false);
    }
  };

  const updateState = async (nextState: CloudBackupState) => {
    await onUpdateCloudMeta({ config, state: nextState });
  };

  const handleConnect = async () => {
    setLocalBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await client.connect();
      const nextState = connectCloudBackup(state, result.accountEmail);
      await updateState(nextState);
      setStatusMessage(
        result.accountEmail
          ? `Connected to Google Drive (${result.accountEmail}).`
          : 'Connected to Google Drive.',
      );
    } catch (error) {
      setErrorMessage(cloudErrorMessage(error));
    } finally {
      setLocalBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setLocalBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await scheduleAdapter.syncRegistration(false, config.frequency);
      await scheduleAdapter.clearPassphrase();
      setScheduleConfigured(false);
      await client.disconnect();
      setRemoteBackups(null);
      setSelectedBackupId('');
      await onUpdateCloudMeta({
        config: normalizeCloudBackupConfig({ ...config, enabled: false }),
        state: disconnectCloudBackup(),
      });
      setStatusMessage('Disconnected from Google Drive.');
    } catch (error) {
      setErrorMessage(cloudErrorMessage(error));
    } finally {
      setLocalBusy(false);
    }
  };

  const handleBackUpNow = async () => {
    setLocalBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    const attemptAt = nowMs();
    try {
      const net = await client.getNetworkState();
      if (!net.isConnected) {
        const offlineMsg = 'You are offline. Local data is safe; connect to the internet to back up to Google Drive.';
        await updateState(markCloudBackupFailure(state, attemptAt, offlineMsg));
        setErrorMessage(offlineMsg);
        return;
      }
      if (config.wifiOnly && !net.isWifi) {
        const wifiMsg = 'Wi-Fi only is enabled. Connect to Wi-Fi or turn off Wi-Fi only to back up now.';
        setErrorMessage(wifiMsg);
        return;
      }
      const salt = await Crypto.getRandomBytesAsync(16);
      const nonce = await Crypto.getRandomBytesAsync(12);
      const prepared = await prepareEncryptedCloudBackup(data, cloudPassphrase, {
        exportedAt: new Date(attemptAt).toISOString(),
        digest,
        salt,
        nonce,
      });
      await client.uploadBackup(prepared.fileName, prepared.payload);
      const existing = await client.listBackups();
      const toPrune = selectCloudBackupsToPrune(existing, config.retentionCount);
      for (const oldRecord of toPrune) {
        await client.deleteBackup(oldRecord.id);
      }
      await updateState(markCloudBackupSuccess(state, attemptAt));
      setValue('cloudPassphrase', '');
      setStatusMessage('Encrypted backup uploaded to Google Drive.');
    } catch (error) {
      const message = cloudErrorMessage(error);
      if (error instanceof GoogleDriveTokenRevokedError) {
        await updateState(markCloudTokenRevoked(state, attemptAt, message));
      } else {
        await updateState(markCloudBackupFailure(state, attemptAt, message));
      }
      setErrorMessage(message);
    } finally {
      setLocalBusy(false);
    }
  };

  const handleLoadRemoteBackups = async () => {
    setLocalBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    const attemptAt = nowMs();
    try {
      const backups = await client.listBackups();
      setRemoteBackups(backups);
      if (backups.length === 0) {
        setStatusMessage('No WealthWise backups found in Google Drive appDataFolder.');
      } else {
        setSelectedBackupId(backups[0].id);
      }
    } catch (error) {
      const message = cloudErrorMessage(error);
      if (error instanceof GoogleDriveTokenRevokedError) {
        await updateState(markCloudTokenRevoked(state, attemptAt, message));
      }
      setErrorMessage(message);
    } finally {
      setLocalBusy(false);
    }
  };

  const handleRestoreSelected = async () => {
    if (!selectedBackupId) return;
    setLocalBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    const attemptAt = nowMs();
    try {
      const encryptedPayload = await client.downloadBackup(selectedBackupId);
      const parsed = await restoreEncryptedCloudBackup(encryptedPayload, cloudPassphrase, {
        digest,
      });
      if (!parsed.ok) {
        setErrorMessage(parsed.message);
        return;
      }
      setValue('cloudPassphrase', '');
      setRemoteBackups(null);
      onRestorePreview(parsed);
      setStatusMessage('Cloud backup unlocked. Review the preview below to replace local data.');
    } catch (error) {
      const message = cloudErrorMessage(error);
      if (error instanceof GoogleDriveTokenRevokedError) {
        await updateState(markCloudTokenRevoked(state, attemptAt, message));
      }
      setErrorMessage(message);
    } finally {
      setLocalBusy(false);
    }
  };

  const accountSummary = state.connected
    ? state.status === 'revoked'
      ? 'Access revoked — reconnect Google Drive'
      : state.accountEmail
        ? `Connected: ${state.accountEmail}`
        : 'Connected to Google Drive'
    : 'Not connected';

  return (
    <Card>
      <View style={styles.headerRow}>
        <Feather name="cloud" size={18} color={colors.primary} />
        <AppText weight="semibold" style={{ flex: 1 }}>
          {accountSummary}
        </AppText>
      </View>
      <AppText style={[typography.meta, { color: colors.text3, marginTop: 4 }]}>
        Last backup: {formatCloudTimestamp(state.lastBackupAtMs)}
      </AppText>
      {!oauthConfigured ? (
        <AppText style={[typography.meta, { color: colors.text2, marginTop: 6, lineHeight: 18 }]}>
          Google OAuth client ID is not configured in this build. Local backups remain fully available.
        </AppText>
      ) : null}
      {state.lastError ? (
        <AppText accessibilityRole="alert" style={[typography.meta, { color: colors.err, marginTop: 6 }]}>
          {state.lastError}
        </AppText>
      ) : null}

      <View style={styles.actionRow}>
        {state.connected && state.status !== 'revoked' ? (
          <Button
            label="Disconnect Google Drive"
            icon="log-out"
            variant="soft"
            disabled={isDisabled}
            onPress={() => void handleDisconnect()}
          />
        ) : (
          <Button
            label={state.status === 'revoked' ? 'Reconnect Google Drive' : 'Connect Google Drive'}
            icon="log-in"
            disabled={isDisabled}
            onPress={() => void handleConnect()}
          />
        )}
      </View>

      <View style={styles.controls}>
        <SwitchRow
          label="Automatic cloud backup"
          value={effectiveAutoEnabled}
          disabled={isDisabled || !state.connected}
          onValueChange={(enabled) => void handleToggleAutoBackup(enabled)}
        />
        <AppText style={[typography.meta, { color: colors.text3, lineHeight: 18 }]}>
          Scheduled backups run opportunistically when the OS schedules background tasks; exact timing is controlled by Android/iOS.
        </AppText>
        <Dropdown
          label="Backup frequency"
          accessibilityLabel="Backup frequency"
          options={FREQUENCY_OPTIONS}
          value={config.frequency}
          onChange={(value) => {
            const next = CLOUD_BACKUP_FREQUENCIES.find((item) => item === value);
            if (next) void handleFrequencyChange(next);
          }}
        />
        <SwitchRow
          label="Wi-Fi only"
          value={config.wifiOnly}
          disabled={isDisabled}
          onValueChange={(wifiOnly) => void updateConfig({ wifiOnly })}
        />
        <Dropdown
          label="Retention policy"
          accessibilityLabel="Retention policy"
          options={RETENTION_OPTIONS}
          value={String(config.retentionCount)}
          onChange={(value) => {
            const count = Number(value);
            if (Number.isFinite(count)) void updateConfig({ retentionCount: count });
          }}
        />
      </View>

      {state.connected && state.status !== 'revoked' ? (
        <View style={styles.passphraseSection}>
          <AppText style={typography.meta}>Cloud encryption passphrase</AppText>
          <View style={[styles.passphraseRow, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Controller
              control={control}
              name="cloudPassphrase"
              render={({ field }) => (
                <TextInput
                  accessibilityLabel="Cloud encryption passphrase"
                  accessibilityHint="Minimum 10 characters. Used to encrypt or unlock Google Drive backups in memory."
                  autoCapitalize="none"
                  autoCorrect={false}
                  onBlur={field.onBlur}
                  onChangeText={field.onChange}
                  secureTextEntry={!showPassphrase}
                  style={[styles.passphraseInput, { color: colors.text1 }]}
                  value={field.value}
                />
              )}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showPassphrase ? 'Hide cloud passphrase' : 'Show cloud passphrase'}
              onPress={() => setShowPassphrase((visible) => !visible)}
              style={styles.visibilityButton}>
              <Feather name={showPassphrase ? 'eye-off' : 'eye'} size={18} color={colors.primary} />
            </Pressable>
          </View>
          <View style={styles.cloudButtons}>
            <Button
              label="Back up now"
              icon="upload-cloud"
              disabled={isDisabled}
              onPress={() => void handleBackUpNow()}
            />
            <Button
              label="Restore from Google Drive"
              icon="download-cloud"
              variant="soft"
              disabled={isDisabled}
              onPress={() => void handleLoadRemoteBackups()}
            />
          </View>
        </View>
      ) : null}

      {remoteBackups && remoteBackups.length > 0 ? (
        <View style={styles.restoreList}>
          <Dropdown
            label="Select Google Drive backup"
            accessibilityLabel="Select Google Drive backup"
            options={remoteBackups.map((item) => ({
              value: item.id,
              title: `${item.fileName} (${formatCloudTimestamp(item.createdAtMs)})`,
            }))}
            value={selectedBackupId}
            onChange={setSelectedBackupId}
          />
          <Button
            label="Unlock selected cloud backup"
            icon="unlock"
            disabled={isDisabled || !selectedBackupId}
            onPress={() => void handleRestoreSelected()}
          />
        </View>
      ) : null}

      {statusMessage ? (
        <AppText style={[typography.meta, { color: colors.ok, marginTop: 8 }]}>
          {statusMessage}
        </AppText>
      ) : null}
      {errorMessage ? (
        <AppText accessibilityRole="alert" style={[typography.meta, { color: colors.err, marginTop: 8 }]}>
          {errorMessage}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionRow: { marginTop: 12 },
  controls: { marginTop: 12, gap: 10 },
  passphraseSection: { marginTop: 12, gap: 8 },
  passphraseRow: {
    minHeight: 50,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  passphraseInput: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    fontFamily: 'Montserrat_500Medium',
    fontSize: 16,
  },
  visibilityButton: {
    minWidth: 56,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  cloudButtons: { gap: 10, marginTop: 4 },
  restoreList: { marginTop: 12, gap: 10 },
});
