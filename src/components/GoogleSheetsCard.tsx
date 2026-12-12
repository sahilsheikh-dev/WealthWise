import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Modal, StyleSheet, Switch, TextInput, View } from 'react-native';

import {
  buildGoogleAppsScriptTemplate,
  createDefaultGoogleSheetsConfig,
  createInitialGoogleSheetsState,
  resetGoogleSheetsOnDisconnect,
  validateAppsScriptWebAppUrl,
  type GoogleSheetsConflict,
} from '../domain/googleSheets';
import type { ParseBackupResult } from '../domain/backup';
import type { AppData } from '../domain/types';
import type { PersistedGoogleSheetsMeta } from '../data/metaStore';
import { confirmAsync } from '../lib/confirm';
import { formatDate } from '../lib/format';
import { createGoogleSheetsClient, type GoogleSheetsClient } from '../lib/googleSheetsClient';
import { previewGoogleSheetsImport, runGoogleSheetsSync } from '../lib/googleSheetsSyncRuntime';
import { radii, typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { AppText, Button, Card } from './ui';

type GoogleSheetsCardProps = {
  data: AppData;
  sheetsMeta: PersistedGoogleSheetsMeta;
  busy?: boolean;
  onUpdateSheetsMeta: (next: PersistedGoogleSheetsMeta) => Promise<void>;
  onImportPreview: (
    preview: Extract<ParseBackupResult, { ok: true }>,
  ) => boolean | void | Promise<boolean | void>;
  client?: GoogleSheetsClient;
};

export function GoogleSheetsCard({
  data,
  sheetsMeta: incomingSheetsMeta,
  busy = false,
  onUpdateSheetsMeta,
  onImportPreview,
  client: injectedClient,
}: GoogleSheetsCardProps) {
  const { colors } = useTheme();
  const [client] = useState<GoogleSheetsClient>(() => injectedClient ?? createGoogleSheetsClient());
  const [working, setWorking] = useState(false);
  const [webAppUrlInput, setWebAppUrlInput] = useState(
    () => incomingSheetsMeta?.config.webAppUrl ?? '',
  );
  const [syncSecretInput, setSyncSecretInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<GoogleSheetsConflict | null>(null);

  const sheetsMeta: PersistedGoogleSheetsMeta = incomingSheetsMeta ?? {
    config: createDefaultGoogleSheetsConfig(),
    state: createInitialGoogleSheetsState(),
  };
  const isConnected =
    sheetsMeta.state.connectionStatus !== 'disconnected'
    && sheetsMeta.state.connectionStatus !== 'revoked'
    && Boolean(sheetsMeta.config.webAppUrl);
  const controlsDisabled = busy || working;
  const displayedError = errorMessage ?? sheetsMeta.state.lastError ?? null;

  const handleCopyScript = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    const expo = Reflect.get(globalThis, 'expo');
    const modules =
      typeof expo === 'object' && expo !== null ? Reflect.get(expo, 'modules') : undefined;
    if (
      typeof modules === 'object'
      && modules !== null
      && !Reflect.get(modules, 'ExpoClipboard')
    ) {
      setErrorMessage(
        'Clipboard native module is not in this build (rebuild once with npx expo run:ios or run:android). Use Share .gs File instead.',
      );
      return;
    }
    try {
      const script = buildGoogleAppsScriptTemplate(syncSecretInput);
      // Load lazily so older native binaries without ExpoClipboard do not crash the backup route on load.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
      if (typeof Clipboard.setStringAsync !== 'function') {
        throw new Error('Clipboard native module is not in this build.');
      }
      await Clipboard.setStringAsync(script);
      setStatusMessage(
        'Complete Apps Script copied. In Google Sheets -> Extensions -> Apps Script, clear Code.gs, paste, save, and deploy.',
      );
    } catch (error) {
      const detail =
        error instanceof Error && error.message.includes('ExpoClipboard')
          ? 'Clipboard native module is not in this build (rebuild with npx expo run:ios or run:android).'
          : error instanceof Error
            ? error.message
            : 'Could not copy the script.';
      setErrorMessage(`${detail} Use Share .gs File instead.`);
    }
  };

  const handleShareScriptFile = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    let file: File | null = null;
    try {
      if (!(await Sharing.isAvailableAsync())) {
        setErrorMessage('File sharing is not available on this device. Use Copy Script instead.');
        return;
      }
      const script = buildGoogleAppsScriptTemplate(syncSecretInput);
      file = new File(Paths.cache, 'wealthwise-apps-script.gs');
      file.create({ overwrite: true });
      file.write(script);
      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/plain',
        dialogTitle: 'Save wealthwise-apps-script.gs',
      });
      setStatusMessage(
        'Shared wealthwise-apps-script.gs. Paste its contents into Code.gs in Extensions -> Apps Script.',
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not share wealthwise-apps-script.gs.',
      );
    } finally {
      if (file?.exists) {
        try {
          file.delete();
        } catch {
          // Ignore temp cache cleanup error.
        }
      }
    }
  };

  const handleConnect = async () => {
    const validated = validateAppsScriptWebAppUrl(webAppUrlInput);
    if (!validated.ok) {
      setErrorMessage(validated.message);
      return;
    }
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await client.connect(validated.url, syncSecretInput);
      const nextMeta: PersistedGoogleSheetsMeta = {
        config: {
          ...sheetsMeta.config,
          webAppUrl: validated.url,
          spreadsheetTitle: result.spreadsheetTitle ?? 'WealthWise Google Sheet',
        },
        state: {
          ...sheetsMeta.state,
          connectionStatus: 'connected',
          lastError: undefined,
        },
      };
      await onUpdateSheetsMeta(nextMeta);
      setStatusMessage(
        result.spreadsheetTitle
          ? `Connected to ${result.spreadsheetTitle}.`
          : 'Connected to your Google Sheet.',
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not connect to the Google Apps Script URL.',
      );
    } finally {
      setWorking(false);
    }
  };

  const handleDisconnect = async () => {
    const confirmed = await confirmAsync({
      title: 'Disconnect Google Sheet?',
      message:
        'WealthWise will stop syncing and clear the saved Web App URL on this device. Your Google Sheet will be left untouched.',
      confirmLabel: 'Disconnect',
    });
    if (!confirmed) return;

    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await client.disconnect();
      setWebAppUrlInput('');
      setSyncSecretInput('');
      await onUpdateSheetsMeta({
        config: {
          enabled: false,
        },
        state: resetGoogleSheetsOnDisconnect(),
      });
      setStatusMessage('Google Sheet disconnected. Your spreadsheet was left untouched.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not disconnect Google Sheet.');
    } finally {
      setWorking(false);
    }
  };

  const handleToggleRealTimeSync = async (enabled: boolean) => {
    setErrorMessage(null);
    await onUpdateSheetsMeta({
      ...sheetsMeta,
      config: {
        ...sheetsMeta.config,
        enabled,
      },
    });
  };

  const handleSyncNow = async (forceOverwriteSheet = false) => {
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setConflict(null);
    try {
      const outcome = await runGoogleSheetsSync({
        data,
        meta: sheetsMeta,
        client,
        nowIso: new Date().toISOString(),
        forceOverwriteSheet,
      });
      await onUpdateSheetsMeta(outcome.meta);
      if (outcome.status === 'synced') {
        setStatusMessage('Synced to Google Sheets.');
      } else if (outcome.status === 'queued') {
        setStatusMessage(outcome.reason);
      } else if (outcome.status === 'conflict') {
        setConflict(outcome.conflict);
      } else {
        setErrorMessage(outcome.error);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Google Sheets sync failed.');
    } finally {
      setWorking(false);
    }
  };

  const handleImportFromSheet = async () => {
    const webAppUrl = sheetsMeta.config.webAppUrl;
    if (!webAppUrl) {
      setErrorMessage('Connect a Google Apps Script Web App URL first.');
      return;
    }
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setConflict(null);
    try {
      const preview = await previewGoogleSheetsImport({
        webAppUrl,
        currentData: data,
        client,
        nowIso: new Date().toISOString(),
      });
      if (!preview.ok) {
        setErrorMessage(preview.message);
        return;
      }
      const imported = await onImportPreview(preview);
      if (imported === true) {
        setStatusMessage('Google Sheet data imported. You can undo this import below.');
      } else if (imported === false) {
        setStatusMessage('Google Sheet import cancelled. Local data was left unchanged.');
      } else {
        setStatusMessage('Google Sheet validated.');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not import from Google Sheets.');
    } finally {
      setWorking(false);
    }
  };

  const statusLabel = (() => {
    if (sheetsMeta.state.connectionStatus === 'revoked') {
      return 'Access rejected — reconnect with matching Web App URL and secret.';
    }
    if (sheetsMeta.state.connectionStatus === 'conflict') {
      return 'Conflict detected — choose Use Local or Use Sheet.';
    }
    if (!isConnected) {
      return 'Not connected — paste a deployed Google Apps Script Web App URL from your Sheet.';
    }
    return `Connected to ${sheetsMeta.config.spreadsheetTitle ?? 'Google Sheet'}`;
  })();

  const pendingCount = sheetsMeta.state.pendingQueue.length;

  return (
    <>
      <Card>
        <View style={styles.section}>
          <AppText style={[typography.meta, { color: colors.text2, lineHeight: 19 }]}>
            Syncs your financial tabs (Dashboard with charts & 12-month projections, Transactions, Assets, Liabilities, Goals, Insurance, Budget, EmergencyFund) via your own Google Apps Script Web App URL. Security settings and raw SMS text are never exported. Local saves always stay mandatory.
          </AppText>

          <AppText testID="google-sheets-status" style={[typography.meta, { color: colors.text1 }]}>
            Status: {statusLabel}
          </AppText>

          {sheetsMeta.state.lastSyncedAt ? (
            <AppText style={[typography.meta, { color: colors.text3 }]}>
              Last synced: {formatDate(sheetsMeta.state.lastSyncedAt.slice(0, 10))}
            </AppText>
          ) : null}

          {pendingCount > 0 ? (
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              Queued offline changes: {pendingCount}
            </AppText>
          ) : null}

          {!isConnected ? (
            <View style={styles.setupBox}>
              <AppText style={[typography.meta, { color: colors.text2, lineHeight: 18 }]}>
                1. Open your Google Sheet → Extensions → Apps Script (Code.gs).{'\n'}
                2. Clear any default code in Code.gs (Select All → Delete).{'\n'}
                3. Tap Copy Script below (or Share .gs File for wealthwise-apps-script.gs), paste the full script into Code.gs, and Save.{'\n'}
                4. Click Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone) and authorize permissions.{'\n'}
                5. Copy the /exec Web App URL, paste it below (plus optional secret if set), and tap Connect Sheet.
              </AppText>
              <View style={styles.buttonRow}>
                <Button
                  testID="google-sheets-copy-script-btn"
                  label="Copy Script"
                  icon="copy"
                  variant="soft"
                  disabled={controlsDisabled}
                  style={styles.flexButton}
                  onPress={() => void handleCopyScript()}
                />
                <Button
                  testID="google-sheets-share-file-btn"
                  label="Share .gs File"
                  icon="share-2"
                  variant="soft"
                  disabled={controlsDisabled}
                  style={styles.flexButton}
                  onPress={() => void handleShareScriptFile()}
                />
              </View>
              <TextInput
                testID="google-sheets-url-input"
                accessibilityLabel="Google Apps Script Web App URL"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="https://script.google.com/macros/s/.../exec"
                placeholderTextColor={colors.text3}
                value={webAppUrlInput}
                onChangeText={setWebAppUrlInput}
                editable={!controlsDisabled}
                style={[
                  styles.input,
                  {
                    color: colors.text1,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              />
              <TextInput
                testID="google-sheets-secret-input"
                accessibilityLabel="Optional sync secret"
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                placeholder="Optional sync secret (recommended)"
                placeholderTextColor={colors.text3}
                value={syncSecretInput}
                onChangeText={setSyncSecretInput}
                editable={!controlsDisabled}
                style={[
                  styles.input,
                  {
                    color: colors.text1,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              />
              <Button
                testID="google-sheets-connect-btn"
                label={working ? 'Connecting...' : 'Connect Sheet'}
                icon="link"
                variant="primary"
                disabled={controlsDisabled}
                onPress={() => void handleConnect()}
              />
            </View>
          ) : (
            <>
              <View style={styles.toggleRow}>
                <View style={styles.toggleLabelWrap}>
                  <AppText style={[typography.name, { color: colors.text1 }]}>Real-time Sheets sync</AppText>
                  <AppText style={[typography.meta, { color: colors.text3 }]}>
                    Automatically queue local edits and sync when online
                  </AppText>
                </View>
                <Switch
                  testID="google-sheets-realtime-switch"
                  accessibilityLabel="Real-time Sheets sync"
                  value={sheetsMeta.config.enabled}
                  disabled={controlsDisabled}
                  onValueChange={(value) => void handleToggleRealTimeSync(value)}
                />
              </View>

              <View style={styles.buttonRow}>
                <Button
                  testID="google-sheets-sync-now-btn"
                  label={working ? 'Syncing...' : 'Sync now'}
                  icon="refresh-cw"
                  variant="primary"
                  disabled={controlsDisabled}
                  style={styles.flexButton}
                  onPress={() => void handleSyncNow(false)}
                />
                <Button
                  testID="google-sheets-import-btn"
                  label="Import Sheet"
                  icon="download"
                  variant="soft"
                  disabled={controlsDisabled}
                  style={styles.flexButton}
                  onPress={() => void handleImportFromSheet()}
                />
              </View>

              <Button
                testID="google-sheets-disconnect-btn"
                label="Disconnect Sheet"
                icon="log-out"
                variant="soft"
                disabled={controlsDisabled}
                onPress={() => void handleDisconnect()}
              />
            </>
          )}

          {statusMessage ? (
            <AppText style={[typography.meta, { color: colors.text2 }]}>{statusMessage}</AppText>
          ) : null}
          {displayedError ? (
            <AppText accessibilityRole="alert" style={[typography.meta, { color: colors.err }]}>
              {displayedError}
            </AppText>
          ) : null}
        </View>
      </Card>

      <Modal visible={Boolean(conflict)} transparent animationType="fade" onRequestClose={() => setConflict(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <AppText style={[typography.name, { color: colors.text1 }]}>
              Google Sheet conflict detected
            </AppText>
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              {conflict?.message}
            </AppText>
            <View style={styles.buttonRow}>
              <Button
                testID="google-sheets-conflict-use-local"
                label="Use Local"
                variant="primary"
                disabled={controlsDisabled}
                style={styles.flexButton}
                onPress={() => void handleSyncNow(true)}
              />
              <Button
                testID="google-sheets-conflict-use-sheet"
                label="Use Sheet"
                variant="soft"
                disabled={controlsDisabled}
                style={styles.flexButton}
                onPress={() => void handleImportFromSheet()}
              />
            </View>
            <Button
              label="Cancel"
              variant="soft"
              disabled={controlsDisabled}
              onPress={() => setConflict(null)}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  setupBox: {
    gap: 8,
  },
  input: {
    minHeight: 44,
    borderWidth: 0.5,
    borderRadius: radii.item,
    paddingHorizontal: 12,
    fontFamily: 'Montserrat_500Medium',
    fontSize: 13,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleLabelWrap: {
    flex: 1,
    gap: 2,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flexButton: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderWidth: 0.5,
    borderRadius: radii.card,
    padding: 18,
    gap: 12,
  },
});
