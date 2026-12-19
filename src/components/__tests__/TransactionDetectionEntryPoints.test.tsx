import { router } from 'expo-router';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import HomeScreen from '../../../app/(tabs)';
import TransactionsScreen from '../../../app/(tabs)/transactions';
import { emptyAppData } from '../../domain/actions';
import type { PendingItem } from '../../domain/pending';
import { formatAmount } from '../../lib/amountDisplay';
import {
  getTransactionDetectionStatus,
  loadTransactionDetectionStatus,
  type TransactionDetectionStatusInfo,
} from '../../lib/transactionDetectionStatus';

const mockData = {
  ...emptyAppData('2026-10-10'),
  settings: { ...emptyAppData('2026-10-10').settings, name: 'Demo' },
};
const mockActions = {
  clearDue: jest.fn(),
  clearDuesThrough: jest.fn(),
  undoClearDue: jest.fn(),
  undoClearDuesThrough: jest.fn(),
  saveAndApplyBudgetPlan: jest.fn(),
  restoreBudgetPlanAndMonth: jest.fn(),
  markPaid: jest.fn(),
};
const mockPendingItems = jest.fn((_data: unknown, _month: string, _today: string): PendingItem[] => []);

let mockCurrentStatus: TransactionDetectionStatusInfo = getTransactionDetectionStatus({
  supported: true,
  enabled: false,
  listenerGranted: false,
  notificationPermission: 'denied',
  pendingDraftCount: 0,
});
let mockMetaListener: ((meta: unknown) => void) | null = null;
const mockConfirmAsync = jest.fn(async (_options?: unknown) => true);
const mockRemoveTransactionDraft = jest.fn(async (_draftId: string) => undefined);

function textContent(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(textContent).join('');
  if (typeof value === 'object' && value !== null && 'props' in value) {
    const props = value.props;
    if (typeof props === 'object' && props !== null && 'children' in props) {
      return textContent(props.children);
    }
  }
  return '';
}

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
  useLocalSearchParams: () => ({}),
}));
jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    SafeAreaView: ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
      ReactModule.createElement('SafeAreaView', props, children),
  };
});
jest.mock('../../components/AppHeader', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return { AppHeader: ({ title }: { title: string }) => ReactModule.createElement('text', null, title) };
});
jest.mock('../../components/ScreenErrorBoundary', () => ({ ScreenErrorBoundary: () => null }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ status: 'denied', canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'denied', canAskAgain: true })),
  setNotificationChannelAsync: jest.fn(async () => null),
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('../../data/useAppData', () => ({
  useAppData: () => mockData,
  useAppActions: () => mockActions,
}));
jest.mock('../../data/store', () => ({
  useAppStore: Object.assign(
    (selector: (state: { devActions: undefined }) => unknown) => selector({ devActions: undefined }),
    { getState: () => ({ lastError: null }) },
  ),
  metaStore: {
    getMeta: jest.fn(async () => ({})),
    subscribe: jest.fn((listener: (meta: unknown) => void) => {
      mockMetaListener = listener;
      return () => {
        mockMetaListener = null;
      };
    }),
    updateSortSpec: async () => ({}),
  },
}));
jest.mock('../../data/metaStore', () => ({
  createMetaStore: () => ({ getMeta: async () => ({}), updateMeta: async () => ({}) }),
}));
jest.mock('../../data/useSort', () => ({
  useSort: () => ({
    spec: { key: 'date', dir: 'desc' },
    sort: (items: unknown[]) => items,
    setSort: jest.fn(),
  }),
}));
jest.mock('../../domain/pending', () => {
  const actual = jest.requireActual('../../domain/pending');
  return {
    ...actual,
    pendingItems: (...args: [unknown, string, string]) => mockPendingItems(...args),
    pendingItemsWithMaturities: (...args: [unknown, string, string]) => mockPendingItems(...args),
  };
});
jest.mock('../../lib/confirm', () => ({
  choiceAsync: async () => null,
  confirmAsync: (options: unknown) => mockConfirmAsync(options),
}));
jest.mock('../../lib/transactionDetectionDrafts', () => ({
  removeTransactionDraft: (draftId: string) => mockRemoveTransactionDraft(draftId),
}));
jest.mock('../../lib/clock', () => ({ currentHour: () => 9, todayISO: () => '2026-10-10' }));
jest.mock('../../lib/transactionDetectionStatus', () => {
  const actual = jest.requireActual('../../lib/transactionDetectionStatus');
  return {
    ...actual,
    loadTransactionDetectionStatus: jest.fn(async () => mockCurrentStatus),
  };
});
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => {
    const { themes } = jest.requireActual('../../theme/themes');
    return {
      colors: themes.light.colors,
      isDark: themes.light.isDark,
      themeId: 'light',
      setThemeId: jest.fn(),
    };
  },
}));

