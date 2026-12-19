import { zodResolver } from '@hookform/resolvers/zod';
import { Feather } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Controller, useForm } from 'react-hook-form';
import { useState } from 'react';
import { BackHandler, Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { z } from 'zod';

import { BrandMark } from '../src/components/BrandMark';
import { FormScreen } from '../src/components/form/FormScreen';
import { FieldTitle } from '../src/components/form/FieldTitle';
import { TextField } from '../src/components/form/TextField';
import { AppText, Button } from '../src/components/ui';
import { useUIStore } from '../src/data/uiStore';
import { useAppActions } from '../src/data/useAppData';
import { parseBackup } from '../src/domain/backup';
import { decryptBackup, isEncryptedBackup } from '../src/domain/backupCrypto';
import { makeOnboardingFormSchema } from '../src/domain/schemas';
import { todayISO } from '../src/lib/clock';
import { confirmAsync } from '../src/lib/confirm';
import { radii, typography } from '../src/theme/tokens';
import { useTheme } from '../src/theme/useTheme';

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

const schema = makeOnboardingFormSchema();
type OnboardingInput = z.input<typeof schema>;
type OnboardingOutput = z.output<typeof schema>;

function sha256(value: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);
}

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const actions = useAppActions();
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [encryptedRaw, setEncryptedRaw] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [restoring, setRestoring] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<OnboardingInput, undefined, OnboardingOutput>({
    resolver: zodResolver(schema),
    defaultValues: { name: '' },
    mode: 'onTouched',
    reValidateMode: 'onChange',
  });

  const finish = (profile: OnboardingOutput) => {
    useUIStore.getState().setFirstLoginSetupPending(true);
    actions.completeOnboarding({ name: profile.name });
  };

  const skipAll = () => {
    useUIStore.getState().setFirstLoginSetupPending(false);
    actions.completeOnboarding({ name: '' });
  };

  const importParsedBackup = async (rawJson: string) => {
    const parsed = await parseBackup(rawJson, {
      digest: sha256,
      today: todayISO(),
      newId: () => Crypto.randomUUID(),
    });
    if (!parsed.ok) {
      setRestoreError(parsed.message);
      return;
    }
    const confirmed = await confirmAsync({
      title: 'Import backup?',
      message: `Restore ${parsed.summary.transactions} transactions, ${parsed.summary.goals} goals, and ${parsed.summary.liabilities} liabilities?`,
      confirmLabel: 'Import backup',
      cancelLabel: 'Cancel',
    });
    if (!confirmed) return;
    useUIStore.getState().setFirstLoginSetupPending(false);
    const result = await actions.replaceAllData({
      ...parsed.data,
      settings: { ...parsed.data.settings, onboarded: true },
    });
    if (!result.ok) {
      setRestoreError(result.message);
      return;
    }
    setEncryptedRaw(null);
    setPassphrase('');
  };

  const handlePickBackup = async () => {
    if (restoring) return;
    setRestoreError(null);
    setRestoring(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const file = new File(picked.assets[0].uri);
      const text = await file.text();
      if (isEncryptedBackup(text)) {
        setEncryptedRaw(text);
        setPassphrase('');
        return;
      }
      await importParsedBackup(text);
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : 'Could not restore backup.');
    } finally {
      setRestoring(false);
    }
  };

  const handleUnlockEncrypted = async () => {
    if (!encryptedRaw || restoring) return;
    if (!passphrase) {
      setRestoreError('Enter the backup passphrase.');
      return;
    }
    setRestoreError(null);
    setRestoring(true);
    try {
      const decrypted = await decryptBackup(encryptedRaw, passphrase);
      await importParsedBackup(decrypted);
    } catch (error) {
      setRestoreError(error instanceof Error ? error.message : 'Could not unlock backup.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <FormScreen
      title="Welcome to Wealth Wise"
      onClose={() => BackHandler.exitApp()}
      onHardwareBack={() => {
        BackHandler.exitApp();
        return true;
      }}
      leftAction={null}
      bodyContentStyle={styles.scrollContent}
      footer={(
        <View style={styles.footer}>
          <Button
            label="Continue"
            icon="arrow-right"
            variant="primary"
            disabled={isSubmitting || restoring}
            onPress={() => handleSubmit(finish)()}
          />
          <Button
            label="Restore from backup"
            icon="upload"
            variant="soft"
            disabled={isSubmitting || restoring}
            onPress={() => void handlePickBackup()}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip for now"
            onPress={skipAll}
            style={styles.skip}
          >
            <View style={styles.skipContent}>
              <Feather name="skip-forward" size={14} color={colors.primary} />
              <AppText style={[typography.meta, { color: colors.primary }]}>Skip for now</AppText>
            </View>
          </Pressable>
        </View>
      )}>
      <View style={styles.content}>
        <BrandMark />
        <AppText style={[typography.meta, { color: colors.text2 }]}>Everything stays on this phone</AppText>
        <View style={styles.form}>
          <Controller
            control={control}
            name="name"
            render={({ field }) => (
              <FieldTitle title="Name">
                <TextField
                  label="Name"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  placeholder="What should we call you?"
                  accessibilityLabel="Your name"
                  maxLength={41}
                  autoCapitalize="words"
                  error={errors.name?.message}
                />
              </FieldTitle>
            )}
          />
          {encryptedRaw ? (
            <View style={styles.passphraseBox}>
              <FieldTitle title="Backup passphrase">
                <TextInput
                  accessibilityLabel="Backup passphrase"
                  value={passphrase}
                  onChangeText={setPassphrase}
                  secureTextEntry
                  placeholder="Enter backup passphrase"
                  placeholderTextColor={colors.text3}
                  style={[
                    styles.passphraseInput,
                    {
                      color: colors.text1,
                      backgroundColor: colors.surface2,
                      borderColor: colors.border,
                    },
                  ]}
                />
              </FieldTitle>
              <Button
                label="Unlock backup"
                icon="unlock"
                variant="soft"
                disabled={restoring}
                onPress={() => void handleUnlockEncrypted()}
              />
            </View>
          ) : null}
          {restoreError ? (
            <AppText accessibilityRole="alert" style={[typography.meta, { color: colors.err }]}>
              {restoreError}
            </AppText>
          ) : null}
        </View>
        {submitCount > 0 && Object.keys(errors).length > 0 ? (
          <AppText accessibilityRole="alert" style={{ color: colors.err }}>Please check the highlighted fields.</AppText>
        ) : null}
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  content: { flex: 1, justifyContent: 'center', gap: 16, paddingVertical: 30 },
  form: { gap: 18, marginVertical: 10 },
  passphraseBox: { gap: 10 },
  passphraseInput: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
  },
  footer: { gap: 8 },
  skip: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  skipContent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
