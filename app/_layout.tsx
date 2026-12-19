import { Montserrat_400Regular } from '@expo-google-fonts/montserrat/400Regular';
import { Montserrat_500Medium } from '@expo-google-fonts/montserrat/500Medium';
import { Montserrat_600SemiBold } from '@expo-google-fonts/montserrat/600SemiBold';
import { Montserrat_700Bold } from '@expo-google-fonts/montserrat/700Bold';
import { useFonts } from 'expo-font';
import { Stack, router, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RecoveryScreen } from '../src/components/RecoveryScreen';
import { LockGate } from '../src/components/LockGate';
import { ActionToastHost } from '../src/components/ActionToastHost';
import OnboardingScreen from './onboarding';
import { SecurityProvider } from '../src/components/SecurityProvider';
import { AppBootSkeleton } from '../src/components/Skeleton';
import { StorageErrorBanner } from '../src/components/StorageErrorBanner';
import {
  NotificationResponseHandler,
  ReminderRuntime,
  TransactionDetectionRuntime,
} from '../src/components/ReminderRuntime';
import { QuickCaptureRuntime } from '../src/components/QuickCaptureRuntime';
import { SharePaymentRuntime } from '../src/components/SharePaymentRuntime';
import { GoogleSheetsAutoSync } from '../src/components/GoogleSheetsAutoSync';
import { FirstLaunchReminderPrompt } from '../src/components/FirstLaunchReminderPrompt';
import { useAppStore } from '../src/data/store';
import { useUIStore } from '../src/data/uiStore';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { useTheme } from '../src/theme/useTheme';

export { ScreenErrorBoundary as ErrorBoundary } from '../src/components/ScreenErrorBoundary';

void SplashScreen.preventAutoHideAsync();

function AppContent() {
  const { colors, statusBar } = useTheme();
  const status = useAppStore((state) => state.status);
  const recoveryReason = useAppStore((state) => state.recoveryReason);
  const onboarded = useAppStore((state) => state.data.settings.onboarded);
  const firstLoginSetupPending = useUIStore((state) => state.firstLoginSetupPending);

  useEffect(() => {
    if (status === 'ready' && onboarded && firstLoginSetupPending) {
      useUIStore.getState().setFirstLoginSetupPending(false);
      router.replace('/first-login-setup' as Href);
    }
  }, [status, onboarded, firstLoginSetupPending]);

  if (status === 'loading') return <AppBootSkeleton />;
  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <StatusBar style={statusBar} />
      {status === 'recovery' ? (
        <RecoveryScreen reason={recoveryReason ?? 'corrupt'} />
      ) : (
        <>
          <ReminderRuntime />
          <TransactionDetectionRuntime />
          <GoogleSheetsAutoSync />
          <StorageErrorBanner />
          <LockGate>
            {onboarded ? (
              <>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.bg },
                }}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="assets" />
                <Stack.Screen name="about" />
                <Stack.Screen name="liabilities" />
                <Stack.Screen name="insurance" />
                <Stack.Screen name="emergency-fund" />
                <Stack.Screen name="transaction-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="transaction-detection" />
                <Stack.Screen name="spending-heatmap" />
                <Stack.Screen name="link-missing" />
                <Stack.Screen name="theme" />
                <Stack.Screen name="investment-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="investment-entry-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="liability-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="liability-payment-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="goal-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="policy-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="investment-entries" />
                <Stack.Screen name="liability-payments" />
                <Stack.Screen name="backup" />
                <Stack.Screen name="reminders" />
                <Stack.Screen name="payment-confirm" />
                <Stack.Screen name="security" />
                <Stack.Screen name="settings" />
                <Stack.Screen name="first-login-setup" />
                <Stack.Screen name="erase-data" />
                <Stack.Screen name="clear-dues" options={{ presentation: 'modal' }} />
                <Stack.Screen name="budget-section-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="budget-item-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="budget-income-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="ef-bucket-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="ef-allocation-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="holding-valuation-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="liability-closure-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="liability-closure-note-form" options={{ presentation: 'modal' }} />
                <Stack.Screen name="recurring-plan-stop-form" options={{ presentation: 'modal' }} />
              </Stack>
              <NotificationResponseHandler />
              <QuickCaptureRuntime />
              <SharePaymentRuntime />
              <ActionToastHost />
              <FirstLaunchReminderPrompt />
              </>
            ) : <OnboardingScreen />}
          </LockGate>
        </>
      )}
    </View>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Montserrat_400Regular,
    Montserrat_500Medium,
    Montserrat_600SemiBold,
    Montserrat_700Bold,
  });
  const hydrated = useAppStore((state) => state.hydrated);

  useEffect(() => {
    if ((loaded || error) && hydrated) {
      void SplashScreen.hideAsync();
    }
  }, [loaded, error, hydrated]);

  if (error) throw error;
  if (!loaded || !hydrated) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SecurityProvider>
          <AppContent />
        </SecurityProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
