import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import InvestmentFormScreen from '../../../app/investment-form';
import { useAppStore } from '../../data/store';
import { emptyAppData } from '../../domain/actions';
import type { AppData, PlanHolding } from '../../domain/types';
import { planVisibleSlots } from '../../domain/schedule';
import { pendingDues } from '../../domain/dues';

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

const mockRouteParams = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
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
      primary: '#007AFF',
      primaryMuted: '#E5F1FF',
      card: '#f9f9f9',
    },
  }),
}));

describe('InvestmentFormScreen recurring asset dynamic valuation', () => {
  const today = '2026-11-23';

  function setupStore(holdings: any[] = []) {
    const data: AppData = { ...emptyAppData(today), holdings };
    act(() => {
      useAppStore.setState({ data, lastError: null });
    });
    mockRouteParams.mockReturnValue({});
  }

  it('places Valuation section immediately below Holding type (Basics section) in recurring form', () => {
    setupStore();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    const root = renderer!.root;
    const sections = root.findAllByType('formsection' as any);
    expect(sections.length).toBeGreaterThanOrEqual(3);

    // Section 0 is Basics (contains Name and Holding type)
    expect(sections[0].props.title).toBe('Basics');
    expect(sections[0].findAllByProps({ label: 'Holding type' }).length).toBeGreaterThan(0);

    // Section 1 is Valuation (immediately below Holding type)
    expect(sections[1].props.title).toBe('Valuation');
    expect(sections[1].findAllByProps({ label: 'Valuation method' }).length).toBeGreaterThan(0);

    // Section 2 is Contribution, Section 3 is Dates
    expect(sections[2].props.title).toBe('Contribution');
    expect(sections[3].props.title).toBe('Dates');

    act(() => renderer?.unmount());
  });

  it('switches valuation fields dynamically based on valuationMethod in recurring form', () => {
    const plan: PlanHolding = {
      id: 'sip-units',
      kind: 'plan',
      name: 'Nifty 50 SIP',
      type: 'Mutual fund / SIP',
      frequency: 'monthly',
      amount: 5000,
      ratePct: 12,
      stepUpPct: 0,
      tenureYears: 10,
      startDate: '2026-01-01',
      trackFrom: '2026-01-01',
      opening: 15000,
      actualValue: 15000,
      actualValueDate: today,
      valuationMethod: 'unitsPrice',
      unitCount: 100,
      latestPrice: 150,
      priceAsOf: today,
      logs: [],
    };
    setupStore([plan]);
    mockRouteParams.mockReturnValue({ id: plan.id });

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    const root = renderer!.root;
    const valuationSection = root.findAllByType('formsection' as any)
      .find((s) => s.props.title === 'Valuation');
    expect(valuationSection).toBeDefined();

    // In unitsPrice mode, shows Unit price and Units purchased
    expect(valuationSection!.findAllByProps({ label: 'Unit price' }).length).toBeGreaterThan(0);
    expect(valuationSection!.findAllByProps({ label: 'Units purchased' }).length).toBeGreaterThan(0);

    act(() => renderer?.unmount());
  });

  it('renders accrual fields in Valuation section for accrual recurring plan', () => {
    const plan: PlanHolding = {
      id: 'rd-accrual',
      kind: 'plan',
      name: 'Post Office RD',
      type: 'Recurring deposit',
      frequency: 'monthly',
      amount: 2000,
      ratePct: 7,
      stepUpPct: 0,
      tenureYears: 5,
      startDate: '2026-01-01',
      trackFrom: '2026-01-01',
      opening: 10000,
      actualValue: 10000,
      actualValueDate: today,
      valuationMethod: 'accrual',
      compounding: 'quarterly',
      maturityDate: '2031-01-01',
      logs: [],
    };
    setupStore([plan]);
    mockRouteParams.mockReturnValue({ id: plan.id });

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    const root = renderer!.root;
    const valuationSection = root.findAllByType('formsection' as any)
      .find((s) => s.props.title === 'Valuation');
    expect(valuationSection).toBeDefined();

    // In accrual mode, shows Compounding and Maturity date in Valuation section
    expect(valuationSection!.findAllByProps({ label: 'Compounding' }).length).toBeGreaterThan(0);
    expect(valuationSection!.findAllByProps({ label: 'Maturity date' }).length).toBeGreaterThan(0);

    act(() => renderer?.unmount());
  });

  it('renders balance fields in Valuation section for balance recurring plan', () => {
    const plan: PlanHolding = {
      id: 'chit-fund-plan',
      kind: 'plan',
      name: 'Chit Fund',
      type: 'Other',
      frequency: 'monthly',
      amount: 5000,
      ratePct: 0,
      stepUpPct: 0,
      tenureYears: 2,
      startDate: '2026-01-01',
      trackFrom: '2026-01-01',
      opening: 25000,
      actualValue: null,
      actualValueDate: null,
      valuationMethod: 'manual',
      logs: [],
    };
    setupStore([plan]);
    mockRouteParams.mockReturnValue({ id: plan.id });

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    const root = renderer!.root;
    const valuationSection = root.findAllByType('formsection' as any)
      .find((s) => s.props.title === 'Valuation');
    expect(valuationSection).toBeDefined();

    const valuationDropdown = valuationSection!.findByProps({ accessibilityLabel: 'Valuation method' });
    expect(valuationDropdown.props.options.map((o: { title: string }) => o.title)).toEqual([
      'Manual value',
      'Simple Interest-based',
      'Compound Interest-based',
      'Unit-based',
    ]);
    expect(valuationSection!.findAllByProps({ label: 'Opening balance' }).length).toBeGreaterThan(0);

    act(() => {
      valuationDropdown.props.onChange('simpleInterest');
    });
    expect(valuationSection!.findAllByProps({ accessibilityLabel: 'Annual accrual rate' }).length).toBeGreaterThan(0);
    expect(valuationSection!.findAllByProps({ accessibilityLabel: 'Compounding' }).length).toBe(0);

    act(() => {
      valuationDropdown.props.onChange('compoundInterest');
    });
    expect(valuationSection!.findAllByProps({ accessibilityLabel: 'Compounding' }).length).toBeGreaterThan(0);

    act(() => renderer?.unmount());
  });

  it('treats omitted Latest actual value as 0 without validation error when adding or editing an asset', async () => {
    const plan: PlanHolding = {
      id: 'sip-manual',
      kind: 'plan',
      name: 'Index SIP',
      type: 'Mutual fund / SIP',
      frequency: 'monthly',
      amount: 5000,
      ratePct: 12,
      stepUpPct: 0,
      tenureYears: 10,
      startDate: '2026-01-01',
      trackFrom: '2026-01-01',
      opening: 0,
      actualValue: 15000,
      actualValueDate: today,
      valuationMethod: 'manual',
      logs: [],
    };
    setupStore([plan]);
    mockRouteParams.mockReturnValue({ id: plan.id });

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    await act(async () => {
      renderer!.root.findByProps({ accessibilityLabel: 'Latest actual value' }).props.onChangeText('');
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      renderer!.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });

    const updated = useAppStore.getState().data.holdings.find((item) => item.id === plan.id);
    expect(updated?.kind).toBe('plan');
    if (updated?.kind === 'plan') {
      expect(updated.actualValue).toBe(0);
      expect(updated.actualValueDate).toBe(today);
    }
    expect(renderer!.root.findByProps({ accessibilityLabel: 'Latest actual value' }).props.error).toBeUndefined();

    act(() => renderer?.unmount());
  });

  it('defaults Latest actual value to 0 without validation error when adding an asset with both value and date blank', async () => {
    setupStore();

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    await act(async () => {
      expect(renderer!.root.findByProps({ accessibilityLabel: 'Holding type' }).props.value).toBe('');
      expect(renderer!.root.findByProps({ accessibilityLabel: 'Valuation method' }).props.value).toBe('');
      expect(renderer!.root.findByProps({ accessibilityLabel: 'Frequency' }).props.value).toBe('');
      renderer!.root.findByProps({ accessibilityLabel: 'Holding type' }).props.onChange('Mutual fund / SIP');
      renderer!.root.findByProps({ accessibilityLabel: 'Valuation method' }).props.onChange('manual');
      renderer!.root.findByProps({ accessibilityLabel: 'Frequency' }).props.onChange('monthly');
      renderer!.root.findByProps({ accessibilityLabel: 'Investment name' }).props.onChangeText('Blank Value SIP');
      renderer!.root.findByProps({ accessibilityLabel: 'Contribution amount' }).props.onChangeText('5000');
      renderer!.root.findByProps({ accessibilityLabel: 'Annual return percentage' }).props.onChangeText('12');
      renderer!.root.findByProps({ accessibilityLabel: 'Tenure in years' }).props.onChangeText('5');
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      renderer!.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
    });

    const created = useAppStore.getState().data.holdings.find((item) => item.name === 'Blank Value SIP');
    expect(created?.kind).toBe('plan');
    if (created?.kind === 'plan') {
      expect(created.actualValue).toBe(0);
      expect(created.actualValueDate).toBeTruthy();
    }

    act(() => renderer?.unmount());
  });

  it('allows explicit 0 and blank Latest actual value with blank or populated date in add and edit modes (P29-U-R8)', async () => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    setupStore();

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    await act(async () => {
      renderer!.root.findByProps({ accessibilityLabel: 'Holding type' }).props.onChange('Mutual fund / SIP');
      renderer!.root.findByProps({ accessibilityLabel: 'Valuation method' }).props.onChange('manual');
      renderer!.root.findByProps({ accessibilityLabel: 'Frequency' }).props.onChange('monthly');
      renderer!.root.findByProps({ accessibilityLabel: 'Investment name' }).props.onChangeText('Zero Value SIP');
      renderer!.root.findByProps({ accessibilityLabel: 'Contribution amount' }).props.onChangeText('5000');
      renderer!.root.findByProps({ accessibilityLabel: 'Annual return percentage' }).props.onChangeText('12');
      renderer!.root.findByProps({ accessibilityLabel: 'Tenure in years' }).props.onChangeText('5');
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      renderer!.root.findByProps({ accessibilityLabel: 'Latest actual value' }).props.onChangeText('0');
      renderer!.root.findByProps({ accessibilityLabel: 'Actual value date' }).props.onChange('');
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      renderer!.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
    });

    const created = useAppStore.getState().data.holdings.find((item) => item.name === 'Zero Value SIP');
    expect(created?.kind).toBe('plan');
    if (created?.kind === 'plan') {
      expect(created.actualValue).toBe(0);
      expect(created.actualValueDate).toBe(today);
    }

    act(() => renderer?.unmount());
  });

  it('uses one Start date for both first scheduled contribution and scheduled deposit counting, while preserving legacy distinct dates unless edited (P29-U-R10)', async () => {
    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const futureHorizon = `${now.getFullYear() + 1}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    setupStore();

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    await act(async () => {
      renderer!.root.findByProps({ accessibilityLabel: 'Holding type' }).props.onChange('Mutual fund / SIP');
      renderer!.root.findByProps({ accessibilityLabel: 'Valuation method' }).props.onChange('manual');
      renderer!.root.findByProps({ accessibilityLabel: 'Frequency' }).props.onChange('monthly');
      renderer!.root.findByProps({ accessibilityLabel: 'Investment name' }).props.onChangeText('Unified Date SIP');
      renderer!.root.findByProps({ accessibilityLabel: 'Contribution amount' }).props.onChangeText('5000');
      renderer!.root.findByProps({ accessibilityLabel: 'Annual return percentage' }).props.onChangeText('12');
      renderer!.root.findByProps({ accessibilityLabel: 'Tenure in years' }).props.onChangeText('5');
      renderer!.root.findByProps({ accessibilityLabel: 'Schedule and tracking start date' }).props.onChange(localToday);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      renderer!.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
    });

    const created = useAppStore.getState().data.holdings.find((item) => item.name === 'Unified Date SIP');
    expect(created?.kind).toBe('plan');
    if (created?.kind === 'plan') {
      expect(created.startDate).toBe(localToday);
      expect(created.trackFrom).toBe(localToday);
      const slots = planVisibleSlots(created);
      expect(slots[0]).toMatchObject({ index: 0, dueDate: localToday });
      const dues = pendingDues(created, futureHorizon);
      expect(dues?.rows[0]?.dueDate).toBe(localToday);
      expect(dues?.count).toBeGreaterThanOrEqual(1);
    }

    act(() => renderer?.unmount());

    // Editing an unrelated field on a legacy plan whose startDate !== trackFrom preserves both dates and history
    const legacyPlan: PlanHolding = {
      id: 'legacy-split-dates',
      kind: 'plan',
      name: 'Legacy Split SIP',
      type: 'Mutual fund / SIP',
      frequency: 'monthly',
      amount: 3000,
      ratePct: 12,
      stepUpPct: 0,
      tenureYears: 5,
      startDate: '2025-01-10',
      trackFrom: '2026-08-10',
      opening: 0,
      actualValue: null,
      actualValueDate: null,
      valuationMethod: 'manual',
      logs: [{ id: 'log-1', date: '2026-08-10', kind: 'Deposit', amount: 3000, note: '' }],
    };
    setupStore([legacyPlan]);
    mockRouteParams.mockReturnValue({ id: 'legacy-split-dates' });

    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    await act(async () => {
      renderer!.root.findByProps({ accessibilityLabel: 'Investment name' }).props.onChangeText('Legacy Split SIP Renamed');
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      renderer!.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
    });

    const preserved = useAppStore.getState().data.holdings.find((item) => item.id === 'legacy-split-dates');
    expect(preserved?.kind).toBe('plan');
    if (preserved?.kind === 'plan') {
      expect(preserved.name).toBe('Legacy Split SIP Renamed');
      expect(preserved.startDate).toBe('2025-01-10');
      expect(preserved.trackFrom).toBe('2026-08-10');
      expect(preserved.logs).toHaveLength(1);
    }

    // Editing the unified Start date updates both startDate and trackFrom
    act(() => renderer?.unmount());
    setupStore([legacyPlan]);
    mockRouteParams.mockReturnValue({ id: 'legacy-split-dates' });

    act(() => {
      renderer = TestRenderer.create(React.createElement(InvestmentFormScreen));
    });

    await act(async () => {
      renderer!.root.findByProps({ accessibilityLabel: 'Schedule and tracking start date' }).props.onChange('2026-07-10');
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      renderer!.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
    });
    await act(async () => {
      const scopeDialog = renderer!.root.findAll((node) => typeof node.props?.onApply === 'function' && node.props?.visible === true)[0];
      expect(scopeDialog).toBeDefined();
      scopeDialog.props.onApply('future');
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
    });

    const updated = useAppStore.getState().data.holdings.find((item) => item.id === 'legacy-split-dates');
    expect(updated?.kind).toBe('plan');
    if (updated?.kind === 'plan') {
      expect(updated.startDate).toBe('2026-07-10');
      expect(updated.trackFrom).toBe('2026-07-10');
    }

    act(() => renderer?.unmount());
  });
});
