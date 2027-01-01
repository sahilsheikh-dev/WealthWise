import { Feather } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import type { z } from 'zod';

import { AppHeader } from '../src/components/AppHeader';
import { SegmentedControl } from '../src/components/form/SegmentedControl';
import { SwitchRow } from '../src/components/form/SwitchRow';
import { HeaderMenuSelectionDialog, type HeaderMenuSelection } from '../src/components/HeaderMenu';
import { IconButton } from '../src/components/IconButton';
import { AppText, Button, Card, Screen } from '../src/components/ui';
import { useAppMenu } from '../src/components/useAppMenu';
import { DEFAULT_QUICK_CAPTURE_PREFERENCES } from '../src/data/metaStore';
import { metaStore, useAppStore } from '../src/data/store';
import { useAppActions } from '../src/data/useAppData';
import {
  buildQuickCaptureShortcutUrl,
  QUICK_CAPTURE_TYPE_OPTIONS,
} from '../src/domain/quickCapture';
import { makeProfileFormSchema } from '../src/domain/schemas';
import type { Transaction } from '../src/domain/types';
import { confirmAsync } from '../src/lib/confirm';
import { notificationListenerAdapter } from '../src/lib/notificationListener';
import {
  syncQuickCaptureDefaultType,
  syncQuickCaptureNotification,
} from '../src/lib/quickCaptureRuntime';
import { reminderNotificationAdapter } from '../src/lib/reminderNotifications';
import { typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

const profileSchema = makeProfileFormSchema().pick({ name: true });
type ProfileInput = z.input<typeof profileSchema>;
type ProfileOutput = z.output<typeof profileSchema>;

export default function SettingsScreen() {
  const { colors } = useTheme();
  const menuItems = useAppMenu();
  const profileSettings = useAppStore((state) => state.data.settings);
  const actions = useAppActions();
  const [editingProfile, setEditingProfile] = useState(false);
  const [selection, setSelection] = useState<HeaderMenuSelection | null>(null);
  const [quickCaptureNotificationEnabled, setQuickCaptureNotificationEnabled] = useState(
    DEFAULT_QUICK_CAPTURE_PREFERENCES.notificationActionEnabled,
  );
  const [shakeToAddEnabled, setShakeToAddEnabled] = useState(
    Boolean(DEFAULT_QUICK_CAPTURE_PREFERENCES.shakeToAddEnabled),
  );
  const [defaultQuickCaptureType, setDefaultQuickCaptureType] = useState<Transaction['type']>(
    DEFAULT_QUICK_CAPTURE_PREFERENCES.defaultTransactionType ?? 'expense',
  );
  const [shortcutGuideOpen, setShortcutGuideOpen] = useState(false);
  const [shortcutCopyStatus, setShortcutCopyStatus] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void metaStore.getMeta().then((meta) => {
      if (!active) return;
      const prefs = meta.quickCapture ?? DEFAULT_QUICK_CAPTURE_PREFERENCES;
      setQuickCaptureNotificationEnabled(prefs.notificationActionEnabled);
      setShakeToAddEnabled(Boolean(prefs.shakeToAddEnabled));
      setDefaultQuickCaptureType(prefs.defaultTransactionType ?? 'expense');
    }).catch(() => undefined);
    const unsubscribe = metaStore.subscribe((meta) => {
      if (!active) return;
      const prefs = meta.quickCapture ?? DEFAULT_QUICK_CAPTURE_PREFERENCES;
      setQuickCaptureNotificationEnabled(prefs.notificationActionEnabled);
      setShakeToAddEnabled(Boolean(prefs.shakeToAddEnabled));
      setDefaultQuickCaptureType(prefs.defaultTransactionType ?? 'expense');
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const toggleQuickCaptureNotification = async (next: boolean) => {
    if (next) {
      const permission = await reminderNotificationAdapter.requestPermission();
      if (permission !== 'granted') {
        await confirmAsync({
          title: 'Notifications are off',
          message: 'Allow notification permission in system settings to show the quick-add notification.',
          confirmLabel: 'OK',
        });
        return;
      }
    }
    const current = (await metaStore.getMeta()).quickCapture ?? DEFAULT_QUICK_CAPTURE_PREFERENCES;
    const defaultType = current.defaultTransactionType ?? defaultQuickCaptureType;
    await metaStore.updateMeta({
      quickCapture: {
        ...current,
        notificationActionEnabled: next,
      },
    });
    await syncQuickCaptureNotification(next, defaultType);
  };

  const toggleShakeToAdd = async (next: boolean) => {
    const current = (await metaStore.getMeta()).quickCapture ?? DEFAULT_QUICK_CAPTURE_PREFERENCES;
    await metaStore.updateMeta({
      quickCapture: {
        ...current,
        shakeToAddEnabled: next,
      },
    });
  };

  const updateDefaultQuickCaptureType = async (next: Transaction['type']) => {
    setDefaultQuickCaptureType(next);
    syncQuickCaptureDefaultType(next);
    const current = (await metaStore.getMeta()).quickCapture ?? DEFAULT_QUICK_CAPTURE_PREFERENCES;
    await metaStore.updateMeta({
      quickCapture: {
        ...current,
        defaultTransactionType: next,
      },
    });
    if (current.notificationActionEnabled) {
      await syncQuickCaptureNotification(true, next);
    }
  };

  const handleCopyShortcutUrl = async () => {
    const url = buildQuickCaptureShortcutUrl(defaultQuickCaptureType);
    const expoModules = (globalThis as { expo?: { modules?: Record<string, unknown> } }).expo?.modules;
    if (!expoModules || !expoModules.ExpoClipboard) {
      setShortcutCopyStatus(`Shortcut URL: ${url}`);
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard');
      await Clipboard.setStringAsync(url);
      setShortcutCopyStatus(`Copied ${url}`);
    } catch {
      setShortcutCopyStatus(`Shortcut URL: ${url}`);
    }
  };

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileInput, undefined, ProfileOutput>({
    resolver: zodResolver(profileSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      name: profileSettings.name,
    },
  });

  const startProfileEdit = () => {
    reset({
      name: profileSettings.name,
    });
    setEditingProfile(true);
  };

  const saveProfile = (value: ProfileOutput) => {
    actions.updateSettings({ name: value.name, monthlySalary: profileSettings.monthlySalary });
    const error = useAppStore.getState().lastError;
    if (error) {
      void confirmAsync({ title: 'Could not save your profile', message: error, confirmLabel: 'OK' });
      return;
    }
    setEditingProfile(false);
  };

  const generalItems = menuItems.filter((item) => !item.destructive);
  const dangerItems = menuItems.filter((item) => item.destructive);
  const showTransactionDetection = notificationListenerAdapter.isSupported();

  return (
    <Screen>
      <AppHeader title="Settings" showBack />

      <View testID="settings-profile-card">
        <Card style={styles.sectionCard}>
          <View testID="settings-profile-summary" style={styles.profileSummary}>
            <View style={styles.profileFields}>
              <Controller
                control={control}
                name="name"
                render={({ field }) => (
                  <TextInput
                    testID="settings-profile-name"
                    accessibilityLabel="Your name"
                    accessibilityHint={editingProfile ? 'Editable profile name' : 'Profile name'}
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    placeholder="Enter name"
                    placeholderTextColor={colors.text3}
                    maxLength={41}
                    autoCapitalize="words"
                    editable={editingProfile}
                    style={[
                      styles.profileNameInput,
                      {
                        color: colors.text1,
                        backgroundColor: colors.surface,
                        borderColor: errors.name ? colors.err : colors.border,
                      },
                    ]}
                  />
                )}
              />
              {errors.name ? (
                <AppText style={[typography.meta, { color: colors.err }]}>{errors.name.message}</AppText>
              ) : null}
            </View>
            {editingProfile ? (
              <IconButton
                icon="check"
                label="Save profile"
                onPress={() => void handleSubmit(saveProfile)()}
              />
            ) : (
              <IconButton
                icon="edit-2"
                label="Edit profile"
                onPress={startProfileEdit}
              />
            )}
          </View>
        </Card>
      </View>

      <Card style={styles.menuCard}>
        {showTransactionDetection ? (
          <SettingsRow
            label="Automatically detect transactions"
            icon="bell"
            destructive={false}
            divider
            onPress={() => router.push('/transaction-detection' as Href)}
          />
        ) : null}
        {generalItems.map((item, index) => (
          <SettingsRow
            key={item.label}
            label={item.label}
            description={item.description}
            icon={item.icon}
            destructive={false}
            divider={index < generalItems.length - 1}
            onPress={item.onPress}
          />
        ))}
      </Card>

      <Card style={styles.sectionCard}>
        <SwitchRow
          label="Quick-add notification"
          value={quickCaptureNotificationEnabled}
          onValueChange={(next) => { void toggleQuickCaptureNotification(next); }}
        />
        <SwitchRow
          label="Shake to add transaction"
          value={shakeToAddEnabled}
          onValueChange={(next) => { void toggleShakeToAdd(next); }}
        />
        <View style={styles.shortcutTypeBlock}>
          <AppText style={[typography.meta, { color: colors.text2 }]}>Default quick-add type</AppText>
          <SegmentedControl
            options={QUICK_CAPTURE_TYPE_OPTIONS}
            value={defaultQuickCaptureType}
            onChange={(next) => { void updateDefaultQuickCaptureType(next); }}
          />
        </View>
        <SettingsRow
          label="External & lock-screen shortcuts"
          description="Quick Settings tile, Action Button, Back Tap & URL"
          icon="smartphone"
          destructive={false}
          divider={false}
          onPress={() => {
            setShortcutCopyStatus(null);
            setShortcutGuideOpen(true);
          }}
        />
      </Card>

      {dangerItems.length > 0 ? (
        <Card style={styles.menuCard}>
          {dangerItems.map((item, index) => (
            <SettingsRow
              key={item.label}
              label={item.label}
              description={item.description}
              icon={item.icon}
              destructive
              divider={index < dangerItems.length - 1}
              onPress={item.selection ? () => setSelection(item.selection ?? null) : item.onPress}
            />
          ))}
        </Card>
      ) : null}
      <HeaderMenuSelectionDialog selection={selection} onClose={() => setSelection(null)} />
      <Modal
        visible={shortcutGuideOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setShortcutGuideOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <AppText weight="bold" style={typography.h1}>External & lock-screen shortcuts</AppText>
            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalBody}>
              <AppText weight="semibold" style={typography.name}>Android Quick Settings & Lock Screen</AppText>
              <AppText style={[typography.meta, { color: colors.text2 }]}>
                Add the Add Transaction tile to Android Quick Settings. From the lock screen, tapping the tile prompts you to unlock your device and then opens WealthWise behind App Lock.
              </AppText>
              <AppText weight="semibold" style={typography.name}>Hardware Buttons</AppText>
              <AppText style={[typography.meta, { color: colors.text2 }]}>
                Android and iOS do not allow finance apps to intercept volume or power button combinations outside the app. Use Quick Settings, the Quick-add notification, launcher shortcuts, or your device&apos;s built-in system gesture settings.
              </AppText>
              <AppText weight="semibold" style={typography.name}>iOS Action Button, Back Tap & Lock Screen</AppText>
              <AppText style={[typography.meta, { color: colors.text2 }]}>
                In Apple Shortcuts, create a shortcut with Open URLs set to {buildQuickCaptureShortcutUrl(defaultQuickCaptureType)}, then assign it to Action Button, Back Tap (Accessibility → Touch), Lock Screen, or Control Center.
              </AppText>
              {shortcutCopyStatus ? (
                <AppText style={[typography.meta, { color: colors.primary }]}>{shortcutCopyStatus}</AppText>
              ) : null}
            </ScrollView>
            <View style={styles.modalActions}>
              <Button
                label="Copy shortcut URL"
                variant="soft"
                style={styles.modalButton}
                onPress={() => { void handleCopyShortcutUrl(); }}
              />
              <Button
                label="Close"
                variant="primary"
                style={styles.modalButton}
                onPress={() => setShortcutGuideOpen(false)}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function SettingsRow({
  label,
  description,
  icon,
  destructive,
  divider,
  onPress,
}: {
  label: string;
  description?: string;
  icon: keyof typeof Feather.glyphMap;
  destructive: boolean;
  divider: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const tint = destructive ? colors.err : colors.text1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={description ? `${label}, ${description}` : label}
      onPress={onPress}
      style={[
        styles.row,
        divider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
      ]}>
      <Feather name={icon} size={18} color={tint} />
      <View style={styles.rowText}>
        <AppText weight="semibold" style={{ color: tint }}>{label}</AppText>
        {description ? (
          <AppText style={[typography.meta, { color: colors.text3 }]}>{description}</AppText>
        ) : null}
      </View>
      <Feather name="chevron-right" size={18} color={colors.text3} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionCard: { gap: 10 },
  profileSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  profileFields: { flex: 1, minWidth: 0, gap: 8 },
  profileNameInput: { minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Montserrat_500Medium', fontSize: 14 },
  menuCard: { paddingVertical: 4 },
  row: {
    minHeight: 50,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  shortcutTypeBlock: { gap: 6, paddingTop: 4 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 12,
    maxHeight: '80%',
  },
  modalScroll: { flexGrow: 0 },
  modalBody: { gap: 8 },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalButton: { flex: 1 },
});
