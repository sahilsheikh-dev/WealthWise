import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationPriority } from 'expo-notifications';
import * as QuickActions from 'expo-quick-actions';
import { Platform } from 'react-native';

import {
  DEFAULT_QUICK_CAPTURE_ACTIONS,
  QUICK_CAPTURE_NOTIFICATION_ACTION_ID,
  QUICK_CAPTURE_NOTIFICATION_CATEGORY,
  QUICK_CAPTURE_NOTIFICATION_DATA_TYPE,
  QUICK_CAPTURE_NOTIFICATION_ID,
} from '../domain/quickCapture';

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

const LEGACY_QUICK_CAPTURE_CHANNEL_ID = 'quick-capture';
export const QUICK_CAPTURE_CHANNEL_ID = 'quick-capture-silent';

/**
 * Registers a low-importance Android notification channel for the persistent quick-add shortcut
 * so it stays in the notification shade without intrusive heads-up popups.
 */
export async function ensureQuickCaptureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.deleteNotificationChannelAsync?.(LEGACY_QUICK_CAPTURE_CHANNEL_ID).catch(() => undefined);
    await Notifications.setNotificationChannelAsync(QUICK_CAPTURE_CHANNEL_ID, {
      name: 'Quick capture',
      importance: AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      showBadge: false,
    });
  } catch {
    // Channel registration is unavailable on unsupported platforms/runtimes.
  }
}

let quickCaptureSyncQueue: Promise<void> = Promise.resolve();
let quickCaptureSyncedInSession = false;

async function runSyncQuickCaptureNotification(enabled: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (!enabled) {
      quickCaptureSyncedInSession = false;
      await Notifications.dismissNotificationAsync(QUICK_CAPTURE_NOTIFICATION_ID).catch(() => undefined);
      await Notifications.cancelScheduledNotificationAsync(QUICK_CAPTURE_NOTIFICATION_ID).catch(() => undefined);
      return;
    }

    if (quickCaptureSyncedInSession) {
      return;
    }

    const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
    if (presented.some((item) => item.request?.identifier === QUICK_CAPTURE_NOTIFICATION_ID)) {
      quickCaptureSyncedInSession = true;
      return;
    }

    await Notifications.dismissNotificationAsync(QUICK_CAPTURE_NOTIFICATION_ID).catch(() => undefined);
    await Notifications.cancelScheduledNotificationAsync(QUICK_CAPTURE_NOTIFICATION_ID).catch(() => undefined);
    await ensureQuickCaptureChannel();
    await ensureQuickCaptureNotificationCategory();
    await Notifications.scheduleNotificationAsync({
      identifier: QUICK_CAPTURE_NOTIFICATION_ID,
      content: {
        title: 'Quick capture',
        body: 'Tap to add a transaction in WealthWise.',
        categoryIdentifier: QUICK_CAPTURE_NOTIFICATION_CATEGORY,
        sticky: Platform.OS === 'android',
        sound: false,
        priority: AndroidNotificationPriority.LOW,
        data: {
          type: QUICK_CAPTURE_NOTIFICATION_DATA_TYPE,
          transactionType: 'expense',
        },
      },
      trigger: Platform.OS === 'android' ? { channelId: QUICK_CAPTURE_CHANNEL_ID } : null,
    });
    quickCaptureSyncedInSession = true;
  } catch {
    // Best-effort local notification; never block app runtime.
  }
}

/**
 * Posts or cancels the opt-in quick-capture notification according to user preference.
 * Serializes concurrent sync calls so duplicate triggers never race past the presented check.
 */
export function syncQuickCaptureNotification(enabled: boolean): Promise<void> {
  const next = quickCaptureSyncQueue.then(
    () => runSyncQuickCaptureNotification(enabled),
    () => runSyncQuickCaptureNotification(enabled),
  );
  quickCaptureSyncQueue = next.catch(() => undefined);
  return next;
}
