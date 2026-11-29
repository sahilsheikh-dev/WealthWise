import React from 'react';
import { Dimensions, PixelRatio } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

import TransactionsScreen from '../../../app/(tabs)/transactions';
import SpendingHeatmapScreen from '../../../app/spending-heatmap';
import { useAppStore } from '../../data/store';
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

describe('SpendingHeatmapScreen (P44-C)', () => {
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

  it('renders bounded month navigation, metric toggles, 44pt cells, legend, and day detail', () => {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        <ThemeProvider>
          <SpendingHeatmapScreen />
        </ThemeProvider>,
      );
    });

    // Day cell meets >= 44pt target and carries exact-amount accessibility text + non-color badge
    const dayCell = renderer.root.findByProps({ testID: 'heatmap-day-2026-04-05' });
    const cellStyle = flattenStyle(dayCell.props.style);
    expect(Number(cellStyle.minHeight)).toBeGreaterThanOrEqual(44);
    expect(Number(cellStyle.minWidth)).toBeGreaterThanOrEqual(44);
    expect(String(dayCell.props.accessibilityLabel)).toContain('2026-04-05');
    expect(String(dayCell.props.accessibilityLabel)).toContain('1,200');
    expect(String(dayCell.props.accessibilityLabel)).toContain('level 4 of 4');

    // Tap day cell to inspect day detail
    act(() => {
      dayCell.props.onPress();
    });
    expect(collectText(renderer.root)).toContain('Market run');
    expect(collectText(renderer.root)).toContain('Groceries');

    // Switch to Income and toggle non-earned inflows
    const incomeChip = renderer.root.findByProps({ accessibilityLabel: 'Income' });
    act(() => {
      incomeChip.props.onPress();
    });
    const excludeToggle = renderer.root.findByProps({ accessibilityLabel: 'Exclude non-earned inflows' });
    expect(collectText(renderer.root)).toContain('60,000');
    act(() => {
      excludeToggle.props.onPress();
    });
    expect(collectText(renderer.root)).toContain('50,000');

    // Bounded month navigation: Next month is disabled at latestMonth, Previous moves to 2026-03
    const nextBtn = renderer.root.findByProps({ accessibilityLabel: 'Next month' });
    const prevBtn = renderer.root.findByProps({ accessibilityLabel: 'Previous month' });
    expect(nextBtn.props.disabled).toBe(true);
    expect(prevBtn.props.disabled).toBe(false);

    // Switch to Investment and navigate to 2026-03 where linked holding-entry lives
    const investChip = renderer.root.findByProps({ accessibilityLabel: 'Investment' });
    act(() => {
      investChip.props.onPress();
    });
    act(() => {
      prevBtn.props.onPress();
    });
    const marDay = renderer.root.findByProps({ testID: 'heatmap-day-2026-03-15' });
    expect(String(marDay.props.accessibilityLabel)).toContain('5,000');
    expect(renderer.root.findByProps({ accessibilityLabel: 'Previous month' }).props.disabled).toBe(true);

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
    expect(collectText(renderer.root)).toContain('Intensity legend');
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

    const p95Chip = renderer.root.findByProps({ accessibilityLabel: '12-mo P95' });
    act(() => {
      p95Chip.props.onPress();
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
