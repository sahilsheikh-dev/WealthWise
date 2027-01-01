import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import BudgetIncomeFormScreen from '../../../app/budget-income-form';
import BudgetItemFormScreen from '../../../app/budget-item-form';
import EfBucketFormScreen from '../../../app/ef-bucket-form';
import InvestmentFormScreen from '../../../app/investment-form';
import LiabilityFormScreen from '../../../app/liability-form';
import LiabilityPaymentFormScreen from '../../../app/liability-payment-form';
import PolicyFormScreen from '../../../app/policy-form';
import TransactionFormScreen from '../../../app/transaction-form';
import { useAppStore } from '../../data/store';
import { mockAppData } from '../../mock/data';

const mockBack = jest.fn();
const mockParams = jest.fn((): Record<string, string | undefined> => ({}));

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => ({
    colors: {
      text1: '#000',
      text2: '#666',
      surface: '#fff',
      surface2: '#f4f4f5',
      border: '#e4e4e7',
      accent: '#4f46e5',
      ok: '#16a34a',
      warn: '#d97706',
      err: '#dc2626',
      bg: '#fff',
    },
    scheme: 'light',
    themeId: 'light',
  }),
}));

jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => mockParams(),
}));

jest.mock('../../components/form/FormScreen', () => ({
  FormScreen: ({ children, saveAction, footer, ...props }: any) => {
    const R = require('react');
    return R.createElement('formscreen', { ...props, saveAction, footer }, children, footer);
  },
}));

jest.mock('../../components/form/FormSection', () => ({
  FormSection: ({ children, ...props }: any) => require('react').createElement('formsection', props, children),
}));

jest.mock('../../components/form/FieldTitle', () => ({
  FieldTitle: ({ children, ...props }: any) => require('react').createElement('fieldtitle', props, children),
}));

jest.mock('../../components/form/TextField', () => ({
  TextField: (props: any) => require('react').createElement('textfield', props),
}));

jest.mock('../../components/form/MoneyField', () => ({
  MoneyField: (props: any) => require('react').createElement('moneyfield', props),
}));

jest.mock('../../components/form/PercentField', () => ({
  PercentField: (props: any) => require('react').createElement('percentfield', props),
}));

jest.mock('../../components/form/IntegerField', () => ({
  IntegerField: (props: any) => require('react').createElement('integerfield', props),
}));

jest.mock('../../components/form/DateField', () => ({
  DateField: (props: any) => require('react').createElement('datefield', props),
}));

jest.mock('../../components/OptionalDateField', () => ({
  OptionalDateField: (props: any) => require('react').createElement('optionaldatefield', props),
}));

jest.mock('../../components/form/SegmentedControl', () => ({
  SegmentedControl: (props: any) => require('react').createElement('segmentedcontrol', props),
}));

jest.mock('../../components/form/SwitchRow', () => ({
  SwitchRow: (props: any) => require('react').createElement('switchrow', props),
}));

jest.mock('../../components/form/ReadOnlyRow', () => ({
  ReadOnlyRow: (props: any) => require('react').createElement('readonlyrow', props),
}));

jest.mock('../../components/form/FormErrorBanner', () => ({
  FormErrorBanner: (props: any) => require('react').createElement('formerrorbanner', props),
}));

jest.mock('../../components/form/HelperText', () => ({
  HelperText: ({ children, ...props }: any) => require('react').createElement('helpertext', props, children),
}));

jest.mock('../../components/Dropdown', () => ({
  Dropdown: (props: any) => require('react').createElement('dropdown', props),
}));

jest.mock('../../components/ui', () => ({
  AppText: ({ children, ...props }: any) => require('react').createElement('apptext', props, children),
  Button: (props: any) => require('react').createElement('button', props),
  Chip: (props: any) => require('react').createElement('chip', props),
  EmptyState: (props: any) => require('react').createElement('emptystate', props),
}));

jest.mock('../../components/ApplyScopeDialog', () => ({
  ApplyScopeDialog: () => null,
}));

function render(element: React.ReactElement) {
  let renderer: TestRenderer.ReactTestRenderer | undefined;
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return renderer!;
}

