import { useState } from 'react';
import { Modal, StyleSheet, Switch, TextInput, View } from 'react-native';

import {
  buildSheetsExportWorkbook,
  clearLegacyAppsScriptConfig,
  createDefaultGoogleSheetsConfig,
  createInitialGoogleSheetsState,
  hasLegacyAppsScriptConfig,
  parseGoogleSpreadsheetUrlOrId,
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

type PickerMode = 'none' | 'menu' | 'list' | 'url';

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
  const [pickerMode, setPickerMode] = useState<PickerMode>('none');
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [urlInput, setUrlInput] = useState('');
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
  const effectivePickerMode: PickerMode =
    pickerMode !== 'none'
      ? pickerMode
      : isSignedIn && !hasSpreadsheet && !setupDismissed
        ? 'menu'
        : 'none';
  const primaryPanelButtonStyle = { borderWidth: 1, borderColor: colors.primary };
  const secondaryPanelButtonStyle = {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  };
  const sheetChoiceButtonStyle = {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
  };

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
          message: `You signed in as ${result.accountEmail}, which differs from ${previousEmail}. Choose a spreadsheet for this account?`,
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
        setSetupDismissed(false);
        setPickerMode('menu');
        setStatusMessage(
          `Signed in as ${nextEmail}. Choose Select existing sheet, Enter sheet URL, or New Sheet.`,
        );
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
        setSetupDismissed(false);
        setPickerMode('none');
        setStatusMessage(
          `Reconnected ${nextEmail ?? 'Google account'} to "${sheetsMeta.config.spreadsheetTitle ?? 'WealthWise Sheet'}".`,
        );
      } else {
        setSetupDismissed(false);
        setPickerMode('menu');
        setStatusMessage(
          nextEmail
            ? `Signed in as ${nextEmail}. Choose an existing Google Sheet or create a New Sheet.`
            : 'Google account connected. Choose an existing Google Sheet or create a New Sheet.',
        );
      }
    } catch (error) {
      await handleRevokedOrError(error, 'Could not sign in with Google.');
    } finally {
      setWorking(false);
    }
  };

  const handleOpenExistingList = async () => {
    setWorking(true);
    setErrorMessage(null);
    try {
      const files = await client.listSpreadsheets();
      setSheetsList(files);
      setPickerMode('list');
    } catch (error) {
      await handleRevokedOrError(error, 'Could not load spreadsheets.');
    } finally {
      setWorking(false);
    }
  };

  const handlePickDriveExcel = async () => {
    if (!client.pickDriveSpreadsheet) return;
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const converted = await client.pickDriveSpreadsheet();
      if (!converted) {
        setStatusMessage('File selection cancelled. Local data remains unchanged.');
        return;
      }
      await linkSelectedSpreadsheet(
        converted,
        `Converted and linked "${converted.name}" (original .xlsx preserved).`,
      );
    } catch (error) {
      await handleRevokedOrError(
        error,
        'Could not convert the selected .xlsx workbook. Local data remains unchanged.',
      );
    } finally {
      setWorking(false);
    }
  };

  const linkSelectedSpreadsheet = async (
    sheet: GoogleSheetsSummary,
    extraMessage?: string,
  ) => {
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
    setPickerMode('none');
    setUrlInput('');
    setStatusMessage(
      extraMessage
      ?? `Linked "${sheet.name}". Use Sync Now to push local data or Import Sheet to restore from it.`,
    );
  };

  const handleConvertExcelAndLink = async (sheet: GoogleSheetsSummary) => {
    const confirmed = await confirmAsync({
      title: 'Convert Excel (.xlsx) workbook?',
      message: `WealthWise needs a native Google Sheet. Convert a copy of "${sheet.name}" to Google Sheets? Your original .xlsx file will remain untouched.`,
      confirmLabel: 'Convert copy',
      cancelLabel: 'Cancel',
    });
    if (!confirmed) {
      setStatusMessage(
        `Cancelled conversion for "${sheet.name}". Your original .xlsx file and local data remain unchanged.`,
      );
      return;
    }
    if (!client.convertExcelToGoogleSheet) {
      setErrorMessage(
        'Excel (.xlsx) conversion is unavailable in this client. Both your .xlsx file and local data remain unchanged.',
      );
      return;
    }
    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const converted = sheet.parents
        ? await client.convertExcelToGoogleSheet(sheet.id, sheet.name, sheet.parents)
        : await client.convertExcelToGoogleSheet(sheet.id, sheet.name);
      await linkSelectedSpreadsheet(
        converted,
        `Converted a copy of "${sheet.name}" to "${converted.name}" and linked it (original .xlsx preserved).`,
      );
    } catch (error) {
      await handleRevokedOrError(
        error,
        'Could not convert the .xlsx file to Google Sheets. Your original .xlsx file and local data remain unchanged.',
      );
    } finally {
      setWorking(false);
    }
  };

  const handleSelectSpreadsheet = async (sheet: GoogleSheetsSummary) => {
    if (sheet.isExcelWorkbook || /\.xlsx$/i.test(sheet.name)) {
      await handleConvertExcelAndLink(sheet);
      return;
    }
    const accountLabel = sheetsMeta.state.accountEmail ?? 'your Google account';
    const confirmed = await confirmAsync({
      title: 'Link selected Google Sheet?',
      message: `Link "${sheet.name}" under ${accountLabel}?`,
      confirmLabel: 'Link Sheet',
      cancelLabel: 'Cancel',
    });
    if (!confirmed) return;

    setWorking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await linkSelectedSpreadsheet(sheet);
    } finally {
      setWorking(false);
    }
  };

  const handleSubmitUrl = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    const parsed = parseGoogleSpreadsheetUrlOrId(urlInput);
    if (!parsed.ok) {
      setErrorMessage(parsed.error);
      return;
    }

    setWorking(true);
    try {
      const summary: GoogleSheetsSummary = client.getSpreadsheetMetadata
        ? await client.getSpreadsheetMetadata(parsed.spreadsheetId)
        : { id: parsed.spreadsheetId, name: 'Linked Google Sheet' };

      if (summary.isExcelWorkbook || /\.xlsx$/i.test(summary.name)) {
        setWorking(false);
        await handleConvertExcelAndLink(summary);
        return;
      }

      const accountLabel = sheetsMeta.state.accountEmail ?? 'your Google account';
      const confirmed = await confirmAsync({
        title: 'Link Google Sheet by URL?',
        message: `Connect "${summary.name}" (${summary.id.slice(0, 12)}…) to ${accountLabel}?`,
        confirmLabel: 'Link Sheet',
        cancelLabel: 'Cancel',
      });
      if (!confirmed) return;

      await linkSelectedSpreadsheet(summary);
    } catch (error) {
      await handleRevokedOrError(
        error,
        'Could not access that Google Sheet URL. Select it via Select existing sheet or create a New Sheet.',
      );
    } finally {
      setWorking(false);
    }
  };

  const handleCreateSpreadsheet = async () => {
    const confirmed = await confirmAsync({
      title: 'Create New Sheet?',
      message:
        'Create a new Google Sheet named "WealthWise Finance", link it to your account, and sync your current local data?',
      confirmLabel: 'New Sheet',
      cancelLabel: 'Cancel',
    });
    if (!confirmed) return;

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
      setPickerMode('none');
      setUrlInput('');
      setStatusMessage(`Created "${created.name}" and synced your financial workbook.`);
    } catch (error) {
      await handleRevokedOrError(error, 'Could not create Google Sheet.');
    } finally {
      setWorking(false);
    }
  };

  const handleCancelSetup = () => {
    setSetupDismissed(true);
    setPickerMode('none');
    setUrlInput('');
    setErrorMessage(null);
    setStatusMessage('Sheet selection cancelled. Local saves remain active.');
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
      setPickerMode('none');
      setUrlInput('');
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
            ? 'Signed in — choose or create a spreadsheet'
            : 'Not connected';

  return (
    <Card>
      <View style={styles.content}>
        <AppText style={[typography.label, { color: colors.text2 }]}>
          Google Sheets integration
        </AppText>
        <AppText style={[typography.meta, { color: colors.text2, lineHeight: 19 }]}>
          Syncs your financial tabs, Dashboard charts, 12-month projections, and basic profile details via per-file Drive access (drive.file). Security settings and credentials are never exported. Local saves stay mandatory.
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
              WealthWise now connects directly through the Google Sheets API instead of Apps Script URLs. Your local data is safe—sign in with Google below and select your existing WealthWise spreadsheet (or create a New Sheet) to transition cleanly.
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
            accessibilityHint="Sign in with your Google account using per-file Drive access."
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
                style={[styles.halfBtn, primaryPanelButtonStyle]}
                testID="google-sheets-sync-btn"
              />
              <Button
                label="Import Sheet"
                onPress={() => void handleImportFromSheet()}
                disabled={controlsDisabled}
                style={[styles.halfBtn, secondaryPanelButtonStyle]}
                testID="google-sheets-import-btn"
              />
            </View>

            <View style={styles.buttonRow}>
              <Button
                label={effectivePickerMode !== 'none' ? 'Hide Sheets' : 'Change sheet'}
                onPress={() => {
                  setErrorMessage(null);
                  setPickerMode((prev) => (prev === 'none' ? 'menu' : 'none'));
                }}
                disabled={controlsDisabled}
                style={[styles.halfBtn, secondaryPanelButtonStyle]}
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

        {isSignedIn && effectivePickerMode !== 'none' ? (
          <View
            style={[
              styles.pickerSection,
              { backgroundColor: colors.surface2, borderColor: colors.border },
            ]}
            testID="google-sheets-setup-panel"
          >
            <AppText style={[typography.name, { color: colors.text1 }]}>
              {hasSpreadsheet ? 'Change linked Google Sheet' : 'Choose a Google Sheet'}
            </AppText>
            <AppText style={[typography.meta, { color: colors.text3 }]}>
              Select an existing Google Sheet (or .xlsx copy), paste a Google Sheet URL, or create a New Sheet.
            </AppText>

            {effectivePickerMode === 'menu' ? (
              <View style={styles.menuActions}>
                {client.pickDriveSpreadsheet ? (
                  <Button
                    icon="folder"
                    label="Pick .xlsx from Drive / device"
                    onPress={() => void handlePickDriveExcel()}
                    disabled={controlsDisabled}
                    style={sheetChoiceButtonStyle}
                    testID="google-sheets-pick-drive-xlsx-btn"
                  />
                ) : null}
                <View style={styles.buttonRow}>
                  <Button
                    label="Select existing sheet"
                    onPress={() => void handleOpenExistingList()}
                    disabled={controlsDisabled}
                    variant="primary"
                    style={[styles.halfBtn, primaryPanelButtonStyle]}
                    testID="google-sheets-select-existing-btn"
                  />
                  <Button
                    label="Enter sheet URL"
                    onPress={() => {
                      setErrorMessage(null);
                      setPickerMode('url');
                    }}
                    disabled={controlsDisabled}
                    style={[styles.halfBtn, secondaryPanelButtonStyle]}
                    testID="google-sheets-enter-url-btn"
                  />
                </View>
                {client.pickDriveSpreadsheet ? (
                  <Button
                    icon="folder"
                    label="Pick .xlsx from Drive / device"
                    onPress={() => void handlePickDriveExcel()}
                    disabled={controlsDisabled}
                    style={sheetChoiceButtonStyle}
                    testID="google-sheets-pick-drive-xlsx-btn"
                  />
                ) : null}
                <View style={styles.buttonRow}>
                  <Button
                    label="New Sheet"
                    onPress={() => void handleCreateSpreadsheet()}
                    disabled={controlsDisabled}
                    style={[styles.halfBtn, secondaryPanelButtonStyle]}
                    testID="google-sheets-create-btn"
                  />
                  <Button
                    label="Cancel"
                    onPress={handleCancelSetup}
                    disabled={controlsDisabled}
                    style={[styles.halfBtn, secondaryPanelButtonStyle]}
                    testID="google-sheets-setup-cancel-btn"
                  />
                </View>
              </View>
            ) : null}

            {effectivePickerMode === 'list' ? (
              <View style={styles.sheetList}>
                {sheetsList.length > 0 ? (
                  <>
                    <AppText style={[typography.meta, { color: colors.text3 }]}>
                      Select a Google Sheet or .xlsx workbook from Drive:
                    </AppText>
                    {sheetsList.map((sheet) => (
                      <Button
                        key={sheet.id}
                        icon="file-text"
                        label={
                          sheet.isExcelWorkbook && !/\.xlsx$/i.test(sheet.name)
                            ? `${sheet.name} (.xlsx)`
                            : sheet.name
                        }
                        onPress={() => void handleSelectSpreadsheet(sheet)}
                        disabled={controlsDisabled}
                        style={sheetChoiceButtonStyle}
                        testID={`google-sheets-pick-${sheet.id}`}
                      />
                    ))}
                  </>
                ) : (
                  <AppText style={[typography.meta, { color: colors.text3 }]}>
                    No WealthWise-accessible spreadsheets found yet. Tap New Sheet or Enter sheet URL.
                  </AppText>
                )}
                {client.pickDriveSpreadsheet ? (
                  <Button
                    icon="folder"
                    label="Pick .xlsx from Drive / device"
                    onPress={() => void handlePickDriveExcel()}
                    disabled={controlsDisabled}
                    style={sheetChoiceButtonStyle}
                    testID="google-sheets-pick-drive-xlsx-btn"
                  />
                ) : null}
                <View style={styles.buttonRow}>
                  <Button
                    label="Refresh List"
                    onPress={() => void handleOpenExistingList()}
                    disabled={controlsDisabled}
                    style={[styles.halfBtn, secondaryPanelButtonStyle]}
                    testID="google-sheets-refresh-btn"
                  />
                  <Button
                    label="Cancel"
                    onPress={handleCancelSetup}
                    disabled={controlsDisabled}
                    style={[styles.halfBtn, secondaryPanelButtonStyle]}
                    testID="google-sheets-list-cancel-btn"
                  />
                </View>
              </View>
            ) : null}

            {effectivePickerMode === 'url' ? (
              <View style={styles.urlSection}>
                <TextInput
                  accessibilityLabel="Google Sheet URL or ID"
                  accessibilityHint="Paste an HTTPS docs.google.com/spreadsheets or drive.google.com URL, or a spreadsheet ID."
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!controlsDisabled}
                  onChangeText={setUrlInput}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  placeholderTextColor={colors.text3}
                  style={[
                    styles.urlInput,
                    {
                      color: colors.text1,
                      borderColor: colors.border,
                      backgroundColor: colors.surface,
                    },
                  ]}
                  testID="google-sheets-url-input"
                  value={urlInput}
                />
                {client.pickDriveSpreadsheet ? (
                  <Button
                    icon="folder"
                    label="Pick .xlsx from Drive / device"
                    onPress={() => void handlePickDriveExcel()}
                    disabled={controlsDisabled}
                    style={sheetChoiceButtonStyle}
                    testID="google-sheets-pick-drive-xlsx-btn"
                  />
                ) : null}
                <View style={styles.buttonRow}>
                  <Button
                    label="Link Sheet"
                    onPress={() => void handleSubmitUrl()}
                    disabled={controlsDisabled}
                    variant="primary"
                    style={[styles.halfBtn, primaryPanelButtonStyle]}
                    testID="google-sheets-url-submit-btn"
                  />
                  <Button
                    label="Cancel"
                    onPress={handleCancelSetup}
                    disabled={controlsDisabled}
                    style={[styles.halfBtn, secondaryPanelButtonStyle]}
                    testID="google-sheets-url-cancel-btn"
                  />
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {isSignedIn && !hasSpreadsheet ? (
          <View style={styles.buttonRow}>
            {effectivePickerMode === 'none' ? (
              <Button
                label="Choose or create Google Sheet"
                onPress={() => {
                  setSetupDismissed(false);
                  setPickerMode('menu');
                }}
                disabled={controlsDisabled}
                variant="primary"
                style={styles.halfBtn}
                testID="google-sheets-reopen-setup-btn"
              />
            ) : null}
            <Button
              label="Disconnect"
              onPress={() => void handleDisconnect()}
              disabled={controlsDisabled}
              variant="danger-text"
              style={effectivePickerMode === 'none' ? styles.halfBtn : undefined}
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
  pickerSection: { borderWidth: 1, borderRadius: radii.item, padding: 12, gap: 10 },
  menuActions: { gap: 8 },
  sheetList: { gap: 8 },
  urlSection: { gap: 8 },
  urlInput: {
    minHeight: 46,
    borderWidth: StyleSheet.hairlineWidth,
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
  },
});
