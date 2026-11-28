import React from 'react';
import { AccessibilityInfo, Animated, Platform } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => ({}),
  usePathname: () => '/reminders',
}));

const mockGetMeta = jest.fn();
const mockUpdateMeta = jest.fn();
const mockSubscribe = jest.fn(() => () => undefined);

jest.mock('../../data/store', () => ({
  metaStore: {
    getMeta: (...args: unknown[]) => mockGetMeta(...args),
    updateMeta: (...args: unknown[]) => mockUpdateMeta(...args),
    subscribe: () => mockSubscribe(),
  },
  useAppStore: (selector: (state: unknown) => unknown) =>
    selector({
      data: {
        settings: { name: 'Asha', monthlySalary: null, onboarded: true, currency: 'INR', theme: 'dark', lockEnabled: false },
        budgetPlan: null,
        monthlyBudgets: {},
        goals: [],
        holdings: [],
        liabilities: [],
        policies: [],
        transactions: [],
        investmentPlans: [],
        efAllocations: [],
      },
      actions: {
        updateSettings: jest.fn(),
      },
    }),
}));

jest.mock('../SecurityProvider', () => ({
  useSecuritySettings: () => ({ settings: { lockEnabled: false } }),
}));

jest.mock('../../lib/reminderNotifications', () => ({
  reminderNotificationAdapter: {
    getPermissionState: jest.fn(async () => 'granted'),
    requestPermission: jest.fn(async () => 'granted'),
    openSettings: jest.fn(async () => undefined),
    scheduleTest: jest.fn(async () => undefined),
  },
}));

const mockIsPermissionGranted = jest.fn(async () => false);
const mockGetEligibleSourceApps = jest.fn(async () => ({ installedTrusted: [], observedApps: [] }));

jest.mock('../../lib/notificationListener', () => ({
  notificationListenerAdapter: {
    isSupported: () => require('react-native').Platform.OS === 'android',
    hasNativeModule: () => true,
    isPermissionGranted: () => mockIsPermissionGranted(),
    openNotificationAccessSettings: jest.fn(async () => undefined),
    openAppInfoSettings: jest.fn(async () => undefined),
    setDetectionConfig: jest.fn(async () => undefined),
    drainQueuedEvents: jest.fn(async () => []),
    getEligibleSourceApps: () => mockGetEligibleSourceApps(),
    subscribeLiveEvents: jest.fn(() => () => undefined),
  },
}));

