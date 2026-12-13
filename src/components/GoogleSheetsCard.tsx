import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Switch, View } from 'react-native';

import {
  buildSheetsExportWorkbook,
  clearLegacyAppsScriptConfig,
  createDefaultGoogleSheetsConfig,
  createInitialGoogleSheetsState,
  hasLegacyAppsScriptConfig,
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
  getMissingGoogleSheetsConfigMessage,
  GoogleSheetsTokenRevokedError,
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
  const [sheetsList, setSheetsList] = useState<GoogleSheetsSummary[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<GoogleSheetsConflict | null>(null);

  const sheetsMeta: PersistedGoogleSheetsMeta = incomingSheetsMeta ?? {
    config: createDefaultGoogleSheetsConfig(),
    state: createInitialGoogleSheetsState(),
  };

  const oauthConfigured = client.isConfigured();
  const missingConfigMessage = oauthConfigured ? null : getMissingGoogleSheetsConfigMessage();
  const hasLegacyAppsScript = hasLegacyAppsScriptConfig(sheetsMeta.config);
  const isSignedIn =
    sheetsMeta.state.connectionStatus !== 'disconnected'
    && sheetsMeta.state.connectionStatus !== 'revoked';
  const hasSpreadsheet = Boolean(sheetsMeta.config.spreadsheetId);
  const controlsDisabled = busy || working;
  const displayedError = errorMessage ?? sheetsMeta.state.lastError ?? null;

  useEffect(() => {
    if (!isSignedIn || hasSpreadsheet || !oauthConfigured) return;
    let active = true;
    void (async () => {
      try {
        const files = await client.listSpreadsheets();
        if (active) setSheetsList(files);
      } catch {
        // Defer error reporting to explicit user actions.
      }
    })();
    return () => {
      active = false;
    };
  }, [client, hasSpreadsheet, isSignedIn, oauthConfigured]);

  const handleConnect = async () => {
    if (!oauthConfigured) {
      setErrorMessage(
        missingConfigMessage
        ?? 'Google Sheets OAuth client ID is not configured in this build.',
      );
      return;
    }
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await client.connect();
      let files: GoogleSheetsSummary[] = [];
      try {
        files = await client.listSpreadsheets();
      } catch {
        // Account connected; spreadsheet list can be refreshed below.
      }
      setSheetsList(files);
      setShowPicker(true);
      await onUpdateSheetsMeta({
        config: clearLegacyAppsScriptConfig(sheetsMeta.config),
        state: {
          ...sheetsMeta.state,
          connectionStatus: 'connected',
          accountEmail: result.accountEmail ?? sheetsMeta.state.accountEmail,
          lastError: undefined,
        },
      });
      setStatusMessage(
        result.accountEmail
          ? `Signed in as ${result.accountEmail}. Create a new WealthWise Sheet or select an existing one.`
          : 'Google account connected. Create a new WealthWise Sheet or select an existing one.',
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not sign in with Google.';
      if (error instanceof GoogleSheetsTokenRevokedError) {
        await onUpdateSheetsMeta({
          ...sheetsMeta,
          state: {
            ...sheetsMeta.state,
            connectionStatus: 'revoked',
            lastError: message,
          },
        });
      }
      setErrorMessage(message);
    } finally {
      setWorking(false);
    }
  };

  const handleRefreshList = async () => {
    setWorking(true);
    setErrorMessage(null);
    try {
      const files = await client.listSpreadsheets();
      setSheetsList(files);
      setShowPicker(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load spreadsheets.';
      if (error instanceof GoogleSheetsTokenRevokedError) {
        await onUpdateSheetsMeta({
          ...sheetsMeta,
          state: { ...sheetsMeta.state, connectionStatus: 'revoked', lastError: message },
        });
      }
      setErrorMessage(message);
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
      const workbook = buildSheetsExportWorkbook(data, nowIso);
      const created = await client.createSpreadsheet('WealthWise Finance', workbook);
      await onUpdateSheetsMeta({
        config: {
          ...clearLegacyAppsScriptConfig(sheetsMeta.config),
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
      setShowPicker(false);
      setStatusMessage(`Created "${created.name}" and synced your financial workbook.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not create Google Sheet.';
      if (error instanceof GoogleSheetsTokenRevokedError) {
        await onUpdateSheetsMeta({
          ...sheetsMeta,
          state: { ...sheetsMeta.state, connectionStatus: 'revoked', lastError: message },
        });
      }
      setErrorMessage(message);
    } finally {
      setWorking(false);
    }
  };

  const handleSelectSpreadsheet = async (sheet: GoogleSheetsSummary) => {
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onUpdateSheetsMeta({
        config: {
          ...clearLegacyAppsScriptConfig(sheetsMeta.config),
          spreadsheetId: sheet.id,
          spreadsheetTitle: sheet.name,
        },
        state: {
          ...sheetsMeta.state,
          connectionStatus: 'connected',
          lastError: undefined,
        },
      });
      setShowPicker(false);
      setStatusMessage(
        `Selected "${sheet.name}". Use Sync Now to push local data or Import Sheet to restore from it.`,
      );
    } finally {
      setWorking(false);
    }
  };

  const handleToggleEnabled = async (enabled: boolean) => {
    setErrorMessage(null);
    setStatusMessage(null);
    await onUpdateSheetsMeta({
      ...sheetsMeta,
      config: { ...sheetsMeta.config, enabled },
    });
  };

  const handleSync = async (forceOverwriteSheet = false) => {
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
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
        setConflict(null);
        setStatusMessage('Synced all financial tabs and Dashboard charts to Google Sheets.');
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
      setErrorMessage('Select or create a Google Sheet first.');
      return;
    }
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const preview = await previewGoogleSheetsImport({
        spreadsheetId,
        currentData: data,
        client,
        nowIso: new Date().toISOString(),
      });
      if (!preview.ok) {
        setErrorMessage(preview.message);
        return;
      }
      setConflict(null);
      const imported = await onImportPreview(preview);
      setStatusMessage(
        imported === true
          ? 'Google Sheet data imported cleanly.'
          : 'Confirm Google Sheet import in the prompt to restore.',
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not read Google Sheet.';
      if (error instanceof GoogleSheetsTokenRevokedError) {
        await onUpdateSheetsMeta({
          ...sheetsMeta,
          state: { ...sheetsMeta.state, connectionStatus: 'revoked', lastError: message },
        });
      }
      setErrorMessage(message);
    } finally {
      setWorking(false);
    }
  };

  const handleDisconnect = async () => {
    const confirmed = await confirmAsync({
      title: 'Disconnect Google Sheets?',
      message:
        'Your WealthWise app data and your existing Google Sheet will stay untouched. Real-time sync will stop.',
      confirmLabel: 'Disconnect',
      cancelLabel: 'Keep connected',
      destructive: true,
    });
    if (!confirmed) return;

    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await client.disconnect();
      setSheetsList([]);
      setShowPicker(false);
      await onUpdateSheetsMeta({
        config: createDefaultGoogleSheetsConfig(),
        state: resetGoogleSheetsOnDisconnect(),
      });
      setStatusMessage('Google Sheets disconnected. Local saves remain active.');
    } finally {
      setWorking(false);
    }
  };

  const statusText = !oauthConfigured
    ? `Not configured — ${missingConfigMessage ?? 'OAuth client ID missing'}`
    : sheetsMeta.state.connectionStatus === 'revoked'
      ? 'Permission revoked — reconnect your Google account'
      : sheetsMeta.state.connectionStatus === 'conflict'
        ? 'Conflict detected — choose Local or Sheet'
        : isSignedIn && hasSpreadsheet
          ? `Connected: ${sheetsMeta.config.spreadsheetTitle ?? 'WealthWise Sheet'}`
          : isSignedIn
            ? 'Signed in — select or create a spreadsheet'
            : 'Not connected';

  return (
    <Card>
      <View style={styles.content}>
        <AppText style={[typography.label, { color: colors.text2 }]}>
          Google Sheets integration
        </AppText>
        <AppText style={[typography.meta, { color: colors.text2 }]}>
          Syncs your financial tabs (Dashboard with charts & 12-month projections, Transactions, Assets, Liabilities, Goals, Insurance, Budget, EmergencyFund) directly via the Google Sheets API. Security settings and raw SMS text are never exported. Local saves always stay mandatory.
        </AppText>

        <View
          style={[
            styles.statusBox,
            { backgroundColor: colors.surface2, borderColor: colors.border },
          ]}
        >
          <AppText style={[typography.name, { color: colors.text1 }]} testID="google-sheets-status">
            {statusText}
          </AppText>
          {sheetsMeta.state.accountEmail ? (
            <AppText style={[typography.meta, { color: colors.text3 }]} testID="google-sheets-account">
              Account: {sheetsMeta.state.accountEmail}
            </AppText>
          ) : null}
          {sheetsMeta.state.lastSyncedAt ? (
            <AppText style={[typography.meta, { color: colors.text3 }]}>
              Last synced: {formatDate(sheetsMeta.state.lastSyncedAt.slice(0, 10))}
            </AppText>
          ) : null}
          {sheetsMeta.state.pendingQueue.length > 0 ? (
            <AppText style={[typography.meta, { color: colors.info }]}>
              Queued changes waiting for sync: {sheetsMeta.state.pendingQueue.length}
            </AppText>
          ) : null}
        </View>

        {hasLegacyAppsScript ? (
          <View
            style={[
              styles.noticeBox,
              { backgroundColor: colors.surface2, borderColor: colors.border },
            ]}
          >
            <AppText style={[typography.name, { color: colors.text1 }]}>
              Apps Script sync upgraded
            </AppText>
            <AppText style={[typography.meta, { color: colors.text2 }]} testID="google-sheets-legacy-notice">
              WealthWise now connects directly through the Google Sheets API instead of Apps Script URLs. Your local data is safe—sign in with Google below and select your existing WealthWise spreadsheet (or create a new one) to transition cleanly.
            </AppText>
          </View>
        ) : null}

        {!isSignedIn ? (
          <Button
            label={
              sheetsMeta.state.connectionStatus === 'revoked'
                ? 'Reconnect Google Account'
                : 'Sign in with Google'
            }
            onPress={() => void handleConnect()}
            disabled={controlsDisabled || !oauthConfigured}
            variant="primary"
            testID="google-sheets-connect-btn"
          />
        ) : null}

        {isSignedIn && (!hasSpreadsheet || showPicker) ? (
          <View style={styles.pickerSection}>
            <View style={styles.buttonRow}>
              <Button
                label="Create WealthWise Sheet"
                onPress={() => void handleCreateSpreadsheet()}
                disabled={controlsDisabled}
                variant="primary"
                style={styles.halfBtn}
                testID="google-sheets-create-btn"
              />
              <Button
                label="Refresh List"
                onPress={() => void handleRefreshList()}
                disabled={controlsDisabled}
                style={styles.halfBtn}
                testID="google-sheets-refresh-btn"
              />
            </View>

            {sheetsList.length > 0 ? (
              <View style={styles.sheetList}>
                <AppText style={[typography.meta, { color: colors.text3 }]}>
                  Select an existing Google Sheet:
                </AppText>
                {sheetsList.map((sheet) => (
                  <Button
                    key={sheet.id}
                    label={sheet.name}
                    onPress={() => void handleSelectSpreadsheet(sheet)}
                    disabled={controlsDisabled}
                    testID={`google-sheets-pick-${sheet.id}`}
                  />
                ))}
              </View>
            ) : (
              <AppText style={[typography.meta, { color: colors.text3 }]}>
                No WealthWise-accessible spreadsheets found yet. Tap Create WealthWise Sheet to start.
              </AppText>
            )}
          </View>
        ) : null}

        {isSignedIn && hasSpreadsheet ? (
          <>
            <View style={styles.switchRow}>
              <View style={styles.switchCopy}>
                <AppText style={[typography.name, { color: colors.text1 }]}>
                  Real-time Sheets sync
                </AppText>
                <AppText style={[typography.meta, { color: colors.text3 }]}>
                  Sync local saves automatically when online; queue safely when offline
                </AppText>
              </View>
              <Switch
                value={sheetsMeta.config.enabled}
                onValueChange={(value) => void handleToggleEnabled(value)}
                disabled={controlsDisabled}
                accessibilityLabel="Real-time Sheets sync"
                testID="google-sheets-realtime-switch"
              />
            </View>

            <View style={styles.buttonRow}>
              <Button
                label="Sync Now"
                onPress={() => void handleSync(false)}
                disabled={controlsDisabled}
                variant="primary"
                style={styles.halfBtn}
                testID="google-sheets-sync-btn"
              />
              <Button
                label="Import Sheet"
                onPress={() => void handleImportFromSheet()}
                disabled={controlsDisabled}
                style={styles.halfBtn}
                testID="google-sheets-import-btn"
              />
            </View>

            <View style={styles.buttonRow}>
              <Button
                label={showPicker ? 'Hide Sheets' : 'Change Sheet'}
                onPress={() => (showPicker ? setShowPicker(false) : void handleRefreshList())}
                disabled={controlsDisabled}
                style={styles.halfBtn}
                testID="google-sheets-change-btn"
              />
              <Button
                label="Disconnect"
                onPress={() => void handleDisconnect()}
                disabled={controlsDisabled}
                variant="danger-text"
                style={styles.halfBtn}
                testID="google-sheets-disconnect-btn"
              />
            </View>
          </>
        ) : null}

        {isSignedIn && !hasSpreadsheet ? (
          <Button
            label="Disconnect"
            onPress={() => void handleDisconnect()}
            disabled={controlsDisabled}
            variant="danger-text"
            testID="google-sheets-disconnect-btn"
          />
        ) : null}

        {statusMessage ? (
          <AppText style={[typography.meta, { color: colors.ok }]} testID="google-sheets-feedback">
            {statusMessage}
          </AppText>
        ) : null}
        {displayedError ? (
          <AppText style={[typography.meta, { color: colors.err }]} testID="google-sheets-error">
            {displayedError}
          </AppText>
        ) : null}
      </View>

      <Modal
        visible={conflict !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConflict(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <AppText style={[typography.h1, { color: colors.text1 }]}>
              Google Sheet modified externally
            </AppText>
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              {conflict?.message}
            </AppText>
            <View style={styles.buttonRow}>
              <Button
                label="Use Local"
                onPress={() => void handleSync(true)}
                variant="primary"
                style={styles.halfBtn}
                testID="google-sheets-conflict-local-btn"
              />
              <Button
                label="Use Sheet"
                onPress={() => void handleImportFromSheet()}
                style={styles.halfBtn}
                testID="google-sheets-conflict-sheet-btn"
              />
            </View>
            <Button
              label="Cancel"
              onPress={() => setConflict(null)}
              testID="google-sheets-conflict-cancel-btn"
            />
          </View>
        </View>
      </Modal>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12 },
  statusBox: { borderWidth: 1, borderRadius: radii.item, padding: 12, gap: 4 },
  noticeBox: { borderWidth: 1, borderRadius: radii.item, padding: 12, gap: 4 },
  pickerSection: { gap: 10 },
  sheetList: { gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchCopy: { flex: 1, gap: 2 },
  buttonRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  halfBtn: { flex: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: radii.card,
    padding: 18,
    gap: 12,
  },
});
