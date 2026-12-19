import React from 'react';
import { Dimensions, PixelRatio } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import TransactionsScreen from '../../../app/(tabs)/transactions';
import SpendingHeatmapScreen from '../../../app/spending-heatmap';
import { useAppStore } from '../../data/store';
import { formatFullDate } from '../../lib/format';
import { routeKindForPath } from '../../lib/routeKinds';
import { buildDemoData } from '../../mock/demoData';
import { ThemeProvider } from '../../theme/ThemeProvider';

const mockPush = jest.fn();
let mockPathname = '/spending-heatmap';

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: () => ({}),
  usePathname: () => mockPathname,
}));

jest.mock('../../lib/clock', () => ({
  todayISO: () => '2026-04-20',
}));

jest.mock('../../lib/confirm', () => ({
  confirmAsync: jest.fn(async () => true),
}));

jest.mock('../../lib/notificationListener', () => ({
  notificationListenerAdapter: {
    isSupported: () => false,
    hasNativeModule: () => false,
    isPermissionGranted: jest.fn(async () => false),
    openNotificationAccessSettings: jest.fn(async () => undefined),
    openAppInfoSettings: jest.fn(async () => undefined),
    setDetectionConfig: jest.fn(async () => undefined),
    drainQueuedEvents: jest.fn(async () => []),
    getEligibleSourceApps: jest.fn(async () => ({ installedTrusted: [], observedApps: [] })),
    subscribeLiveEvents: jest.fn(() => () => undefined),
  },
}));

function flattenStyle(style: unknown): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.map(flattenStyle));
  }
  return typeof style === 'object' ? (style as Record<string, unknown>) : {};
}

function collectText(node: TestRenderer.ReactTestInstance): string {
  return node.findAll((child) => String(child.type) === 'Text' || String(child.type) === 'text')
    .map((child) => child.children.join(''))
    .join(' ');
}

