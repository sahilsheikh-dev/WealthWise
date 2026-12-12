import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, View } from 'react-native';

import {
  buildSheetsExportWorkbook,
  createDefaultGoogleSheetsConfig,
  createInitialGoogleSheetsState,
  resetGoogleSheetsOnDisconnect,
  type GoogleSheetsConflict,
} from '../domain/googleSheets';
import type { ParseBackupResult } from '../domain/backup';
import type { AppData } from '../domain/types';
import type { PersistedGoogleSheetsMeta } from '../data/metaStore';
import { confirmAsync } from '../lib/confirm';
import { formatDate } from '../lib/format';
import {
  createGoogleSheetsClient,
  type GoogleSheetsClient,
  type GoogleSheetsSummary,
} from '../lib/googleSheetsClient';
import { previewGoogleSheetsImport, runGoogleSheetsSync } from '../lib/googleSheetsSyncRuntime';
import { radii, typography } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';
import { AppText, Button, Card } from './ui';

type GoogleSheetsCardProps = {
  data: AppData;
  sheetsMeta: PersistedGoogleSheetsMeta;
  busy?: boolean;
  onUpdateSheetsMeta: (next: PersistedGoogleSheetsMeta) => Promise<void>;
  onImportPreview: (preview: Extract<ParseBackupResult, { ok: true }>) => void;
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
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [spreadsheets, setSpreadsheets] = useState<GoogleSheetsSummary[]>([]);
  const [conflict, setConflict] = useState<GoogleSheetsConflict | null>(null);

  const sheetsMeta: PersistedGoogleSheetsMeta = incomingSheetsMeta ?? {
    config: createDefaultGoogleSheetsConfig(),
    state: createInitialGoogleSheetsState(),
  };
  const isConnected =
    sheetsMeta.state.connectionStatus !== 'disconnected'
    && sheetsMeta.state.connectionStatus !== 'revoked';
  const configured = client.isConfigured();
  const controlsDisabled = busy || working;
  const displayedError = errorMessage ?? sheetsMeta.state.lastError ?? null;

  const handleConnect = async () => {
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await client.connect();
      const nextMeta: PersistedGoogleSheetsMeta = {
        ...sheetsMeta,
        state: {
          ...sheetsMeta.state,
          connectionStatus: 'connected',
          accountEmail: result.accountEmail,
          lastError: undefined,
        },
      };
      await onUpdateSheetsMeta(nextMeta);
      const list = await client.listSpreadsheets();
      setSpreadsheets(list);
      setStatusMessage(
        result.accountEmail
          ? `Connected to ${result.accountEmail}. Select or create a spreadsheet.`
          : 'Google account connected. Select or create a spreadsheet.',
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not connect Google account.');
    } finally {
      setWorking(false);
    }
  };

  const handleDisconnect = async () => {
    const ok = await confirmAsync({
      title: 'Disconnect Google Sheets?',
      message:
        'Your existing Google Spreadsheet will stay untouched in Google Drive, and local WealthWise data will remain on your device.',
      confirmLabel: 'Disconnect',
      destructive: true,
    });
    if (!ok) return;

    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await client.disconnect();
      await onUpdateSheetsMeta({
        config: { enabled: false },
        state: resetGoogleSheetsOnDisconnect(),
      });
      setSpreadsheets([]);
      setConflict(null);
      setStatusMessage('Disconnected. Your spreadsheet was left untouched.');
    } finally {
      setWorking(false);
    }
  };

  const handleRefreshSpreadsheets = async () => {
    setWorking(true);
    setErrorMessage(null);
    try {
      const list = await client.listSpreadsheets();
      setSpreadsheets(list);
      if (list.length === 0) {
        setStatusMessage('No WealthWise spreadsheets found yet. Create one below.');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load spreadsheets.');
    } finally {
      setWorking(false);
    }
  };

  const handleCreateSpreadsheet = async () => {
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const nowIso = new Date().toISOString();
      const title = `WealthWise Financial Tracker (${nowIso.slice(0, 10)})`;
      const workbook = buildSheetsExportWorkbook(data, nowIso);
      const created = await client.createSpreadsheet(title, workbook);
      await onUpdateSheetsMeta({
        config: {
          ...sheetsMeta.config,
          spreadsheetId: created.id,
          spreadsheetTitle: created.name,
        },
        state: {
          ...sheetsMeta.state,
          connectionStatus: 'connected',
          lastSyncedAt: nowIso,
          lastSyncedHash: workbook.dataHash,
          pendingQueue: [],
          lastError: undefined,
        },
      });
      setSpreadsheets((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setStatusMessage(`Created "${created.name}" with financial tabs and Dashboard charts.`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not create spreadsheet.');
    } finally {
      setWorking(false);
    }
  };

  const handleSelectSpreadsheet = async (sheet: GoogleSheetsSummary) => {
    await onUpdateSheetsMeta({
      ...sheetsMeta,
      config: {
        ...sheetsMeta.config,
        spreadsheetId: sheet.id,
        spreadsheetTitle: sheet.name,
      },
    });
    setStatusMessage(`Selected "${sheet.name}".`);
  };

  const handleToggleEnabled = async (nextEnabled: boolean) => {
    if (nextEnabled && !sheetsMeta.config.spreadsheetId) {
      setErrorMessage('Select or create a Google Spreadsheet before enabling real-time sync.');
      return;
    }
    setErrorMessage(null);
    await onUpdateSheetsMeta({
      ...sheetsMeta,
      config: {
        ...sheetsMeta.config,
        enabled: nextEnabled,
      },
    });
    setStatusMessage(
      nextEnabled
        ? 'Real-time Google Sheets sync enabled. Local saves remain mandatory.'
        : 'Real-time Google Sheets sync paused. Local saves remain active.',
    );
  };

  const handleSyncNow = async (forceOverwriteSheet = false) => {
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const nowIso = new Date().toISOString();
      const outcome = await runGoogleSheetsSync({
        data,
        meta: sheetsMeta,
        client,
        nowIso,
        forceOverwriteSheet,
      });
      await onUpdateSheetsMeta(outcome.meta);
      if (outcome.status === 'synced') {
        setConflict(null);
        setStatusMessage('Synced local financial data and Dashboard to Google Sheets.');
      } else if (outcome.status === 'queued') {
        setStatusMessage(outcome.reason);
      } else if (outcome.status === 'conflict') {
        setConflict(outcome.conflict);
      } else {
        setErrorMessage(outcome.error);
      }
    } finally {
      setWorking(false);
    }
  };

  const handleImportFromSheet = async () => {
    const spreadsheetId = sheetsMeta.config.spreadsheetId;
    if (!spreadsheetId) {
      setErrorMessage('Select a Google Spreadsheet first.');
      return;
    }
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const previewResult = await previewGoogleSheetsImport({
        spreadsheetId,
        currentData: data,
        client,
        nowIso: new Date().toISOString(),
      });
      if (!previewResult.ok) {
        setErrorMessage(previewResult.message);
        return;
      }
      setConflict(null);
      onImportPreview(previewResult);
      setStatusMessage('Google Sheet validated. Review the preview below to apply.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not read Google Sheet.');
    } finally {
      setWorking(false);
    }
  };

  const statusText = (() => {
    if (sheetsMeta.state.connectionStatus === 'revoked') {
      return 'Access revoked or permission denied — reconnect Google account';
    }
    if (sheetsMeta.state.connectionStatus === 'conflict') {
      return 'Conflict detected — choose Local or Sheet version';
    }
    if (sheetsMeta.state.connectionStatus === 'error') {
      return 'Sync pending retry (local data safe)';
    }
    if (!isConnected) {
      return 'Not connected';
    }
    return sheetsMeta.state.accountEmail
      ? `Connected as ${sheetsMeta.state.accountEmail}`
      : 'Connected';
  })();

  return (
    <>
      <Card>
        <View style={styles.section}>
          <AppText style={[typography.name, { color: colors.text1 }]}>
            Google Sheets sync & import
          </AppText>
          <AppText testID="google-sheets-status" style={[typography.meta, { color: colors.text2 }]}>
            {statusText}
          </AppText>
          {sheetsMeta.config.spreadsheetTitle ? (
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              Spreadsheet: {sheetsMeta.config.spreadsheetTitle}
            </AppText>
          ) : null}
          {sheetsMeta.state.lastSyncedAt ? (
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              Last synced: {formatDate(sheetsMeta.state.lastSyncedAt.slice(0, 10))}
            </AppText>
          ) : null}
          {sheetsMeta.state.pendingQueue.length > 0 ? (
            <AppText style={[typography.meta, { color: colors.info }]}>
              Queued offline changes: {sheetsMeta.state.pendingQueue.length}
            </AppText>
          ) : null}

          {!configured ? (
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              Google Sheets OAuth client ID is not configured in this build. Local persistence and encrypted file backups remain fully available.
            </AppText>
          ) : null}

          {!isConnected ? (
            <Button
              testID="google-sheets-connect-btn"
              label={working ? 'Connecting...' : 'Connect Google Account'}
              icon="table"
              disabled={controlsDisabled || !configured}
              onPress={() => void handleConnect()}
            />
          ) : (
            <>
              <View style={styles.toggleRow}>
                <View style={styles.toggleText}>
                  <AppText style={[typography.name, { color: colors.text1 }]}>
                    Real-time Sheets sync
                  </AppText>
                  <AppText style={[typography.meta, { color: colors.text2 }]}>
                    Optional; always saves locally first and queues changes offline
                  </AppText>
                </View>
                <Switch
                  testID="google-sheets-realtime-toggle"
                  accessibilityLabel="Real-time Google Sheets sync"
                  value={sheetsMeta.config.enabled}
                  disabled={controlsDisabled}
                  onValueChange={(val) => void handleToggleEnabled(val)}
                />
              </View>

              <View style={styles.buttonRow}>
                <Button
                  testID="google-sheets-create-btn"
                  label="New Sheet"
                  icon="plus"
                  disabled={controlsDisabled}
                  style={styles.flexButton}
                  onPress={() => void handleCreateSpreadsheet()}
                />
                <Button
                  testID="google-sheets-list-btn"
                  label="Select Sheet"
                  icon="list"
                  variant="soft"
                  disabled={controlsDisabled}
                  style={styles.flexButton}
                  onPress={() => void handleRefreshSpreadsheets()}
                />
              </View>

              {spreadsheets.length > 0 ? (
                <View style={styles.sheetList}>
                  {spreadsheets.map((sheet) => {
                    const selected = sheet.id === sheetsMeta.config.spreadsheetId;
                    return (
                      <Pressable
                        key={sheet.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Select ${sheet.name}`}
                        onPress={() => void handleSelectSpreadsheet(sheet)}
                        style={[
                          styles.sheetOption,
                          {
                            borderColor: selected ? colors.primary : colors.border,
                            backgroundColor: selected ? colors.primaryDim : colors.surface,
                          },
                        ]}>
                        <AppText style={[typography.meta, { color: colors.text1 }]}>
                          {sheet.name}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.buttonRow}>
                <Button
                  testID="google-sheets-sync-now-btn"
                  label={working ? 'Syncing...' : 'Sync now'}
                  icon="refresh-cw"
                  disabled={controlsDisabled || !sheetsMeta.config.spreadsheetId}
                  style={styles.flexButton}
                  onPress={() => void handleSyncNow(false)}
                />
                <Button
                  testID="google-sheets-import-btn"
                  label="Import Sheet"
                  icon="download"
                  variant="soft"
                  disabled={controlsDisabled || !sheetsMeta.config.spreadsheetId}
                  style={styles.flexButton}
                  onPress={() => void handleImportFromSheet()}
                />
              </View>

              <Button
                testID="google-sheets-disconnect-btn"
                label="Disconnect Google Account"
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flexButton: {
    flex: 1,
  },
  sheetList: {
    gap: 6,
  },
  sheetOption: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radii.item,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: radii.card,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
});
