import { Feather } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';
import type { z } from 'zod';

import { AppHeader } from '../src/components/AppHeader';
import { TextField } from '../src/components/form/TextField';
import { IconButton } from '../src/components/IconButton';
import { AppText, Card, Screen } from '../src/components/ui';
import { useAppMenu } from '../src/components/useAppMenu';
import { useAppStore } from '../src/data/store';
import { useAppActions } from '../src/data/useAppData';
import { makeProfileFormSchema } from '../src/domain/schemas';
import { confirmAsync } from '../src/lib/confirm';
import { notificationListenerAdapter } from '../src/lib/notificationListener';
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
          {editingProfile ? (
            <View testID="settings-profile-summary" style={styles.profileSummary}>
              <View style={styles.profileFields}>
                <Controller
                  control={control}
                  name="name"
                  render={({ field }) => (
                    <TextField
                      label="Enter name"
                      value={field.value}
                      onChangeText={field.onChange}
                      onBlur={field.onBlur}
                      placeholder="Enter name"
                      accessibilityLabel="Your name"
                      maxLength={41}
                      autoCapitalize="words"
                      error={errors.name?.message}
                    />
                  )}
                />
              </View>
              <IconButton
                icon="check"
                label="Save profile"
                onPress={() => void handleSubmit(saveProfile)()}
              />
            </View>
          ) : (
            <View testID="settings-profile-summary" style={styles.profileSummary}>
              <View style={styles.profileFields}>
                <AppText testID="settings-profile-name" weight="semibold" style={{ color: colors.text1 }}>
                  {profileSettings.name.trim() || 'Enter name'}
                </AppText>
              </View>
              <IconButton
                icon="edit-2"
                label="Edit profile"
                onPress={startProfileEdit}
              />
            </View>
          )}
        </Card>
      </View>

      <Card style={styles.menuCard}>
        {showTransactionDetection ? (
          <SettingsRow
            label="Automatically detect transactions"
            icon="bell"
            destructive={false}
            divider={generalItems.length > 0}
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
              onPress={item.onPress}
            />
          ))}
        </Card>
      ) : null}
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
  menuCard: { paddingVertical: 4 },
  row: {
    minHeight: 50,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
});