import RemindersScreen from '../../../app/reminders';
import TransactionDetectionScreen from '../../../app/transaction-detection';
import { ThemeProvider } from '../../theme/ThemeProvider';
import { AppBootSkeleton, SkeletonCard, SkeletonGroup } from '../Skeleton';

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('Skeleton loaders and async loading transitions (P38)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetMeta.mockResolvedValue({});
    mockIsPermissionGranted.mockResolvedValue(false);
    mockGetEligibleSourceApps.mockResolvedValue({ installedTrusted: [], observedApps: [] });
  });

  it('exposes progressbar and busy accessibility semantics on SkeletonCard, SkeletonGroup, and AppBootSkeleton', async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <ThemeProvider>
          <AppBootSkeleton />
          <SkeletonCard testID="card-skel" label="Loading card" lines={3} />
          <SkeletonGroup testID="group-skel" label="Working" message="Encrypting backup…" />
        </ThemeProvider>,
      );
      await flushPromises();
    });

    const boot = tree.root.findByProps({ testID: 'app-boot-skeleton' });
    expect(boot.props.accessibilityRole).toBe('progressbar');
    expect(boot.props.accessibilityLabel).toBe('Loading WealthWise');
    expect(boot.props.accessibilityState).toEqual({ busy: true });

    const card = tree.root.findByProps({ testID: 'card-skel', accessibilityRole: 'progressbar' });
    expect(card.props.accessibilityRole).toBe('progressbar');
    expect(card.props.accessibilityLabel).toBe('Loading card');
    expect(card.props.accessibilityState).toEqual({ busy: true });

    const group = tree.root.findByProps({ testID: 'group-skel', accessibilityRole: 'progressbar' });
    expect(group.props.accessibilityRole).toBe('progressbar');
    expect(group.props.accessibilityState).toEqual({ busy: true });
    expect(JSON.stringify(tree.toJSON())).toContain('Encrypting backup…');
    act(() => {
      tree.unmount();
    });
  });

  it('disables pulse animation loop when AccessibilityInfo.isReduceMotionEnabled returns true', async () => {
    const reduceSpy = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const loopSpy = jest.spyOn(Animated, 'loop');

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <ThemeProvider>
          <SkeletonCard testID="reduced-motion-card" label="Loading" lines={2} />
        </ThemeProvider>,
      );
      await flushPromises();
    });

    expect(reduceSpy).toHaveBeenCalled();
    expect(tree.root.findByProps({ testID: 'reduced-motion-card' })).toBeTruthy();
    expect(loopSpy).toHaveBeenCalledTimes(2); // Initial render before async resolve
    loopSpy.mockClear();

    await act(async () => {
      await flushPromises();
    });
    expect(loopSpy).not.toHaveBeenCalled();

    reduceSpy.mockRestore();
    loopSpy.mockRestore();
    act(() => {
      tree.unmount();
    });
  });

  it('transitions RemindersScreen from loading skeleton to loaded content on success', async () => {
    let resolveMeta!: (value: unknown) => void;
    mockGetMeta.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveMeta = resolve;
        }),
    );

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <ThemeProvider>
          <RemindersScreen />
        </ThemeProvider>,
      );
    });

    expect(tree.root.findAllByProps({ testID: 'reminders-loading-skeleton' }).length).toBeGreaterThan(0);

    await act(async () => {
      resolveMeta({});
      await flushPromises();
    });

    expect(tree.root.findAllByProps({ testID: 'reminders-loading-skeleton' })).toHaveLength(0);
    expect(JSON.stringify(tree.toJSON())).toContain('Permission');
    act(() => {
      tree.unmount();
    });
  });

  it('transitions RemindersScreen from loading skeleton to explicit error state on failure without masking errors', async () => {
    let rejectMeta!: (err: Error) => void;
    mockGetMeta.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectMeta = reject;
        }),
    );

    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <ThemeProvider>
          <RemindersScreen />
        </ThemeProvider>,
      );
    });

    expect(tree.root.findAllByProps({ testID: 'reminders-loading-skeleton' }).length).toBeGreaterThan(0);

    await act(async () => {
      rejectMeta(new Error('Storage unavailable'));
      await flushPromises();
    });

    expect(tree.root.findAllByProps({ testID: 'reminders-loading-skeleton' })).toHaveLength(0);
    const errCard = tree.root.findByProps({ testID: 'reminders-load-error' });
    expect(errCard).toBeTruthy();
    expect(JSON.stringify(tree.toJSON())).toContain('Could not load reminder settings');
    expect(JSON.stringify(tree.toJSON())).toContain('Storage unavailable');
  });

  it('shows detection skeleton on Android while loading, transitions to loaded content, and never flashes on iOS', async () => {
    const originalOS = Platform.OS;

    // iOS: synchronous Android-only fallback, zero skeleton flash
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    try {
      let iosTree!: TestRenderer.ReactTestRenderer;
      await act(async () => {
        iosTree = TestRenderer.create(
          <ThemeProvider>
            <TransactionDetectionScreen />
          </ThemeProvider>,
        );
      });
      expect(iosTree.root.findAllByProps({ testID: 'detection-loading-skeleton' })).toHaveLength(0);
      expect(JSON.stringify(iosTree.toJSON())).toContain('Android only');

      // Android: async native bridge pending -> skeleton -> loaded
      Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
      let resolvePerm!: (val: boolean) => void;
      mockIsPermissionGranted.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePerm = resolve;
          }),
      );

      let androidTree!: TestRenderer.ReactTestRenderer;
      await act(async () => {
        androidTree = TestRenderer.create(
          <ThemeProvider>
            <TransactionDetectionScreen />
          </ThemeProvider>,
        );
      });
      expect(androidTree.root.findAllByProps({ testID: 'detection-loading-skeleton' }).length).toBeGreaterThan(0);

      await act(async () => {
        resolvePerm(true);
        await flushPromises();
      });
      expect(androidTree.root.findAllByProps({ testID: 'detection-loading-skeleton' })).toHaveLength(0);
      expect(JSON.stringify(androidTree.toJSON())).toContain('Status & opt-in');
      act(() => {
        iosTree.unmount();
        androidTree.unmount();
      });
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    }
  });
});
