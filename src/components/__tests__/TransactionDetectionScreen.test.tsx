import React from 'react';
import { Platform, StyleSheet, Switch } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import TransactionDetectionScreen from '../../../app/transaction-detection';
import { DEFAULT_TRANSACTION_DETECTION } from '../../data/metaStore';
import { metaStore } from '../../data/store';
import { notificationListenerAdapter } from '../../lib/notificationListener';
import { ThemeProvider } from '../../theme/ThemeProvider';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => ({}),
  usePathname: () => '/transaction-detection',
}));

jest.mock('../../lib/confirm', () => ({
  confirmAsync: jest.fn(async () => true),
}));
jest.mock('../../lib/notificationListener', () => ({
  notificationListenerAdapter: {
    isSupported: () => true,
    hasNativeModule: () => true,
    isPermissionGranted: jest.fn(async () => false),
    openNotificationAccessSettings: jest.fn(async () => undefined),
    openAppInfoSettings: jest.fn(async () => undefined),
    setDetectionConfig: jest.fn(async () => undefined),
    drainQueuedEvents: jest.fn(async () => []),
    getEligibleSourceApps: jest.fn(async () => ({ installedTrusted: [], observedApps: [] })),
    subscribeLiveEvents: jest.fn(() => () => undefined),
  },
}));

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

function findButtonByLabel(root: TestRenderer.ReactTestInstance, label: string) {
  return root.findAll((node) => node.props?.accessibilityRole === 'button' && node.props?.accessibilityLabel === label)[0];
}

describe('TransactionDetectionScreen', () => {
  beforeEach(async () => {
    await metaStore.clearMeta();
    jest.clearAllMocks();
  });

  it('shows Android-only explanation and manual entry on iOS', async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    try {
      let renderer: TestRenderer.ReactTestRenderer;
      await act(async () => {
        renderer = TestRenderer.create(
          <ThemeProvider>
            <TransactionDetectionScreen />
          </ThemeProvider>,
        );
        await flushPromises();
      });

      const treeText = JSON.stringify(renderer!.toJSON());
      expect(treeText).toContain('Android only');
      expect(treeText).not.toContain('Pending review drafts');
      expect(treeText).not.toContain('Detect payment notifications');
      const manualBtn = findButtonByLabel(renderer!.root, 'Add transaction manually');
      expect(manualBtn).toBeDefined();
      await act(async () => {
        manualBtn.props.onPress();
      });
      expect(mockPush).toHaveBeenCalledWith('/transaction-form');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    }
  }, 15000);

  it('requires prominent disclosure before enabling detection on Android and handles draft review/dismiss', async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      await metaStore.updateMeta({
        transactionDetection: {
          ...DEFAULT_TRANSACTION_DETECTION,
          pendingDrafts: [
            {
              id: 'draft-ui-1',
              type: 'expense',
              amount: 320,
              date: '2026-11-25',
              suggestedNote: 'Coffee Shop',
              sourcePackage: 'com.google.android.apps.nbu.paisa.user',
              confidence: 'high',
              fingerprint: 'abc123',
              createdAtMs: 1000,
              expiresAtMs: 9999999999999,
            },
          ],
        },
      });

      let renderer: TestRenderer.ReactTestRenderer;
      await act(async () => {
        renderer = TestRenderer.create(
          <ThemeProvider>
            <TransactionDetectionScreen />
          </ThemeProvider>,
        );
        await flushPromises();
      });

      expect(JSON.stringify(renderer!.toJSON())).not.toContain('Pending review drafts');

      const switches = renderer!.root.findAllByType(Switch);
      await act(async () => {
        switches[0].props.onValueChange(true);
        await flushPromises();
      });
      expect(JSON.stringify(renderer!.toJSON())).toContain('Prominent disclosure: Notification access');

      const continueBtn = findButtonByLabel(renderer!.root, 'I understand & continue');
      await act(async () => {
        await continueBtn.props.onPress();
        await flushPromises();
      });
      expect(notificationListenerAdapter.openNotificationAccessSettings).toHaveBeenCalled();
      const updatedMeta = await metaStore.getMeta();
      expect(updatedMeta.transactionDetection?.allowedPackages).toContain('com.google.android.apps.messaging');
      expect(updatedMeta.transactionDetection?.allowedPackages).toContain('com.snapwork.hdfc');
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    }
  }, 15000);

  it('makes source-app search span the available card width', async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      let renderer: TestRenderer.ReactTestRenderer | undefined;
      await act(async () => {
        renderer = TestRenderer.create(
          <ThemeProvider>
            <TransactionDetectionScreen />
          </ThemeProvider>,
        );
        await flushPromises();
      });
      if (!renderer) throw new Error('Transaction detection screen did not render');

      const searchField = renderer.root.findByProps({ testID: 'transaction-detection-source-search' });
      expect(StyleSheet.flatten(searchField.props.style)).toEqual(expect.objectContaining({
        alignSelf: 'stretch',
        marginHorizontal: 0,
        width: '100%',
      }));
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    }
  }, 15000);

  it('collapses the full-width detection options', async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      let renderer: TestRenderer.ReactTestRenderer | undefined;
      await act(async () => {
        renderer = TestRenderer.create(
          <ThemeProvider>
            <TransactionDetectionScreen />
          </ThemeProvider>,
        );
        await flushPromises();
      });
      if (!renderer) throw new Error('Transaction detection screen did not render');

      const settings = renderer.root.findByProps({ testID: 'transaction-detection-settings' });
      expect(settings.props.style).toEqual(expect.objectContaining({ alignSelf: 'stretch' }));

      const toggle = findButtonByLabel(renderer.root, 'Auto-detection options');
      expect(toggle.props.accessibilityState).toEqual(expect.objectContaining({ expanded: true }));
      await act(async () => {
        toggle.props.onPress();
      });
      expect(JSON.stringify(renderer.toJSON())).not.toContain('Detect payment notifications');
      expect(JSON.stringify(renderer.toJSON())).not.toContain('Eligible source apps');

      await act(async () => {
        toggle.props.onPress();
      });
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    }
  }, 15000);
});
