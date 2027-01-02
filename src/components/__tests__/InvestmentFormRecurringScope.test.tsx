import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import InvestmentFormScreen from '../../../app/investment-form';
import { useAppStore } from '../../data/store';
import { emptyAppData } from '../../domain/actions';
import { planSchedule } from '../../domain/schedule';
import type { AppData, PlanHolding } from '../../domain/types';

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaProvider: ({ children }: any) => ReactModule.createElement('safe-area-provider', null, children),
    SafeAreaView: ({ children, ...props }: any) => ReactModule.createElement('safe-area-view', props, children),
  };
});
jest.mock('../../components/form/FormScreen', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    FormScreen: ({ children, footer, title, ...props }: any) =>
      ReactModule.createElement('formscreen', { title, ...props }, children, footer),
  };
});
jest.mock('../../components/form/FormSection', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    FormSection: ({ children, title, ...props }: any) =>
      ReactModule.createElement('formsection', { title, ...props }, children),
  };
});

const mockBack = jest.fn();
const mockRouteParams = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
  useLocalSearchParams: () => mockRouteParams(),
}));

jest.mock('@expo/vector-icons', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    Feather: ({ name }: { name: string }) => ReactModule.createElement('icon', { name }),
    Ionicons: ({ name }: { name: string }) => ReactModule.createElement('icon', { name }),
  };
});

jest.mock('../../theme/useTheme', () => ({
  useTheme: () => ({
    colors: {
      border: 'gray',
      text1: '#000',
      text2: 'gray',
      text3: '#888',
      err: 'red',
      surface: 'white',
      surface2: '#f2f2f2',
      primary: '#007AFF',
      primaryMuted: '#E5F1FF',
      card: '#f9f9f9',
    },
  }),
}));

describe('InvestmentFormScreen recurring investment change scope', () => {
  const today = '2026-08-15';

  function makeSeedPlan(): AppData {
    const plan: PlanHolding = {
      id: 'sip-scope',
      kind: 'plan',
      name: 'Nifty SIP',
      type: 'Mutual fund / SIP',
      frequency: 'monthly',
      amount: 5000,
      ratePct: 12,
      stepUpPct: 0,
      tenureYears: 3,
      startDate: '2026-06-01',
      trackFrom: '2026-06-01',
      opening: 0,
      actualValue: 10000,
      actualValueDate: '2026-07-05',
      valuationMethod: 'manual',
      logs: [
        { id: 'log-1', date: '2026-06-05', amount: 5000, kind: 'Deposit', note: 'June' },
        { id: 'log-2', date: '2026-07-05', amount: 5000, kind: 'Deposit', note: 'July' },
      ],
    };
    return {
      ...emptyAppData(today),
      holdings: [plan],
      transactions: [
        {
          id: 'tx-1',
          type: 'invest',
          amount: 5000,
          date: '2026-06-05',
          category: 'Equity / Mutual funds',
          note: 'June',
          source: { kind: 'holding-entry', parentId: 'sip-scope', entryId: 'log-1' },
        },
        {
          id: 'tx-2',
          type: 'invest',
          amount: 5000,
          date: '2026-07-05',
          category: 'Equity / Mutual funds',
          note: 'July',
          source: { kind: 'holding-entry', parentId: 'sip-scope', entryId: 'log-2' },
        },
      ],
    };
  }

  function setupStore() {
    act(() => {
      useAppStore.setState({ data: makeSeedPlan(), lastError: null });
    });
    mockBack.mockClear();
    mockRouteParams.mockReturnValue({ id: 'sip-scope' });
  }

  async function editTermsAndSubmit(renderer: TestRenderer.ReactTestRenderer) {
    await act(async () => {
      renderer.root.findByProps({ accessibilityLabel: 'Contribution amount' }).props.onChangeText('8000');
      renderer.root.findByProps({ accessibilityLabel: 'Annual step-up percentage' }).props.onChangeText('10');
      renderer.root.findByProps({ accessibilityLabel: 'Annual return percentage' }).props.onChangeText('14');
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      renderer.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
  }

  it('offers All investments and Future investments only and cancels without mutating data', async () => {
    setupStore();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    await editTermsAndSubmit(renderer!);

    const dialog = renderer!.root.findByProps({ testID: 'apply-scope-dialog' });
    expect(dialog).toBeDefined();
    expect(renderer!.root.findByProps({ accessibilityLabel: 'All investments' })).toBeDefined();
    expect(renderer!.root.findByProps({ accessibilityLabel: 'Future investments only' })).toBeDefined();

    await act(async () => {
      renderer!.root.findByProps({ accessibilityLabel: 'Close' }).props.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });

    const plan = useAppStore.getState().data.holdings[0] as PlanHolding;
    expect(plan.amount).toBe(5000);
    expect(plan.logs.map((entry) => entry.amount)).toEqual([5000, 5000]);
    expect(mockBack).not.toHaveBeenCalled();

    act(() => renderer?.unmount());
  });

  it('preserves past investments and updates future records when Future investments only is chosen', async () => {
    setupStore();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    await editTermsAndSubmit(renderer!);

    await act(async () => {
      renderer!.root.findByProps({ accessibilityLabel: 'Future investments only' }).props.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });

    const state = useAppStore.getState().data;
    const plan = state.holdings[0] as PlanHolding;
    expect(plan.amount).toBe(8000);
    expect(plan.stepUpPct).toBe(10);
    expect(plan.ratePct).toBe(14);
    expect(plan.logs.map((entry) => entry.amount)).toEqual([5000, 5000]);
    expect(state.transactions.map((tx) => tx.amount)).toEqual([5000, 5000]);
    expect(planSchedule(plan, today).rows[2]?.amount).toBe(8000);
    expect(mockBack).toHaveBeenCalledTimes(1);

    act(() => renderer?.unmount());
  });

  it('updates past invested records, linked transactions, and future records when All investments is chosen', async () => {
    setupStore();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    await editTermsAndSubmit(renderer!);

    await act(async () => {
      renderer!.root.findByProps({ accessibilityLabel: 'All investments' }).props.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });

    const state = useAppStore.getState().data;
    const plan = state.holdings[0] as PlanHolding;
    expect(plan.amount).toBe(8000);
    expect(plan.stepUpPct).toBe(10);
    expect(plan.ratePct).toBe(14);
    expect(plan.logs.map((entry) => entry.amount)).toEqual([8000, 8000]);
    expect(state.transactions.map((tx) => tx.amount)).toEqual([8000, 8000]);
    expect(planSchedule(plan, today).rows[2]?.amount).toBe(8000);
    expect(mockBack).toHaveBeenCalledTimes(1);

    act(() => renderer?.unmount());
  });
});
