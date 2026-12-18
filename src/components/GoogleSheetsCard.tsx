import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';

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
import { IconButton } from './IconButton';
import { AppText, Button, Card, SearchField } from './ui';

const DEFAULT_NEW_SHEET_NAME = 'WealthWise Finance';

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
  const [sheetModalVisible, setSheetModalVisible] = useState(false);
  const [creatingNewSheet, setCreatingNewSheet] = useState(false);
  const [sheetSearchQuery, setSheetSearchQuery] = useState('');
  const [selectedSheetId, setSelectedSheetId] = useState<string | null>(null);
  const [newSheetName, setNewSheetName] = useState(DEFAULT_NEW_SHEET_NAME);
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

  const trimmedQuery = sheetSearchQuery.trim().toLowerCase();
  const filteredSheets = sheetsList.filter((sheet) =>
    trimmedQuery ? sheet.name.toLowerCase().includes(trimmedQuery) : true,
  );

  const handleRevokedOrError = async (error: unknown, fallbackMessage: string) => {
    const message = error instanceof Error ? error.message : fallbackMessage;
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
  };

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
      const previousEmail = sheetsMeta.state.accountEmail;
      const nextEmail = result.accountEmail ?? previousEmail;
      const accountChanged = Boolean(
        previousEmail
        && result.accountEmail
        && previousEmail.toLowerCase() !== result.accountEmail.toLowerCase(),
      );

      if (accountChanged && sheetsMeta.config.spreadsheetId) {
        const confirmedSwitch = await confirmAsync({
          title: 'Switch Google account?',
          message: `You signed in as ${result.accountEmail}, which differs from ${previousEmail}. Choose a Google Sheet for this account?`,
          confirmLabel: 'Switch account',
          cancelLabel: 'Cancel',
        });
        if (!confirmedSwitch) {
          await client.disconnect();
          setStatusMessage('Kept previous account settings. Local saves remain active.');
          return;
        }
        await onUpdateSheetsMeta({
          config: {
            ...clearLegacyAppsScriptConfig(sheetsMeta.config),
            spreadsheetId: undefined,
            spreadsheetTitle: undefined,
          },
          state: {
            ...sheetsMeta.state,
            connectionStatus: 'connected',
            accountEmail: nextEmail,
            lastSyncedAt: undefined,
            lastSyncedHash: undefined,
            lastError: undefined,
          },
        });
        setStatusMessage(`Signed in as ${nextEmail}. Tap Choose Sheet to link a Google Sheet.`);
        return;
      }

      await onUpdateSheetsMeta({
        config: clearLegacyAppsScriptConfig(sheetsMeta.config),
        state: {
          ...sheetsMeta.state,
          connectionStatus: 'connected',
          accountEmail: nextEmail,
          lastError: undefined,
        },
      });

      if (sheetsMeta.config.spreadsheetId) {
        setStatusMessage(
          `Reconnected ${nextEmail ?? 'Google account'} to "${sheetsMeta.config.spreadsheetTitle ?? 'WealthWise Sheet'}".`,
        );
      } else {
        setStatusMessage(
          nextEmail
            ? `Signed in as ${nextEmail}. Tap Choose Sheet to link a Google Sheet.`
            : 'Google account connected. Tap Choose Sheet to link a Google Sheet.',
        );
      }
    } catch (error) {
      await handleRevokedOrError(error, 'Could not sign in with Google.');
    } finally {
      setWorking(false);
    }
  };

  const handleOpenSheetPopup = async () => {
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const files = await client.listSpreadsheets();
      setSheetsList(files);
      setSheetSearchQuery('');
      setCreatingNewSheet(false);
      setSelectedSheetId(sheetsMeta.config.spreadsheetId ?? null);
      setNewSheetName(DEFAULT_NEW_SHEET_NAME);
      setSheetModalVisible(true);
    } catch (error) {
      await handleRevokedOrError(error, 'Could not load Google Sheets from Drive.');
    } finally {
      setWorking(false);
    }
  };

  const linkSelectedSpreadsheet = async (sheet: GoogleSheetsSummary) => {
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
    setSheetModalVisible(false);
    setCreatingNewSheet(false);
    setStatusMessage(
      `Linked "${sheet.name}". Use Sync Now to push local data or Import Sheet to restore from it.`,
    );
  };

  const handleSelectSpreadsheet = async (sheet: GoogleSheetsSummary) => {
    setSelectedSheetId(sheet.id);
    const accountLabel = sheetsMeta.state.accountEmail ?? 'your Google account';
    const confirmed = await confirmAsync({
      title: 'Link Google Sheet?',
      message: `Link "${sheet.name}" under ${accountLabel}?`,
      confirmLabel: 'Link',
      cancelLabel: 'Cancel',
    });
    if (!confirmed) {
      setSelectedSheetId(sheetsMeta.config.spreadsheetId ?? null);
      return;
    }

    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await linkSelectedSpreadsheet(sheet);
    } finally {
      setWorking(false);
    }
  };

  const handleOpenCreateNewSheet = () => {
    setErrorMessage(null);
    setNewSheetName(DEFAULT_NEW_SHEET_NAME);
    setCreatingNewSheet(true);
  };

  const handleCreateSpreadsheet = async () => {
    const trimmedName = newSheetName.trim();
    if (!trimmedName) {
      setErrorMessage('Enter a name for the new Google Sheet.');
      return;
    }

    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const nowIso = new Date().toISOString();
      const workbook = buildSheetsExportWorkbook(data, nowIso);
      const created = await client.createSpreadsheet(trimmedName, workbook);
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
      setSheetModalVisible(false);
      setCreatingNewSheet(false);
      setStatusMessage(`Created "${created.name}" and synced your financial workbook.`);
    } catch (error) {
      await handleRevokedOrError(error, 'Could not create Google Sheet.');
    } finally {
      setWorking(false);
    }
  };

  const handleCloseModal = () => {
    setSheetModalVisible(false);
    setCreatingNewSheet(false);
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
      setErrorMessage('Choose or create a Google Sheet first.');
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
          : 'Confirm Google Sheet restore in the prompt to apply.',
      );
    } catch (error) {
      await handleRevokedOrError(error, 'Could not read Google Sheet.');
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
      setSheetModalVisible(false);
      setCreatingNewSheet(false);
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
            ? 'Signed in — choose a Google Sheet'
            : 'Not connected';

  return (
    <Card>
      <View style={styles.content}>
        <AppText style={[typography.meta, { color: colors.text2, lineHeight: 19 }]}>
          Syncs your financial tabs, Dashboard charts, 12-month projections, and basic profile details via Google Sheets and Drive access (drive.file and drive.readonly). Security settings and credentials are never exported. Local saves stay mandatory.
        </AppText>

        {isSignedIn || !oauthConfigured || sheetsMeta.state.connectionStatus === 'revoked' ? (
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
            {sheetsMeta.config.spreadsheetTitle && hasSpreadsheet ? (
              <AppText style={[typography.meta, { color: colors.text3 }]} testID="google-sheets-sheet-title">
                Spreadsheet: {sheetsMeta.config.spreadsheetTitle}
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
        ) : null}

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
              WealthWise now connects directly through the Google Sheets API instead of Apps Script URLs. Your local data is safe—sign in with Google below and choose your Google Sheet to transition cleanly.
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
            accessibilityHint="Sign in with your Google account to access Google Sheets."
            onPress={() => void handleConnect()}
            disabled={controlsDisabled || !oauthConfigured}
            variant="primary"
            testID="google-sheets-connect-btn"
          />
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
                label="Change Sheet"
                onPress={() => void handleOpenSheetPopup()}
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
          <View style={styles.buttonRow}>
            <Button
              label="Select Sheet"
              onPress={() => void handleOpenSheetPopup()}
              disabled={controlsDisabled}
              variant="primary"
              style={styles.halfBtn}
              testID="google-sheets-choose-btn"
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
        visible={sheetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={handleCloseModal}
        testID="google-sheets-picker-modal"
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss sheet popup"
            onPress={handleCloseModal}
            style={StyleSheet.absoluteFill}
            testID="google-sheets-modal-backdrop"
          />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            testID="google-sheets-setup-panel"
          >
            <View style={styles.modalHeader} testID="google-sheets-modal-header">
              <IconButton
                icon="x"
                label="Close"
                onPress={handleCloseModal}
                disabled={controlsDisabled}
                testID="google-sheets-modal-close-btn"
              />
              <AppText style={[typography.h1, styles.modalTitle, { color: colors.text1 }]} testID="google-sheets-modal-title">
                {creatingNewSheet ? 'New Google Sheet' : hasSpreadsheet ? 'Change sheet' : 'Select sheet'}
              </AppText>
              {!creatingNewSheet ? (
                <IconButton
                  icon="plus"
                  label="Create new Google Sheet"
                  variant="primary"
                  onPress={handleOpenCreateNewSheet}
                  disabled={controlsDisabled}
                  testID="google-sheets-new-sheet-icon-btn"
                />
              ) : (
                <View style={styles.headerSpacer} />
              )}
            </View>

            {creatingNewSheet ? (
              <View style={styles.createSection}>
                <AppText style={[typography.meta, { color: colors.text2 }]}>
                  Enter a name for your new Google Sheet:
                </AppText>
                <TextInput
                  accessibilityLabel="New Google Sheet name"
                  editable={!controlsDisabled}
                  onChangeText={setNewSheetName}
                  placeholder={DEFAULT_NEW_SHEET_NAME}
                  placeholderTextColor={colors.text3}
                  style={[
                    styles.nameInput,
                    {
                      color: colors.text1,
                      borderColor: colors.border,
                      backgroundColor: colors.surface2,
                    },
                  ]}
                  testID="google-sheets-new-name-input"
                  value={newSheetName}
                />
                <View style={styles.buttonRow}>
                  <Button
                    label="Cancel"
                    onPress={() => setCreatingNewSheet(false)}
                    disabled={controlsDisabled}
                    style={styles.halfBtn}
                    testID="google-sheets-create-cancel-btn"
                  />
                  <Button
                    label="Create"
                    onPress={() => void handleCreateSpreadsheet()}
                    disabled={controlsDisabled}
                    variant="primary"
                    style={styles.halfBtn}
                    testID="google-sheets-create-submit-btn"
                  />
                </View>
              </View>
            ) : (
              <>
                <SearchField
                  value={sheetSearchQuery}
                  onChangeText={setSheetSearchQuery}
                  placeholder="Search Google Sheets"
                  accessibilityLabel="Search Google Sheets"
                  style={styles.popupSearch}
                  testID="google-sheets-search-input"
                />
                <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetList}>
                  {filteredSheets.length > 0 ? (
                    filteredSheets.map((sheet) => {
                      const isSelected = selectedSheetId === sheet.id;
                      return (
                        <Pressable
                          key={sheet.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: isSelected }}
                          accessibilityLabel={sheet.name}
                          disabled={controlsDisabled}
                          onPress={() => void handleSelectSpreadsheet(sheet)}
                          style={({ pressed }) => [
                            styles.radioRow,
                            {
                              backgroundColor: isSelected ? colors.primaryDim : colors.surface2,
                              borderColor: isSelected ? colors.primary : colors.border,
                              opacity: pressed ? 0.8 : 1,
                            },
                          ]}
                          testID={`google-sheets-pick-${sheet.id}`}
                        >
                          <View
                            style={[
                              styles.radioOuter,
                              { borderColor: isSelected ? colors.primary : colors.text3 },
                            ]}
                          >
                            {isSelected ? (
                              <View
                                style={[styles.radioInner, { backgroundColor: colors.primary }]}
                              />
                            ) : null}
                          </View>
                          <View style={styles.radioCopy}>
                            <AppText style={[typography.name, { color: colors.text1 }]}>
                              {sheet.name}
                            </AppText>
                            {sheet.modifiedTime ? (
                              <AppText style={[typography.meta, { color: colors.text3 }]}>
                                Updated {formatDate(sheet.modifiedTime.slice(0, 10))}
                              </AppText>
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })
                  ) : (
                    <AppText style={[typography.meta, { color: colors.text3 }]}>
                      {sheetsList.length === 0
                        ? 'No Google Sheets found in your Drive. Tap + to create one.'
                        : 'No matching Google Sheets found.'}
                    </AppText>
                  )}
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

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
  createSection: { gap: 10 },
  nameInput: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: radii.item,
    paddingHorizontal: 12,
    fontFamily: 'Montserrat_500Medium',
    fontSize: 14,
  },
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
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 44,
    height: 44,
  },
  popupSearch: {
    marginHorizontal: 0,
    marginTop: 0,
    width: '100%',
  },
  sheetScroll: {
    maxHeight: 280,
  },
  sheetList: {
    gap: 8,
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: radii.item,
    padding: 12,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  radioCopy: {
    flex: 1,
    gap: 2,
  },
});
