import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as QuickActions from 'expo-quick-actions';
import { Platform } from 'react-native';

import {
  QUICK_CAPTURE_NOTIFICATION_ACTION_ID,
  QUICK_CAPTURE_NOTIFICATION_CATEGORY,
  QUICK_CAPTURE_NOTIFICATION_DATA_TYPE,
  QUICK_CAPTURE_NOTIFICATION_ID,
} from '../../domain/quickCapture';
import {
  ensureQuickCaptureNotificationCategory,
  syncQuickCaptureAppShortcuts,
  syncQuickCaptureNotification,
} from '../quickCaptureRuntime';

const withQuickCaptureTile = require('../../../plugins/withQuickCaptureTile');

jest.mock('../reminderNotifications', () => ({
  ensureRemindersChannel: jest.fn(async () => undefined),
}));

jest.mock('expo-notifications', () => ({
  setNotificationCategoryAsync: jest.fn(async () => undefined),
  dismissNotificationAsync: jest.fn(async () => undefined),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  getPresentedNotificationsAsync: jest.fn(async () => []),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  deleteNotificationChannelAsync: jest.fn(async () => undefined),
  AndroidImportance: { MIN: 1, LOW: 2, DEFAULT: 3, HIGH: 4 },
  AndroidNotificationPriority: { MIN: 'min', LOW: 'low', DEFAULT: 'default', HIGH: 'high', MAX: 'max' },
}));

describe('quickCaptureRuntime (P34-B)', () => {
  const originalOs = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  });

  afterAll(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
  });

  it('registers the three default app shortcuts when supported', async () => {
    const ok = await syncQuickCaptureAppShortcuts();
    expect(ok).toBe(true);
    expect(QuickActions.isSupported).toHaveBeenCalledTimes(1);
    expect(QuickActions.setItems).toHaveBeenCalledWith([
      { id: 'quick-add-expense', title: 'Add Expense', icon: 'compose', params: { type: 'expense' } },
      { id: 'quick-add-income', title: 'Add Income', icon: 'add', params: { type: 'income' } },
      { id: 'quick-add-invest', title: 'Add Investment', icon: 'bookmark', params: { type: 'invest' } },
    ]);
  });

  it('registers the quick-capture notification category and action', async () => {
    await ensureQuickCaptureNotificationCategory();
    expect(Notifications.setNotificationCategoryAsync).toHaveBeenCalledWith(
      QUICK_CAPTURE_NOTIFICATION_CATEGORY,
      [
        {
          identifier: QUICK_CAPTURE_NOTIFICATION_ACTION_ID,
          buttonTitle: 'Add transaction',
          options: { opensAppToForeground: true },
        },
      ],
    );
  });

  it('schedules the quick-capture notification on a fresh silent low-importance channel and avoids re-posting on repeated triggers', async () => {
    await syncQuickCaptureNotification(false);
    jest.clearAllMocks();

    await syncQuickCaptureNotification(true);
    expect(Notifications.deleteNotificationChannelAsync).toHaveBeenCalledWith('quick-capture');
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      'quick-capture-silent',
      expect.objectContaining({
        name: 'Quick capture',
        importance: AndroidImportance.LOW,
        sound: null,
        enableVibrate: false,
        showBadge: false,
      }),
    );
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: QUICK_CAPTURE_NOTIFICATION_ID,
        content: expect.objectContaining({
          title: 'Quick capture',
          categoryIdentifier: QUICK_CAPTURE_NOTIFICATION_CATEGORY,
          sticky: true,
          sound: false,
          priority: 'low',
          data: {
            type: QUICK_CAPTURE_NOTIFICATION_DATA_TYPE,
            transactionType: 'expense',
          },
        }),
        trigger: { channelId: 'quick-capture-silent' },
      }),
    );

    jest.clearAllMocks();
    // Even if getPresentedNotificationsAsync lags and returns [] on back-to-back triggers,
    // repeated syncQuickCaptureNotification(true) in the same session does not re-post.
    (Notifications.getPresentedNotificationsAsync as jest.Mock).mockResolvedValueOnce([]);
    await syncQuickCaptureNotification(true);
    expect(Notifications.dismissNotificationAsync).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

    await syncQuickCaptureNotification(false);
    jest.clearAllMocks();
    let presentedAfterFirstPost: { request: { identifier: string } }[] = [];
    (Notifications.getPresentedNotificationsAsync as jest.Mock).mockImplementation(
      async () => presentedAfterFirstPost,
    );
    (Notifications.scheduleNotificationAsync as jest.Mock).mockImplementationOnce(async () => {
      presentedAfterFirstPost = [{ request: { identifier: QUICK_CAPTURE_NOTIFICATION_ID } }];
      return QUICK_CAPTURE_NOTIFICATION_ID;
    });
    await Promise.all([syncQuickCaptureNotification(true), syncQuickCaptureNotification(true)]);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);

    jest.clearAllMocks();
    await syncQuickCaptureNotification(false);
    expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith(QUICK_CAPTURE_NOTIFICATION_ID);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(QUICK_CAPTURE_NOTIFICATION_ID);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('config plugin defines WealthWiseQuickCaptureTileService with API 34+ PendingIntent and lock-screen unlockAndRun support', () => {
    expect(withQuickCaptureTile.TILE_SERVICE_CLASS).toBe('WealthWiseQuickCaptureTileService');
    expect(withQuickCaptureTile.TILE_SERVICE_KT).toContain('TileService');
    expect(withQuickCaptureTile.TILE_SERVICE_KT).toContain('PendingIntent.getActivity');
    expect(withQuickCaptureTile.TILE_SERVICE_KT).toContain('wealthwise://transaction-form?type=expense');
    expect(withQuickCaptureTile.TILE_SERVICE_KT).toContain('unlockAndRun');
    expect(withQuickCaptureTile.TILE_SERVICE_KT).toContain('isLocked');
    expect(withQuickCaptureTile.TILE_SERVICE_KT).toContain('KEY_DEFAULT_TYPE');
    expect(withQuickCaptureTile.TILE_MODULE_CLASS).toBe('WealthWiseQuickCaptureTileModule');
  });
});
