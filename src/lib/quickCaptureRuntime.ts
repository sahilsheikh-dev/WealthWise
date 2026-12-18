import * as Notifications from 'expo-notifications';
import * as QuickActions from 'expo-quick-actions';
import { Platform } from 'react-native';

import {
  DEFAULT_QUICK_CAPTURE_ACTIONS,
  QUICK_CAPTURE_NOTIFICATION_ACTION_ID,
  QUICK_CAPTURE_NOTIFICATION_CATEGORY,
  QUICK_CAPTURE_NOTIFICATION_DATA_TYPE,
  QUICK_CAPTURE_NOTIFICATION_ID,
} from '../domain/quickCapture';
import { ensureRemindersChannel } from './reminderNotifications';

/**
 * Registers the default home-screen quick-capture app shortcuts when supported on the device.
 */
export async function syncQuickCaptureAppShortcuts(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const supported = await QuickActions.isSupported();
    if (!supported) return false;
    await QuickActions.setItems(
      DEFAULT_QUICK_CAPTURE_ACTIONS.map((item) => ({
        id: item.id,
        title: item.title,
        icon: item.icon,
        params: item.params,
      })),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Registers the notification action category used by the opt-in quick-capture notification.
 */
export async function ensureQuickCaptureNotificationCategory(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.setNotificationCategoryAsync(QUICK_CAPTURE_NOTIFICATION_CATEGORY, [
      {
        identifier: QUICK_CAPTURE_NOTIFICATION_ACTION_ID,
        buttonTitle: 'Add transaction',
        options: { opensAppToForeground: true },
      },
    ]);
  } catch {
    // Notification categories are unavailable on unsupported platforms/runtimes.
  }
}

/**
 * Posts or cancels the opt-in quick-capture notification according to user preference.
 */
export async function syncQuickCaptureNotification(enabled: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.dismissNotificationAsync(QUICK_CAPTURE_NOTIFICATION_ID).catch(() => undefined);
    await Notifications.cancelScheduledNotificationAsync(QUICK_CAPTURE_NOTIFICATION_ID).catch(() => undefined);
    if (!enabled) return;

    await ensureRemindersChannel();
    await ensureQuickCaptureNotificationCategory();
    await Notifications.scheduleNotificationAsync({
      identifier: QUICK_CAPTURE_NOTIFICATION_ID,
      content: {
        title: 'Quick capture',
        body: 'Tap to add a transaction in WealthWise.',
        categoryIdentifier: QUICK_CAPTURE_NOTIFICATION_CATEGORY,
        sticky: Platform.OS === 'android',
        data: {
          type: QUICK_CAPTURE_NOTIFICATION_DATA_TYPE,
          transactionType: 'expense',
        },
        ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
      },
      trigger: null,
    });
  } catch {
    // Best-effort local notification; never block app runtime.
  }
}