describe('Home & Transactions auto-detection entry points', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMetaListener = null;
    mockPendingItems.mockReturnValue([]);
  });

  it('renders Home entry point with Not set up status and navigates to /transaction-detection', async () => {
    mockCurrentStatus = getTransactionDetectionStatus({
      supported: true,
      enabled: false,
      listenerGranted: false,
      notificationPermission: 'denied',
      pendingDraftCount: 0,
    });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<HomeScreen />);
    });
    expect(loadTransactionDetectionStatus).toHaveBeenCalled();
    const entry = tree.root.findByProps({ testID: 'home-transaction-detection-entry' });
    expect(entry.props.accessibilityLabel).toContain('Automatically detect transactions: Not set up');
    await act(async () => {
      entry.props.onPress();
    });
    expect(router.push).toHaveBeenCalledWith('/transaction-detection');
  }, 15000);

  it('renders Transactions entry point with revoked Notification access needed and iOS Unavailable states', async () => {
    mockCurrentStatus = getTransactionDetectionStatus({
      supported: true,
      enabled: true,
      listenerGranted: false,
      notificationPermission: 'granted',
      pendingDraftCount: 1,
    });
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<TransactionsScreen />);
    });
    const entry = tree.root.findByProps({ testID: 'transaction-detection-entry' });
    expect(entry.props.accessibilityLabel).toContain('Notification access needed');
    const renderedNotice = JSON.stringify(tree.toJSON());
    expect(renderedNotice).not.toContain('1 draft ready');
    expect(renderedNotice).not.toContain('detected transaction draft ready to review');

    mockCurrentStatus = getTransactionDetectionStatus({
      supported: false,
      enabled: false,
      listenerGranted: false,
      notificationPermission: 'denied',
      pendingDraftCount: 0,
    });
    let iosHomeTree!: TestRenderer.ReactTestRenderer;
    let iosTree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      iosHomeTree = TestRenderer.create(<HomeScreen />);
      iosTree = TestRenderer.create(<TransactionsScreen />);
    });
    expect(iosHomeTree.root.findAllByProps({ testID: 'home-transaction-detection-entry' })).toHaveLength(0);
    expect(iosTree.root.findAllByProps({ testID: 'transaction-detection-entry' })).toHaveLength(0);
  }, 15000);

  it('hides Home and Transactions entry points while detection is enabled', async () => {
    mockCurrentStatus = getTransactionDetectionStatus({
      supported: true,
      enabled: true,
      listenerGranted: true,
      notificationPermission: 'granted',
      pendingDraftCount: 1,
    });
    let homeTree!: TestRenderer.ReactTestRenderer;
    let txTree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      homeTree = TestRenderer.create(<HomeScreen />);
      txTree = TestRenderer.create(<TransactionsScreen />);
    });
    expect(homeTree.root.findAllByProps({ testID: 'home-transaction-detection-entry' })).toHaveLength(0);
    expect(txTree.root.findAllByProps({ testID: 'transaction-detection-entry' })).toHaveLength(0);
  });

  it('keeps valid drafts above due payments with card review and confirmed discard actions', async () => {
    const { Platform } = jest.requireActual('react-native') as typeof import('react-native');
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      mockPendingItems.mockReturnValue([{
        id: 'due-budget-1',
        kind: 'budget',
        title: 'Rent',
        category: 'Housing',
        amount: 1000,
        dueDate: '2026-10-20',
        status: 'upcoming',
        source: { kind: 'budget', category: 'Housing', type: 'expense', month: '2026-10' },
        actionable: true,
      }]);
      let txTree!: TestRenderer.ReactTestRenderer;
      await act(async () => {
        txTree = TestRenderer.create(<TransactionsScreen />);
      });
      expect(txTree.root.findAllByProps({ testID: 'transactions-pending-drafts' })).toHaveLength(0);

      const draft = {
        id: 'draft-tx-1',
        type: 'expense',
        amount: 240,
        date: '2026-11-28',
        suggestedNote: 'Tea House',
        sourcePackage: 'com.google.android.apps.nbu.paisa.user',
        confidence: 'high',
        fingerprint: 'fp-tx-1',
        createdAtMs: 1700000000000,
        expiresAtMs: 1700604800000,
      };
      const incomeDraft = {
        ...draft,
        id: 'draft-tx-income',
        type: 'income',
        amount: 113,
        date: '2026-12-06',
        suggestedNote: 'Salary',
      };
      const incompleteDraft = {
        ...draft,
        id: 'draft-tx-incomplete',
        suggestedNote: ' ',
        sourcePackage: '',
      };
      await act(async () => {
        mockMetaListener?.({
          transactionDetection: {
            enabled: true,
            allowedPackages: ['com.google.android.apps.nbu.paisa.user'],
            pendingDrafts: [incompleteDraft, draft, incomeDraft],
            seenFingerprints: [],
          },
        });
      });

      const section = txTree.root.findByProps({ testID: 'transactions-pending-drafts' });
      const rendered = JSON.stringify(txTree.toJSON());
      expect(rendered).toContain('Tea House');
      expect(rendered).not.toContain('draft-tx-incomplete');
      const expenseDetails = `Debit: ${formatAmount(240, 'exact', 1)} · 28 Nov 2026`;
      const visibleText = section
        .findAll((node) => node.props.children !== undefined)
        .map((node) => textContent(node.props.children))
        .filter((text) => text.length > 0);
      expect(visibleText).toContain(expenseDetails);
      expect(visibleText.indexOf('Tea House')).toBeLessThan(visibleText.indexOf(expenseDetails));
      expect(visibleText).toContain(`Credit: ${formatAmount(113, 'exact', 1)} · 6 Dec 2026`);
      expect(visibleText.join(' ')).not.toContain('com.google.android.apps.nbu.paisa.user');
      expect(visibleText.join(' ')).not.toContain('Tap to review and edit');
      const draftsIndex = rendered.indexOf('"testID":"transactions-pending-drafts"');
      const duePaymentsIndex = rendered.indexOf('"testID":"pending-items-section"');
      expect(draftsIndex).toBeGreaterThanOrEqual(0);
      expect(duePaymentsIndex).toBeGreaterThan(draftsIndex);

      expect(section.findAllByProps({ accessibilityLabel: 'Save detected transaction' })).toHaveLength(0);
      const reviewCard = section.findByProps({ testID: 'transaction-review-draft-draft-tx-1' });
      await act(async () => {
        reviewCard.props.onPress();
      });
      expect(router.push).toHaveBeenCalledWith(
        expect.objectContaining({
          pathname: '/transaction-form',
          params: expect.objectContaining({ draftId: 'draft-tx-1', amount: '240' }),
        }),
      );

      const discardButton = section.findAllByProps({ accessibilityLabel: 'Discard detected draft' })[0];
      if (!discardButton) throw new Error('Expected the expense draft discard action.');
      await act(async () => {
        discardButton.props.onPress();
        await Promise.resolve();
      });
      expect(mockConfirmAsync).toHaveBeenCalledWith(expect.objectContaining({
        title: 'Discard detected draft?',
        confirmLabel: 'Discard',
        destructive: true,
      }));
      expect(mockRemoveTransactionDraft).toHaveBeenCalledWith('draft-tx-1');

      await act(async () => {
        mockMetaListener?.({ transactionDetection: { pendingDrafts: [] } });
      });
      expect(txTree.root.findAllByProps({ testID: 'transactions-pending-drafts' })).toHaveLength(0);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    }
  });

});