describe('SpendingHeatmapScreen (P44-C / P44-C-R1)', () => {
  const originalTransactions = useAppStore.getState().data.transactions;

  beforeEach(() => {
    mockPush.mockClear();
    mockPathname = '/spending-heatmap';
    act(() => {
      useAppStore.setState((state) => ({
        ...state,
        data: {
          ...state.data,
          transactions: [
            {
              id: 'tx-exp-apr',
              type: 'expense',
              amount: 1200,
              category: 'Groceries',
              note: 'Market run',
              date: '2026-04-05',
            },
            {
              id: 'tx-inc-earned',
              type: 'income',
              amount: 50000,
              category: 'Salary',
              note: 'April salary',
              date: '2026-04-01',
            },
            {
              id: 'tx-inc-withdrawal',
              type: 'income',
              amount: 10000,
              category: 'Withdrawal',
              note: 'ATM cash',
              date: '2026-04-10',
            },
            {
              id: 'tx-inv-apr',
              type: 'expense',
              amount: 3000,
              category: 'Mutual Fund',
              note: 'April SIP',
              date: '2026-04-01',
              source: { kind: 'holding-entry', parentId: 'h-1', entryId: 'e-2' },
            },
            {
              id: 'tx-inv-mar',
              type: 'expense',
              amount: 5000,
              category: 'Mutual Fund',
              note: 'SIP',
              date: '2026-03-15',
              source: { kind: 'holding-entry', parentId: 'h-1', entryId: 'e-1' },
            },
          ],
        },
      }));
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    act(() => {
      useAppStore.setState((state) => ({
        ...state,
        data: {
          ...state.data,
          transactions: originalTransactions,
        },
      }));
    });
  });

  it('registers spending-heatmap as a stack route and opens it from Transactions header', () => {
    expect(routeKindForPath('/spending-heatmap')).toBe('stack');
    mockPathname = '/(tabs)/transactions';
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <TransactionsScreen />
        </ThemeProvider>,
      );
    });
    const headerButton = renderer.root.findByProps({ accessibilityLabel: 'Spending heat map' });
    act(() => {
      headerButton.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/spending-heatmap');
    act(() => renderer.unmount());
  });

  it('renders equal-width All/Income/Investment/Expenses metrics, removes peak/P95/legend, and shows readable day detail', () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SpendingHeatmapScreen />
        </ThemeProvider>,
      );
    });

    // Metric order is All/Income on row one and Investment/Expenses on row two.
    const metricLabels = ['All', 'Income', 'Investment', 'Expenses'];
    const metricButtons = renderer.root.findAll((node) =>
      typeof node.type !== 'string'
      && typeof node.props.onPress === 'function'
      && node.props.accessibilityRole === 'tab'
      && metricLabels.includes(String(node.props.accessibilityLabel)),
    ).filter((btn, idx, arr) =>
      arr.findIndex((other) => other.props.accessibilityLabel === btn.props.accessibilityLabel) === idx,
    );
    expect(metricButtons.map((btn) => btn.props.accessibilityLabel)).toEqual(metricLabels);
    expect(metricButtons.slice(0, 2).map((btn) => flattenStyle(btn.props.style).flexBasis))
      .toEqual(['48%', '48%']);
    expect(metricButtons.slice(2).map((btn) => flattenStyle(btn.props.style).flexBasis))
      .toEqual(['48%', '48%']);
    expect(metricButtons[0]?.props.accessibilityState).toEqual({ selected: true });

    const initialText = collectText(renderer.root);
    expect(initialText).not.toContain('Month total');
    expect(initialText).not.toContain('Active days');
    expect(initialText).not.toContain('Month peak');
    expect(initialText).not.toContain('12-mo P95');
    expect(initialText).not.toContain('Peak day');
    expect(initialText).not.toContain('Intensity legend');

    // Day cell meets >= 44pt target and carries exact-amount accessibility text + non-color badge
    const dayCell = renderer.root.findByProps({ testID: 'heatmap-day-2026-04-05' });
    const cellStyle = flattenStyle(dayCell.props.style);
    expect(Number(cellStyle.minHeight)).toBeGreaterThanOrEqual(44);
    expect(Number(cellStyle.minWidth)).toBeGreaterThanOrEqual(44);
    expect(String(dayCell.props.accessibilityLabel)).toContain('2026-04-05');
    expect(String(dayCell.props.accessibilityLabel)).toContain('1,200');

    const overlappingDay = renderer.root.findByProps({ testID: 'heatmap-day-2026-04-01' });
    expect(overlappingDay.findAllByProps({ testID: 'heatmap-color-income' }).length).toBeGreaterThan(0);
    expect(overlappingDay.findAllByProps({ testID: 'heatmap-color-investment' }).length).toBeGreaterThan(0);

    // Tap day cell to inspect readable day detail subtitle
    act(() => {
      dayCell.props.onPress();
    });
    const detailText = collectText(renderer.root);
    expect(detailText).not.toContain('Day detail');
    expect(detailText).toContain(formatFullDate('2026-04-05'));
    expect(detailText).toContain('Market run');
    expect(detailText).toContain('Groceries');

    // Switch to Income — Exclude non-earned inflows toggle is removed and all income is included
    const incomeBtn = renderer.root.findAll((node) =>
      typeof node.type !== 'string'
      && node.props.accessibilityRole === 'tab'
      && node.props.accessibilityLabel === 'Income',
    )[0]!;
    act(() => {
      incomeBtn.props.onPress();
    });
    expect(incomeBtn.props.accessibilityState).toEqual({ selected: true });
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Exclude non-earned inflows' })).toHaveLength(0);
    expect(collectText(renderer.root)).not.toContain('Exclude non-earned inflows');

    // Switch to Expenses
    const expensesBtn = renderer.root.findAll((node) =>
      typeof node.type !== 'string'
      && node.props.accessibilityRole === 'tab'
      && node.props.accessibilityLabel === 'Expenses',
    )[0]!;
    act(() => {
      expensesBtn.props.onPress();
    });
    expect(expensesBtn.props.accessibilityState).toEqual({ selected: true });

    // Bounded month navigation + MonthYearPicker + Today button
    const nextBtn = renderer.root.findByProps({ accessibilityLabel: 'Next month' });
    const prevBtn = renderer.root.findByProps({ accessibilityLabel: 'Previous month' });
    expect(nextBtn.props.disabled).toBe(true);
    expect(prevBtn.props.disabled).toBe(false);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Go to current month' })).toHaveLength(0);

    // Switch to Investment and jump via MonthYearPicker to March 2026
    const investBtn = renderer.root.findAll((node) =>
      typeof node.type !== 'string'
      && node.props.accessibilityRole === 'tab'
      && node.props.accessibilityLabel === 'Investment',
    )[0]!;
    act(() => {
      investBtn.props.onPress();
    });
    const monthTrigger = renderer.root.findAll((node) =>
      typeof node.type !== 'string'
      && node.props.accessibilityLabel === 'Select month and year',
    )[0]!;
    act(() => {
      monthTrigger.props.onPress();
    });
    expect(collectText(renderer.root)).toContain('Jump to month & year');
    const marBtn = renderer.root.findAll((node) =>
      typeof node.type !== 'string'
      && node.props.accessibilityLabel === 'March 2026',
    )[0]!;
    act(() => {
      marBtn.props.onPress();
    });

    const marDay = renderer.root.findByProps({ testID: 'heatmap-day-2026-03-15' });
    expect(String(marDay.props.accessibilityLabel)).toContain('5,000');
    expect(renderer.root.findByProps({ accessibilityLabel: 'Previous month' }).props.disabled).toBe(true);

    // Today button appears and jumps back to April 2026
    expect(collectText(renderer.root)).not.toContain('Today');
    const todayBtn = renderer.root.findAll((node) =>
      typeof node.type !== 'string'
      && node.props.accessibilityLabel === 'Go to current month',
    )[0]!;
    act(() => {
      todayBtn.props.onPress();
    });
    expect(collectText(renderer.root)).toContain('April 2026');
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Go to current month' })).toHaveLength(0);

    act(() => renderer.unmount());
  });

  it.each([1.0, 1.3, 2.0])('renders cleanly at font scale %s without errors', (scale) => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(scale);
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SpendingHeatmapScreen />
        </ThemeProvider>,
      );
    });
    expect(collectText(renderer.root)).toContain('Spending heat map');
    expect(collectText(renderer.root)).not.toContain('Month total');
    expect(collectText(renderer.root)).not.toContain('Active days');
    act(() => renderer.unmount());
  });

  it.each([320, 390, 768])('supports simulated layout width %spx and DEC-DEMO data with accessible controls (P44-D)', (width) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 844, scale: 2, fontScale: 1 });
    const demo = buildDemoData('2026-04-20');
    act(() => {
      useAppStore.setState((state) => ({
        ...state,
        data: demo,
      }));
    });

    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SpendingHeatmapScreen />
        </ThemeProvider>,
      );
    });

    const dayCells = renderer.root.findAll((node) =>
      node.props.accessibilityRole === 'button'
      && typeof node.props.testID === 'string'
      && node.props.testID.startsWith('heatmap-day-'),
    );
    expect(new Set(dayCells.map((node) => node.props.testID)).size).toBe(30);
    for (const cell of dayCells) {
      const style = flattenStyle(cell.props.style);
      expect(Number(style.minHeight)).toBeGreaterThanOrEqual(44);
      expect(Number(style.minWidth)).toBeGreaterThanOrEqual(44);
      expect(typeof cell.props.accessibilityLabel).toBe('string');
    }
    act(() => renderer.unmount());
  });
});