describe('P18-R20 create-flow dropdown defaults and edit-flow preservation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams.mockReturnValue({});
    useAppStore.setState({
      data: mockAppData,
      hydrated: true,
      lastError: null,
      storageWarning: null,
    });
  });

  it('starts every create-flow dropdown empty and surfaces required-field errors on submit', async () => {
    // PolicyFormScreen (create)
    const policyForm = render(React.createElement(PolicyFormScreen));
    expect(policyForm.root.findByProps({ accessibilityLabel: 'Policy type' }).props.value).toBe('');
    expect(policyForm.root.findByProps({ accessibilityLabel: 'Premium frequency' }).props.value).toBe('');
    await act(async () => {
      await policyForm.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(policyForm.root.findByProps({ accessibilityLabel: 'Policy type' }).props.error).toBe('Choose a policy type.');
    expect(policyForm.root.findByProps({ accessibilityLabel: 'Premium frequency' }).props.error).toBe('Choose a premium frequency.');
    act(() => policyForm.unmount());

    // EfBucketFormScreen (create)
    const efBucketForm = render(React.createElement(EfBucketFormScreen));
    expect(efBucketForm.root.findByProps({ accessibilityLabel: 'Allocation item access speed' }).props.value).toBe('');
    await act(async () => {
      await efBucketForm.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(efBucketForm.root.findByProps({ accessibilityLabel: 'Allocation item access speed' }).props.error).toBe('Choose an access speed.');
    act(() => efBucketForm.unmount());

    // BudgetIncomeFormScreen (create)
    mockParams.mockReturnValue({ month: '2026-10' });
    const incomeForm = render(React.createElement(BudgetIncomeFormScreen));
    expect(incomeForm.root.findByProps({ accessibilityLabel: 'Income frequency' }).props.value).toBe('');
    expect(incomeForm.root.findByProps({ accessibilityLabel: 'Income start month' }).props.value).toBe('');
    await act(async () => {
      await incomeForm.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(incomeForm.root.findByProps({ accessibilityLabel: 'Income frequency' }).props.error).toBe('Choose a frequency.');
    expect(incomeForm.root.findByProps({ accessibilityLabel: 'Income start month' }).props.error).toBe('Enter a first due month as YYYY-MM.');
    act(() => incomeForm.unmount());

    // BudgetItemFormScreen (create): frequency & start month required, optional holdingId remains blank
    mockParams.mockReturnValue({ month: '2026-10', sectionId: 'survival' });
    const itemForm = render(React.createElement(BudgetItemFormScreen));
    expect(itemForm.root.findByProps({ accessibilityLabel: 'Budget item frequency' }).props.value).toBe('');
    expect(itemForm.root.findByProps({ accessibilityLabel: 'Budget item start month' }).props.value).toBe('');
    await act(async () => {
      await itemForm.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(itemForm.root.findByProps({ accessibilityLabel: 'Budget item frequency' }).props.error).toBe('Choose a frequency.');
    expect(itemForm.root.findByProps({ accessibilityLabel: 'Budget item start month' }).props.error).toBe('Choose the first due month.');
    act(() => itemForm.unmount());

    // InvestmentFormScreen (create recurring & one-time)
    mockParams.mockReturnValue({});
    const investmentForm = render(React.createElement(InvestmentFormScreen));
    expect(investmentForm.root.findByProps({ accessibilityLabel: 'Holding type' }).props.value).toBe('');
    expect(investmentForm.root.findByProps({ accessibilityLabel: 'Valuation method' }).props.value).toBe('');
    expect(investmentForm.root.findByProps({ accessibilityLabel: 'Frequency' }).props.value).toBe('');
    await act(async () => {
      await investmentForm.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(investmentForm.root.findByProps({ accessibilityLabel: 'Holding type' }).props.error).toBe('Choose a holding type.');
    expect(investmentForm.root.findByProps({ accessibilityLabel: 'Valuation method' }).props.error).toBe('Choose a valuation method.');
    expect(investmentForm.root.findByProps({ accessibilityLabel: 'Frequency' }).props.error).toBe('Choose a frequency.');
    act(() => investmentForm.unmount());

    // LiabilityFormScreen (create)
    const liabilityForm = render(React.createElement(LiabilityFormScreen));
    expect(liabilityForm.root.findByProps({ accessibilityLabel: 'Liability type' }).props.value).toBe('');
    await act(async () => {
      await liabilityForm.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(liabilityForm.root.findByProps({ accessibilityLabel: 'Liability type' }).props.error).toBe('Choose a liability type.');
    act(() => liabilityForm.unmount());

    // LiabilityPaymentFormScreen (create on recurring liability)
    mockParams.mockReturnValue({ liabilityId: 'liability-bank' });
    const paymentForm = render(React.createElement(LiabilityPaymentFormScreen));
    expect(paymentForm.root.findByProps({ accessibilityLabel: 'Payment type' }).props.value).toBe('');
    await act(async () => {
      await paymentForm.root.findByType('formscreen' as any).props.saveAction.onPress();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(paymentForm.root.findByProps({ accessibilityLabel: 'Payment type' }).props.error).toBe('Choose a payment type.');
    act(() => paymentForm.unmount());

    // TransactionFormScreen (create)
    mockParams.mockReturnValue({});
    const txForm = render(React.createElement(TransactionFormScreen));
    expect(txForm.root.findByProps({ accessibilityLabel: 'Category' }).props.value).toBe('');
    act(() => txForm.unmount());
  });

  it('keeps saved dropdown values populated in edit flows', () => {
    const existingPolicy = mockAppData.policies[0]!;
    mockParams.mockReturnValue({ id: existingPolicy.id });
    const policyEdit = render(React.createElement(PolicyFormScreen));
    expect(policyEdit.root.findByProps({ accessibilityLabel: 'Policy type' }).props.value).toBe(existingPolicy.kind);
    expect(policyEdit.root.findByProps({ accessibilityLabel: 'Premium frequency' }).props.value).toBe(existingPolicy.frequency);
    act(() => policyEdit.unmount());

    const existingPlan = mockAppData.holdings.find((h) => h.kind === 'plan')!;
    mockParams.mockReturnValue({ id: existingPlan.id });
    const planEdit = render(React.createElement(InvestmentFormScreen));
    expect(planEdit.root.findByProps({ accessibilityLabel: 'Holding type' }).props.value).toBe(existingPlan.type);
    if (existingPlan.kind === 'plan') {
      expect(planEdit.root.findByProps({ accessibilityLabel: 'Frequency' }).props.value).toBe(existingPlan.frequency);
    }
    act(() => planEdit.unmount());

    const existingLiability = mockAppData.liabilities[0]!;
    mockParams.mockReturnValue({ id: existingLiability.id });
    const liabilityEdit = render(React.createElement(LiabilityFormScreen));
    expect(liabilityEdit.root.findByProps({ accessibilityLabel: 'Liability type' }).props.value).toBe(existingLiability.type);
    act(() => liabilityEdit.unmount());

    const existingTx = mockAppData.transactions[0]!;
    mockParams.mockReturnValue({ id: existingTx.id });
    const txEdit = render(React.createElement(TransactionFormScreen));
    expect(txEdit.root.findByProps({ accessibilityLabel: 'Category' }).props.value).toBe(existingTx.category);
    act(() => txEdit.unmount());
  });
});
