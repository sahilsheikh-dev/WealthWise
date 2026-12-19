import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppHeader } from '../src/components/AppHeader';
import { SkeletonCard } from '../src/components/Skeleton';
import { SwitchRow } from '../src/components/form/SwitchRow';
import { TextField } from '../src/components/form/TextField';
import { AppText, Button, Card, Screen, SearchField, SectionTitle, WarningBanner } from '../src/components/ui';
import { DEFAULT_TRANSACTION_DETECTION, type PersistedTransactionDetection } from '../src/data/metaStore';
import { metaStore } from '../src/data/store';
import {
  buildSourceAppPickerItems,
  DEFAULT_DETECTION_SOURCE_APPS,
} from '../src/domain/transactionDetection';
import { notificationListenerAdapter, type EligibleSourceAppsResult } from '../src/lib/notificationListener';
import { syncNativeDetectionConfig } from '../src/lib/transactionDetectionRuntime';
import { typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

export default function TransactionDetectionScreen() {
  const { colors } = useTheme();
  const isAndroid = Platform.OS === 'android';

  const [detection, setDetection] = useState<PersistedTransactionDetection>(DEFAULT_TRANSACTION_DETECTION);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const [optionsExpanded, setOptionsExpanded] = useState(true);
  const [customPackage, setCustomPackage] = useState('');
  const [appQuery, setAppQuery] = useState('');
  const [eligibleApps, setEligibleApps] = useState<EligibleSourceAppsResult>({
    installedTrusted: [],
    observedApps: [],
  });
  const [statusError, setStatusError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isAndroid);

  useEffect(() => {
    let active = true;
    const sync = () => {
      void Promise.all([
        metaStore.getMeta(),
        notificationListenerAdapter.isPermissionGranted(),
        notificationListenerAdapter.getEligibleSourceApps(),
      ])
        .then(([meta, granted, eligible]) => {
          if (!active) return;
          setDetection(meta.transactionDetection ?? DEFAULT_TRANSACTION_DETECTION);
          setPermissionGranted(granted);
          setEligibleApps(eligible);
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setStatusError('Could not load transaction detection status.');
          setLoading(false);
        });
    };
    sync();
    const unsubMeta = metaStore.subscribe((next) => {
      if (active) setDetection(next.transactionDetection ?? DEFAULT_TRANSACTION_DETECTION);
    });
    const subApp = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      active = false;
      unsubMeta();
      subApp.remove();
    };
  }, []);

  const saveDetection = async (next: PersistedTransactionDetection) => {
    if (!isAndroid) return;
    setStatusError(null);
    try {
      await metaStore.updateMeta({ transactionDetection: next });
      await syncNativeDetectionConfig();
    } catch {
      setStatusError('Could not save transaction detection settings.');
    }
  };

  const handleToggleEnabled = (value: boolean) => {
    if (!isAndroid) return;
    if (value && !detection.disclosureAcceptedAt) {
      setDisclosureOpen(true);
      return;
    }
    void saveDetection({ ...detection, enabled: value });
  };

  const handleAcceptDisclosure = async () => {
    setDisclosureOpen(false);
    const next: PersistedTransactionDetection = {
      ...detection,
      enabled: true,
      disclosureAcceptedAt: new Date().toISOString(),
      allowedPackages: detection.allowedPackages.length > 0
        ? detection.allowedPackages
        : DEFAULT_DETECTION_SOURCE_APPS.map((item) => item.packageName),
    };
    await saveDetection(next);
    if (!permissionGranted) {
      await notificationListenerAdapter.openNotificationAccessSettings();
    }
  };

  const toggleSourceApp = (packageName: string, checked: boolean) => {
    const current = new Set(detection.allowedPackages);
    if (checked) current.add(packageName);
    else current.delete(packageName);
    void saveDetection({ ...detection, allowedPackages: [...current] });
  };

  const addCustomPackage = () => {
    const trimmed = customPackage.trim();
    if (!trimmed || !/^[a-zA-Z0-9._-]+$/.test(trimmed)) return;
    const current = new Set(detection.allowedPackages);
    current.add(trimmed);
    setCustomPackage('');
    void saveDetection({ ...detection, allowedPackages: [...current] });
  };

  const pickerItems = useMemo(
    () =>
      buildSourceAppPickerItems({
        installedPackages: eligibleApps.installedTrusted,
        observedApps: eligibleApps.observedApps,
        allowedPackages: detection.allowedPackages,
        query: appQuery,
      }),
    [appQuery, detection.allowedPackages, eligibleApps.installedTrusted, eligibleApps.observedApps],
  );

  const statusLabel = !isAndroid
    ? 'Android only (not supported on iOS)'
    : !detection.enabled
      ? 'Disabled'
      : permissionGranted
        ? 'Enabled (Notification access granted)'
        : 'Enabled in app — Notification access required';

  return (
    <Screen>
      <AppHeader title="Transaction detection" showBack />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {statusError ? <WarningBanner><AppText>{statusError}</AppText></WarningBanner> : null}

        {!isAndroid ? (
          <Card>
            <AppText style={[typography.name, { color: colors.text1, marginBottom: 6 }]}>
              Android only
            </AppText>
            <AppText style={[typography.meta, { color: colors.text2 }]}>
              Automatic notification-based transaction detection is only available on Android. iOS does not allow third-party apps to read SMS or other apps’ notifications. You can continue adding transactions manually anytime.
            </AppText>
            <View style={styles.actionRow}>
              <Button
                label="Add transaction manually"
                variant="primary"
                onPress={() => router.push('/transaction-form')}
              />
            </View>
          </Card>
        ) : loading && !statusError ? (
          <SkeletonCard
            testID="detection-loading-skeleton"
            label="Loading transaction detection settings"
            lines={3}
          />
        ) : (
          <View testID="transaction-detection-settings" style={styles.settingsSection}>
            <Pressable
              testID="transaction-detection-options-toggle"
              accessibilityRole="button"
              accessibilityLabel="Auto-detection options"
              accessibilityState={{ expanded: optionsExpanded }}
              onPress={() => setOptionsExpanded((expanded) => !expanded)}
              style={[styles.optionsToggle, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <AppText style={[typography.name, { color: colors.text1 }]}>Auto-detection options</AppText>
              <Feather
                name={optionsExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.text2}
              />
            </Pressable>
            {optionsExpanded ? (
              <>
                <SectionTitle>Status & opt-in</SectionTitle>
                <Card style={styles.optionCard}>
                  <AppText style={[typography.meta, { color: colors.text3, marginBottom: 4 }]}>
                    Status: {statusLabel}
                  </AppText>
                  <SwitchRow
                    label="Detect payment notifications"
                    value={detection.enabled}
                    onValueChange={handleToggleEnabled}
                  />
                  <AppText style={[typography.meta, { color: colors.text3, marginTop: 4 }]}>
                    Parses payment alerts locally on-device into reviewable drafts. Never reads SMS history, never sends data over the network, and never creates transactions automatically. If a transaction is missed, check that the bank/UPI or SMS app posts notifications with visible text (not muted or hidden on lock screen) and is selected below.
                  </AppText>
                  {detection.enabled && !permissionGranted ? (
                    <View style={styles.settingsActions}>
                      <Button
                        label="Open Notification Access"
                        variant="primary"
                        onPress={() => void notificationListenerAdapter.openNotificationAccessSettings()}
                      />
                      <Button
                        label="Open App Info (Android 13+ Restricted Settings)"
                        variant="soft"
                        onPress={() => void notificationListenerAdapter.openAppInfoSettings()}
                      />
                    </View>
                  ) : null}
                  {detection.enabled && permissionGranted ? (
                    <View style={styles.settingsActions}>
                      <Button
                        label="Review Android Notification Access"
                        variant="soft"
                        onPress={() => void notificationListenerAdapter.openNotificationAccessSettings()}
                      />
                    </View>
                  ) : null}
                </Card>

                <SectionTitle>Eligible source apps</SectionTitle>
                <Card style={styles.optionCard}>
                  <AppText style={[typography.meta, { color: colors.text3, marginBottom: 8 }]}>
                    Only notifications from selected apps are inspected. Android restricts broad installed-app visibility without QUERY_ALL_PACKAGES, so WealthWise shows installed apps from the verified payment catalogue plus apps observed by the notification listener.
                  </AppText>
                  <SearchField
                    testID="transaction-detection-source-search"
                    value={appQuery}
                    onChangeText={setAppQuery}
                    placeholder="Search source apps"
                    accessibilityLabel="Search source apps"
                    style={styles.sourceAppSearch}
                  />
                  <View style={styles.pickerList}>
                    {pickerItems.map((app) => (
                      <View key={app.packageName} style={styles.pickerRow}>
                        <SwitchRow
                          label={`${app.label} · ${app.trusted ? 'Trusted' : 'Unverified'}`}
                          value={app.selected}
                          onValueChange={(checked) => toggleSourceApp(app.packageName, checked)}
                        />
                        <AppText style={[typography.meta, { color: colors.text3 }]}>
                          {app.packageName}
                          {app.installed ? ' · Installed' : ''}
                          {app.observed ? ' · Observed' : ''}
                        </AppText>
                      </View>
                    ))}
                    {pickerItems.length === 0 ? (
                      <AppText style={[typography.meta, { color: colors.text3 }]}>
                        No matching source apps. You can add a package ID below.
                      </AppText>
                    ) : null}
                  </View>
                  <View style={styles.customPackageRow}>
                    <TextField
                      label="Add custom package name"
                      accessibilityLabel="Add custom package name"
                      value={customPackage}
                      onChangeText={setCustomPackage}
                      placeholder="com.example.bankapp"
                      autoCapitalize="none"
                    />
                    <Button label="Add app" variant="soft" onPress={addCustomPackage} />
                  </View>
                </Card>
              </>
            ) : (
              <AppText style={[typography.meta, styles.collapsedHint, { color: colors.text3 }]}>
                Detection status and selected source apps are hidden.
              </AppText>
            )}
          </View>
        )}

      </ScrollView>

      <Modal
        visible={disclosureOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDisclosureOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <AppText style={[typography.name, { color: colors.text1, marginBottom: 8 }]}>
              Prominent disclosure: Notification access
            </AppText>
            <AppText style={[typography.meta, { color: colors.text2, marginBottom: 12 }]}>
              Enabling transaction detection allows WealthWise to read incoming notifications from your selected payment and banking apps on this device. Android notification access can expose notification content.
            </AppText>
            <AppText style={[typography.meta, { color: colors.text3, marginBottom: 16 }]}>
              • Processing happens 100% locally in memory on your device.{'\n'}
              • Raw notification text is never saved or sent over the network.{'\n'}
              • WealthWise never reads SMS history and never creates transactions without your confirmation.{'\n'}
              • You can disable access anytime in this screen or Android Settings.
            </AppText>
            <View style={styles.modalButtons}>
              <Button label="I understand & continue" variant="primary" onPress={() => void handleAcceptDisclosure()} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Not now"
                onPress={() => setDisclosureOpen(false)}
                style={styles.cancelButton}
              >
                <AppText style={[typography.chip, { color: colors.text2 }]}>Not now</AppText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: 32,
    gap: 12,
    alignItems: 'stretch',
  },
  settingsSection: {
    width: '100%',
    alignSelf: 'stretch',
  },
  optionsToggle: {
    minHeight: 52,
    marginHorizontal: 20,
    marginTop: 8,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionCard: {
    alignSelf: 'stretch',
  },
  collapsedHint: {
    marginHorizontal: 20,
    marginTop: 8,
  },
  actionRow: {
    marginTop: 12,
  },
  settingsActions: {
    marginTop: 12,
    gap: 8,
  },
  sourceAppSearch: {
    alignSelf: 'stretch',
    marginHorizontal: 0,
    marginTop: 0,
    width: '100%',
  },
  draftHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  draftInfo: {
    flex: 1,
    gap: 2,
  },
  draftActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  pickerList: {
    marginTop: 10,
    gap: 8,
  },
  pickerRow: {
    gap: 2,
  },
  customPackageRow: {
    marginTop: 12,
    gap: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  modalButtons: {
    gap: 10,
  },
  cancelButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
