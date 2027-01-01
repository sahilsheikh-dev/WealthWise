import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import TransactionFormScreen from '../../../app/transaction-form';
import { mockAppData } from '../../mock/data';
import { addPolicyPayment } from '../../domain/dues';
import { addInstrumentTransaction } from '../../domain/instruments';
import { filterTransactions, transactionCategoryLabel } from '../../domain/transactions';
import { budgetMonthView } from '../../domain/budget';
import { emptyAppData } from '../../domain/actions';
import type { Holding, Policy, Transaction } from '../../domain/types';
import { budgetPlanFromLines, monthBudgetFromLines } from '../../testFixtures/budget';

const mockData = { ...mockAppData, transactions: [] as Transaction[] };
const mockState = { data: mockData, lastError: null as string | null };
let mockParams: {
  id?: string;
  type?: string;
  category?: string;
  amount?: string;
  date?: string;
  note?: string;
  shareImageOnly?: string;
  shareImageUri?: string;
  shareImageError?: string;
} = {};
const mockPush = jest.fn();
const mockBack = jest.fn();
let instrumentIdSequence = 0;
let policyPaymentIdSequence = 0;
const mockSetTxMonth = jest.fn();
const mockSetLastCreatedInstrumentId = jest.fn();
const mockAddTransaction = jest.fn((input: Omit<Transaction, 'id'>) => {
  mockData.transactions.push({ ...input, id: 'new-transaction' });
});
const mockAddInstrumentTransaction = jest.fn((input: {
  kind: 'deposit' | 'withdrawal';
  instrumentId: string;
  amount: number;
  date: string;
  note: string;
}) => {
  const updated = addInstrumentTransaction(mockData, input, () => `new-${++instrumentIdSequence}`, '2026-10-13');
  Object.assign(mockData, updated);
});
const mockAddPolicyPayment = jest.fn((policyId: string, payment: Omit<Policy['payments'][number], 'id'>) => {
  const updated = addPolicyPayment(
    mockData,
    { policyId, payment },
    () => `new-policy-payment-${++policyPaymentIdSequence}`,
  );
  Object.assign(mockData, updated.data);
});
const mockUpdateTransaction = jest.fn((id: string, input: Partial<Transaction>) => {
  const index = mockData.transactions.findIndex((transaction) => transaction.id === id);
  const transaction = mockData.transactions[index];
  if (index >= 0 && transaction) mockData.transactions[index] = { ...transaction, ...input };
});
const mockDeleteTransaction = jest.fn((id: string) => {
  mockData.transactions = mockData.transactions.filter((transaction) => transaction.id !== id);
});
const mockActions = {
  addTransaction: (...args: Parameters<typeof mockAddTransaction>) => mockAddTransaction(...args),
  addInstrumentTransaction: (...args: Parameters<typeof mockAddInstrumentTransaction>) =>
    mockAddInstrumentTransaction(...args),
  addPolicyPayment: (...args: Parameters<typeof mockAddPolicyPayment>) => mockAddPolicyPayment(...args),
  updateTransaction: (...args: Parameters<typeof mockUpdateTransaction>) => mockUpdateTransaction(...args),
  deleteTransaction: (...args: Parameters<typeof mockDeleteTransaction>) => mockDeleteTransaction(...args),
};
const mockUIState = {
  setTxMonth: mockSetTxMonth,
  lastCreatedInstrumentId: null as string | null,
  setLastCreatedInstrumentId: mockSetLastCreatedInstrumentId,
};

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: (...args: unknown[]) => mockBack(...args),
  },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../../data/store', () => {
  const useAppStore = (selector: (state: typeof mockState) => unknown) => selector(mockState);
  Object.assign(useAppStore, { getState: () => mockState });
  return {
    useAppStore,
    metaStore: { getMeta: async () => ({}), updateSortSpec: async () => ({}) },
  };
});
jest.mock('../../data/uiStore', () => ({
  useUIStore: (selector: (state: typeof mockUIState) => unknown) => selector(mockUIState),
}));
jest.mock('../../data/useAppData', () => ({
  useAppActions: () => mockActions,
}));
jest.mock('../../lib/clock', () => ({ todayISO: () => '2026-10-13' }));
jest.mock('../../lib/confirm', () => ({ confirmAsync: jest.fn() }));
jest.mock('../../components/ScreenErrorBoundary', () => ({ ScreenErrorBoundary: () => null }));
jest.mock('../../components/form/FormScreen', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    FormScreen: ({ children, footer, saveAction }: React.PropsWithChildren<{
      footer: React.ReactNode;
      saveAction?: { label: string; disabled?: boolean; onPress: () => void };
    }>) =>
      ReactModule.createElement(
        'form',
        null,
        children,
        saveAction
          ? ReactModule.createElement('button', {
            label: 'Save',
            accessibilityLabel: saveAction.label,
            disabled: saveAction.disabled,
            onPress: saveAction.onPress,
          })
          : null,
        footer,
      ),
  };
});
jest.mock('../../components/Dropdown', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    Dropdown: (props: Record<string, unknown>) =>
      ReactModule.createElement('dropdown', props),
  };
});
jest.mock('../../components/form/DateField', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    DateField: (props: Record<string, unknown>) => ReactModule.createElement('datefield', props),
  };
});
jest.mock('../../components/form/FormErrorBanner', () => ({ FormErrorBanner: () => null }));
jest.mock('../../components/form/MoneyField', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    MoneyField: (props: Record<string, unknown>) => ReactModule.createElement('moneyfield', props),
  };
});
jest.mock('../../components/form/ReadOnlyRow', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    ReadOnlyRow: (props: Record<string, unknown>) => ReactModule.createElement('readonly', props),
  };
});
jest.mock('../../components/form/SegmentedControl', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    SegmentedControl: (props: Record<string, unknown>) => ReactModule.createElement('segmented', props),
  };
});
jest.mock('../../components/form/SwitchRow', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    SwitchRow: (props: Record<string, unknown>) => ReactModule.createElement('switchrow', props),
  };
});
jest.mock('../../components/form/TextField', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    TextField: (props: Record<string, unknown>) => ReactModule.createElement('textfield', props),
  };
});
jest.mock('../../components/ui', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    AppText: ({ children }: React.PropsWithChildren) => ReactModule.createElement('text', null, children),
    Button: (props: Record<string, unknown>) => ReactModule.createElement('button', props),
    EmptyState: () => null,
  };
});
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => ({
    colors: {
      bg: 'white',
      border: 'gray',
      err: 'red',
      surface: 'white',
      text1: 'black',
      text2: 'gray',
      text3: 'darkgray',
    },
  }),
}));
jest.mock('react-native', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    StyleSheet: { create: (styles: object) => styles, hairlineWidth: 1 },
    View: ({ children }: React.PropsWithChildren) => ReactModule.createElement('view', null, children),
    Image: (props: Record<string, unknown>) => ReactModule.createElement('image', props),
  };
});

describe('transaction add form', () => {
  beforeEach(() => {
    mockParams = {};
    instrumentIdSequence = 0;
    policyPaymentIdSequence = 0;
    mockData.transactions.length = 0;
    mockData.holdings = [...mockAppData.holdings];
    mockData.policies = [...mockAppData.policies];
    mockData.monthBudgets = mockAppData.monthBudgets;
    mockState.lastError = null;
    mockPush.mockClear();
    mockBack.mockClear();
    mockSetTxMonth.mockClear();
    mockSetLastCreatedInstrumentId.mockClear();
    mockAddTransaction.mockClear();
    mockAddInstrumentTransaction.mockClear();
    mockAddPolicyPayment.mockClear();
    mockUpdateTransaction.mockClear();
  });

  it('keeps an unlinked investment category neutral and blocks saving until a holding is selected', async () => {
    mockParams = { type: 'invest' };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => { renderer = TestRenderer.create(<TransactionFormScreen />); });
    if (!renderer) throw new Error('Transaction form renderer was not created.');

    expect(renderer.root.findAll((node) => String(node.type) === 'readonly')
      .some((node) => node.props.label === 'Category' && node.props.value === 'Choose an investment')).toBe(true);

    await act(async () => {
      renderer?.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockAddInstrumentTransaction).not.toHaveBeenCalled();
    expect(renderer.root.findByProps({ label: 'Save' }).props.disabled).toBe(true);
    expect(renderer.root.findAll((node) => String(node.type) === 'dropdown')
      .find((node) => node.props.label === 'Invest in')?.props.error).toBe('Choose where this is invested');
  });

  it('shows Budget section context and supports a Custom expense category', async () => {
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => { renderer = TestRenderer.create(<TransactionFormScreen />); });
    if (!renderer) throw new Error('Transaction form renderer was not created.');

    const category = renderer.root.findAll((node) => String(node.type) === 'dropdown')
      .find((node) => node.props.label === 'Category');
    if (!category) throw new Error('Expense category selector was not rendered.');
    const options = category.props.options as { value: string; group?: string }[];
    expect(options).toContainEqual({ value: '__custom-expense-category__', title: 'Custom' });
    expect(options.find((option) => option.value === 'Festival')?.group).toBe('Festival, Donations, Culture');

    await act(async () => category.props.onChange('Festival'));
    expect(renderer.root.findAll((node) => String(node.type) === 'readonly')
      .some((node) => node.props.label === 'Budget section'
        && node.props.value === 'Festival, Donations, Culture')).toBe(true);

    const updatedCategory = renderer.root.findAll((node) => String(node.type) === 'dropdown')
      .find((node) => node.props.label === 'Category');
    await act(async () => updatedCategory?.props.onChange('__custom-expense-category__'));
    const customCategory = renderer.root.findAll((node) => String(node.type) === 'textfield')
      .find((node) => node.props.label === 'Custom category');
    if (!customCategory) throw new Error('Custom category input was not rendered.');
    await act(async () => customCategory.props.onChangeText('Vet visit'));
    const amount = renderer.root.findAll((node) => String(node.type) === 'moneyfield')[0];
    if (!amount) throw new Error('Amount input was not rendered.');
    await act(async () => amount.props.onChangeText('75'));
    await act(async () => {
      renderer?.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockAddTransaction).toHaveBeenCalledWith(expect.objectContaining({
      type: 'expense', category: 'Vet visit', amount: 75,
    }));
  });

  it('preserves an existing transaction category after its Budget item is deleted', async () => {
    mockData.transactions = [{
      id: 'old-party', type: 'expense', amount: 80, category: 'Party', note: '', date: '2026-10-10',
    }];
    mockData.monthBudgets = (mockAppData.monthBudgets ?? []).map((budget) => ({
      ...budget,
      items: budget.items.filter((item) => item.name !== 'Party'),
    }));
    mockParams = { id: 'old-party' };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => { renderer = TestRenderer.create(<TransactionFormScreen />); });
    if (!renderer) throw new Error('Transaction form renderer was not created.');

    const category = renderer.root.findAll((node) => String(node.type) === 'dropdown')
      .find((node) => node.props.label === 'Category');
    expect(category?.props.value).toBe('Party');
    await act(async () => {
      renderer?.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockUpdateTransaction).toHaveBeenCalledWith('old-party', expect.objectContaining({ category: 'Party' }));
  });

  it.each([
    ['expense', 'expense'],
    ['income', 'income'],
    ['invest', 'invest'],
  ] as const)('saves a new %s transaction', async (type, expectedType) => {
    mockParams = { type };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(<TransactionFormScreen />);
    });
    if (!renderer) throw new Error('Transaction form renderer was not created.');

    const typeControl = renderer.root.findAll((node) => String(node.type) === 'segmented')[0];
    expect(typeControl?.props.options.map((option: { value: string }) => option.value))
      .toEqual(['expense', 'income', 'invest']);
    const amount = renderer.root.findAll((node) => String(node.type) === 'moneyfield')[0];
    if (!amount) throw new Error('Amount input was not rendered.');
    expect(renderer.root.findAll((node) => String(node.type) === 'text')
      .some((node) => node.props.children === 'Amount')).toBe(true);
    expect(renderer.root.findAll((node) => String(node.type) === 'datefield')[0]?.props.label).toBe('Date');
    await act(async () => {
      amount.props.onChangeText('1500');
    });
    if (type === 'invest') {
      const investment = renderer.root.findAll((node) =>
        String(node.type) === 'dropdown' && node.props.label === 'Invest in',
      )[0];
      if (!investment) throw new Error('Investment selector was not rendered.');
      const instrumentId = investment.props.options.find((option: { value: string }) =>
        option.value !== '__create-investment__' && option.value !== '__no-investment__',
      )?.value;
      if (typeof instrumentId !== 'string') throw new Error('No investment choice was rendered.');
      await act(async () => {
        investment.props.onChange(instrumentId);
      });
    } else {
      const category = renderer.root.findAll((node) =>
        String(node.type) === 'dropdown' && node.props.label === 'Category',
      )[0];
      if (!category) throw new Error('Category selector was not rendered.');
      expect(category.props.value).toBe('');
      const firstCategory = category.props.options[0]?.value;
      if (typeof firstCategory !== 'string') throw new Error('No category choice was rendered.');
      await act(async () => {
        category.props.onChange(firstCategory);
      });
    }

    await act(async () => {
      renderer?.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    if (type === 'invest') {
      expect(mockAddInstrumentTransaction).toHaveBeenCalledWith(expect.objectContaining({
        kind: 'deposit',
        amount: 1_500,
      }));
    } else {
      expect(mockAddTransaction).toHaveBeenCalledWith(expect.objectContaining({
        type: expectedType,
        amount: 1_500,
      }));
    }
    expect(mockData.transactions.at(-1)?.type).toBe(expectedType);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('keeps the validation summary and disables the header save action after an invalid submit', async () => {
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(<TransactionFormScreen />);
    });
    if (!renderer) throw new Error('Transaction form renderer was not created.');

    await act(async () => {
      renderer?.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const footerSummary = renderer.root.findAll((node) =>
      String(node.type) === 'text' && node.children.join('').startsWith('Fix '),
    );
    expect(footerSummary).toHaveLength(1);
    expect(renderer.root.findByProps({ label: 'Save' }).props.disabled).toBe(true);
    expect(renderer.root.findByProps({ label: 'Save' }).props.accessibilityLabel).toBe('Save transaction');
    expect(renderer.root.findAllByProps({ label: 'Save' })).toHaveLength(1);
  });

  it.each(['Festival', 'Culture', 'Unexpected'] as const)('creates an expense in the %s category', async (category) => {
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(<TransactionFormScreen />);
    });
    if (!renderer) throw new Error('Transaction form renderer was not created.');
    const categoryField = renderer.root.findAll((node) => String(node.type) === 'dropdown')[0];
    if (!categoryField) throw new Error('Expense category selector was not rendered.');
    expect((categoryField.props.options as { value: string }[]).map((option) => option.value)).toContain(category);
    await act(async () => categoryField.props.onChange(category));
    const amount = renderer.root.findAll((node) => String(node.type) === 'moneyfield')[0];
    if (!amount) throw new Error('Amount input was not rendered.');
    await act(async () => amount.props.onChangeText('700'));
    await act(async () => {
      renderer?.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockAddTransaction).toHaveBeenCalledWith(expect.objectContaining({
      type: 'expense',
      category,
      amount: 700,
    }));
  });

  it('shows typed Insurance category titles and links an unambiguous premium to its policy', async () => {
    const policy: Policy = {
      id: 'health-policy',
      name: 'Health cover',
      insurer: 'Example insurer',
      kind: 'health',
      premium: 500,
      frequency: 'yearly',
      startDate: '2026-01-01',
      status: 'active',
      premiumYears: 5,
      trackFrom: '2026-01-01',
      currentValue: null,
      valueAsOf: null,
      payments: [],
    };
    mockData.policies = [policy];
    mockParams = { type: 'expense', category: 'Health premium', amount: '500', date: '2026-10-13' };

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => { renderer = TestRenderer.create(<TransactionFormScreen />); });
    if (!renderer) throw new Error('Transaction form renderer was not created.');
    const categoryField = renderer.root.findAll((node) => String(node.type) === 'dropdown')[0];
    if (!categoryField) throw new Error('Expense category selector was not rendered.');
    const options = categoryField.props.options as { value: string; title: string; group?: string }[];
    expect(options.filter((option) => option.value.includes('premium'))).toEqual([
      { value: 'Health premium', title: 'Health premium', group: 'Insurance' },
    ]);

    const linkSwitch = renderer.root.findAll((node) => String(node.type) === 'switchrow')[0];
    if (!linkSwitch) throw new Error('Policy link switch was not rendered.');
    expect(linkSwitch.props.label).toBe('Link to Health cover?');
    expect(linkSwitch.props.value).toBe(true);
    await act(async () => {
      renderer?.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockAddPolicyPayment).toHaveBeenCalledWith('health-policy', {
      date: '2026-10-13',
      amount: 500,
      note: '',
    });
    expect(mockAddTransaction).not.toHaveBeenCalled();
    expect(mockData.transactions.at(-1)).toMatchObject({
      type: 'expense',
      category: 'Health premium',
      source: { kind: 'policy-payment', parentId: 'health-policy' },
    });
  });

  it.each([
    ['Mutual fund / SIP', 'invest-mf', 'Mutual fund / SIP'],
    ['Stocks / ETF', 'invest-stocks', 'Stocks / ETF'],
    ['Fixed deposit / RD', 'invest-rd', 'Recurring deposit'],
    ['Gold / Silver', 'invest-gold', 'Gold'],
    ['Other investments', 'invest-other', 'EPFO / PF'],
  ] as const)('stores, labels and budgets invest category %s end to end', async (category, instrumentId, holdingType) => {
    if (holdingType) {
      const holding: Holding = {
        id: instrumentId,
        kind: 'manual',
        name: category,
        type: holdingType,
        invested: 1_000,
        value: 1_000,
        logs: [],
      };
      mockData.holdings = [holding];
    } else {
      mockData.holdings = [];
    }
    mockData.transactions = [];
    mockData.monthBudgets = [monthBudgetFromLines('2026-10', [{ category, planned: 2_000 }], {
      incomes: [{ id: 'income', name: 'Income', category: 'Salary', amount: 10_000 }],
    })];
    const base = emptyAppData('2026-10-01');
    mockData.efCustomBuckets = base.efCustomBuckets;
    mockData.efBucketLinks = base.efBucketLinks;
    mockData.efAllocation = base.efAllocation;
    mockData.goals = mockAppData.goals;

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(<TransactionFormScreen />);
    });
    if (!renderer) throw new Error('Transaction form renderer was not created.');
    const formRenderer = renderer;
    const typeControl = renderer.root.findAll((node) => String(node.type) === 'segmented')[0];
    if (!typeControl) throw new Error('Transaction type selector was not rendered.');
    await act(async () => typeControl.props.onChange('invest'));
    const investment = renderer.root.findAll((node) =>
      String(node.type) === 'dropdown' && node.props.label === 'Invest in',
    )[0];
    if (!investment) throw new Error('Investment selector was not rendered.');
    await act(async () => investment.props.onChange(instrumentId));
    const amount = renderer.root.findAll((node) => String(node.type) === 'moneyfield')[0];
    if (!amount) throw new Error('Amount input was not rendered.');
    await act(async () => amount.props.onChangeText('150'));
    await act(async () => {
      formRenderer.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const stored = mockData.transactions.at(-1);
    expect(stored).toMatchObject({ type: 'invest', category, amount: 150 });
    expect(stored).toBeDefined();
    if (!stored) throw new Error('Investment transaction was not stored.');
    expect(transactionCategoryLabel(stored.category, stored.type)).toBe(category);
    expect(filterTransactions(mockData.transactions, {
      month: '2026-10', type: 'invest', query: '', category,
    })).toContain(stored);
    const view = budgetMonthView(mockData, '2026-10');
    const matchingLine = view.lines.find((line) => line.category === category);
    const savingsGroup = view.unbudgetedByGroup.find((item) => item.groupId === 'savings-investments');
    expect((matchingLine?.actual ?? 0) + (savingsGroup?.amount ?? 0)).toBe(150);
  });

  it('does not offer fixed deposits for transaction-linked investment deposits', async () => {
    mockData.holdings = [{
      id: 'fixed',
      kind: 'manual',
      name: 'Fixed deposit',
      type: 'Fixed deposit',
      invested: 1_000,
      value: 1_000,
      logs: [],
    }];

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(<TransactionFormScreen />);
    });
    if (!renderer) throw new Error('Transaction form renderer was not created.');
    const typeControl = renderer.root.findAll((node) => String(node.type) === 'segmented')[0];
    if (!typeControl) throw new Error('Transaction type selector was not rendered.');
    await act(async () => typeControl.props.onChange('invest'));
    const investment = renderer.root.findAll((node) =>
      String(node.type) === 'dropdown' && node.props.label === 'Invest in',
    )[0];
    if (!investment) throw new Error('Investment selector was not rendered.');

    expect(investment.props.options.map((option: { value: string }) => option.value)).not.toContain('fixed');
  });

  it.each(['Eating out', 'Entertainment', 'Fashion', 'Culture', 'Unexpected'] as const)(
    'offers the new %s expense category',
    async (category) => {
      let renderer: TestRenderer.ReactTestRenderer | undefined;
      await act(async () => {
        renderer = TestRenderer.create(<TransactionFormScreen />);
      });
      if (!renderer) throw new Error('Transaction form renderer was not created.');
      const categoryField = renderer.root.findAll((node) => String(node.type) === 'dropdown')[0];
      if (!categoryField) throw new Error('Expense category selector was not rendered.');
      const options = categoryField.props.options as { value: string; title: string; group?: string }[];
      expect(options.map((option) => option.value)).toContain(category);
      expect(options.find((option) => option.value === category)?.title)
        .toBe(category === 'Unexpected' ? 'Unexpected extras' : category);
      expect(options.find((option) => option.value === category)?.group).toBeTruthy();
    },
  );

  it('keeps expense category options titles-only when the selected date moves to an upcoming month', async () => {
    const previousPlan = mockData.budgetPlan;
    const previousBudgets = mockData.monthBudgets;
    const previousTransactions = mockData.transactions;
    mockData.transactions = [{
      id: 'rent-actual',
      type: 'expense',
      amount: 1_200,
      category: 'Rent',
      note: '',
      date: '2026-10-10',
    }];
    mockData.budgetPlan = budgetPlanFromLines([{ category: 'Rent', mode: 'amount', value: 1_500 }], {
      incomes: [{ id: 'salary', name: 'Salary', category: 'Salary', amount: 10_000 }],
      repeatMonthly: true,
      repeatFrom: '2026-11',
    });
    mockData.monthBudgets = [monthBudgetFromLines('2026-10', [{ category: 'Rent', planned: 1_000 }], {
      incomes: [{ id: 'salary', name: 'Salary', category: 'Salary', amount: 10_000 }],
    })];
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    try {
      await act(async () => { renderer = TestRenderer.create(<TransactionFormScreen />); });
      if (!renderer) throw new Error('Transaction form renderer was not created.');
      const before = renderer.root.findAll((node) => String(node.type) === 'dropdown')[0];
      if (!before) throw new Error('Expected the budget-aware category picker.');
      const beforeOptions = before.props.options as { value: string; title: string }[];
      expect(beforeOptions.find((choice) => choice.value === 'Rent')).toEqual({ value: 'Rent', title: 'Rent', group: 'Survival (Needs)' });
      expect(beforeOptions.some((option) => option.title.includes('Left') || option.title.includes('No budget'))).toBe(false);
      const dateField = renderer.root.findAll((node) => String(node.type) === 'datefield')[0];
      if (!dateField) throw new Error('Expected the transaction date field.');
      await act(async () => dateField.props.onChange('2026-11-12'));
      const after = renderer.root.findAll((node) => String(node.type) === 'dropdown')[0];
      if (!after) throw new Error('Expected the budget-aware category picker after changing the date.');
      const afterOptions = after.props.options as { value: string; title: string }[];
      expect(afterOptions.map(({ value }) => value)).toEqual(beforeOptions.map(({ value }) => value));
    } finally {
      mockData.budgetPlan = previousPlan;
      mockData.monthBudgets = previousBudgets;
      mockData.transactions = previousTransactions;
      if (renderer) act(() => renderer?.unmount());
    }
  });

  it('offers and saves Rental as earned income', async () => {
    mockParams = { type: 'income' };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => { renderer = TestRenderer.create(<TransactionFormScreen />); });
    if (!renderer) throw new Error('Transaction form renderer was not created.');
    const formRenderer = renderer;
    const categoryField = renderer.root.findAll((node) =>
      String(node.type) === 'dropdown' && node.props.label === 'Category',
    )[0];
    if (!categoryField) throw new Error('Income category selector was not rendered.');
    expect(categoryField.props.options.map((option: { value: string }) => option.value)).toContain('Rental');
    await act(async () => categoryField.props.onChange('Rental'));
    const amount = renderer.root.findAll((node) => String(node.type) === 'moneyfield')[0];
    if (!amount) throw new Error('Amount input was not rendered.');
    await act(async () => amount.props.onChangeText('500'));
    await act(async () => {
      formRenderer.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockAddTransaction).toHaveBeenCalledWith(expect.objectContaining({
      type: 'income',
      category: 'Rental',
      amount: 500,
    }));
  });

  it('offers and saves a bounded custom earned-income category', async () => {
    mockParams = { type: 'income' };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => { renderer = TestRenderer.create(<TransactionFormScreen />); });
    if (!renderer) throw new Error('Transaction form renderer was not created.');
    const categoryField = renderer.root.findAll((node) =>
      String(node.type) === 'dropdown' && node.props.label === 'Category',
    )[0];
    if (!categoryField) throw new Error('Income category selector was not rendered.');
    expect(categoryField.props.options).toContainEqual({ value: '__custom-income-category__', title: 'Custom' });
    await act(async () => categoryField.props.onChange('__custom-income-category__'));
    const customField = renderer.root.findAll((node) => String(node.type) === 'textfield')
      .find((node) => node.props.label === 'Custom income category');
    if (!customField) throw new Error('Custom income category field was not rendered.');
    await act(async () => customField.props.onChangeText('Consulting'));
    const amount = renderer.root.findAll((node) => String(node.type) === 'moneyfield')[0];
    if (!amount) throw new Error('Amount input was not rendered.');
    await act(async () => amount.props.onChangeText('750'));
    await act(async () => {
      renderer?.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockAddTransaction).toHaveBeenCalledWith(expect.objectContaining({
      type: 'income', category: 'Consulting', amount: 750,
    }));
  });

  it('keeps investment categories instrument-derived without budget hint text', async () => {
    const previousPlan = mockData.budgetPlan;
    const previousBudgets = mockData.monthBudgets;
    mockData.budgetPlan = budgetPlanFromLines([{
      category: 'Other investments', mode: 'amount', value: 5_000,
    }], {
      incomes: [{ id: 'salary', name: 'Salary', category: 'Salary', amount: 10_000 }],
    });
    mockData.monthBudgets = [monthBudgetFromLines('2026-10', [{
      category: 'Other investments', planned: 5_000,
    }], {
      incomes: [{ id: 'salary', name: 'Salary', category: 'Salary', amount: 10_000 }],
    })];
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    try {
      await act(async () => {
        renderer = TestRenderer.create(<TransactionFormScreen />);
      });
      if (!renderer) throw new Error('Transaction form renderer was not created.');
      const formRenderer = renderer;
      const typeControl = renderer.root.findAll((node) => String(node.type) === 'segmented')[0];
      if (!typeControl) throw new Error('Transaction type selector was not rendered.');
      await act(async () => typeControl.props.onChange('invest'));
      const investment = renderer.root.findAll((node) =>
        String(node.type) === 'dropdown' && node.props.label === 'Invest in',
      )[0];
      if (!investment) throw new Error('Investment selector was not rendered.');
      const otherInvestmentId = investment.props.options
        .find((option: { value: string; title: string }) => option.title.includes('EPFO'))?.value;
      if (!otherInvestmentId) throw new Error('Other investment choice was not rendered.');
      await act(async () => investment.props.onChange(otherInvestmentId));
      expect(renderer.root.findAll((node) => String(node.type) === 'dropdown')
        .some((node) => node.props.label === 'Category')).toBe(false);
      expect(formRenderer.root.findAll((node) => String(node.type) === 'readonly')
        .some((node) => node.props.value === 'Other investments')).toBe(true);
      expect(renderer.root.findAllByType('text')
        .some((node) => /Left .* of |No budget/.test(node.children.join('')))).toBe(false);
    } finally {
      if (renderer) act(() => renderer?.unmount());
      mockData.budgetPlan = previousPlan;
      mockData.monthBudgets = previousBudgets;
    }
  });

  it.each(['Festival', 'Culture', 'Unexpected'] as const)('edits an expense into the %s category', async (category) => {
    mockData.transactions.push({
      id: 'editing',
      type: 'expense',
      amount: 200,
      category: 'Food',
      note: 'Old value',
      date: '2026-10-01',
    });
    mockParams = { id: 'editing' };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(<TransactionFormScreen />);
    });
    if (!renderer) throw new Error('Transaction form renderer was not created.');
    const categoryField = renderer.root.findAll((node) => String(node.type) === 'dropdown')[0];
    if (!categoryField) throw new Error('Expense category selector was not rendered.');
    expect((categoryField.props.options as { value: string }[]).map((option) => option.value)).toContain(category);
    await act(async () => categoryField.props.onChange(category));
    await act(async () => {
      renderer?.root.findByProps({ label: 'Save' }).props.onPress();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockUpdateTransaction).toHaveBeenCalledWith('editing', expect.objectContaining({
      type: 'expense',
      category,
    }));
  });

  it('preserves removed historical category when editing an existing transaction to avoid data loss', async () => {
    mockData.transactions.push({
      id: 'editing-historical',
      type: 'expense',
      amount: 200,
      category: 'Gifts',
      note: 'Birthday gift',
      date: '2026-10-01',
    });
    mockParams = { id: 'editing-historical' };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(<TransactionFormScreen />);
    });
    if (!renderer) throw new Error('Transaction form renderer was not created.');
    const categoryField = renderer.root.findAll((node) => String(node.type) === 'dropdown')[0];
    if (!categoryField) throw new Error('Expense category selector was not rendered.');
    const options = (categoryField.props.options as { value: string }[]).map((option) => option.value);
    expect(options).toContain('Gifts');
    expect(options).not.toContain('Travel');
  });

  it('does not configure sorting options on category or investment dropdowns in TransactionForm', async () => {
    for (const type of ['expense', 'income', 'invest'] as const) {
      mockParams = { type };
      let renderer: TestRenderer.ReactTestRenderer | undefined;
      await act(async () => {
        renderer = TestRenderer.create(<TransactionFormScreen />);
      });
      if (!renderer) throw new Error(`Transaction form renderer was not created for type ${type}.`);
      const dropdowns = renderer.root.findAll((node) => String(node.type) === 'dropdown');
      expect(dropdowns.length).toBeGreaterThan(0);
      for (const dropdown of dropdowns) {
        expect(dropdown.props.sortOptions).toBeUndefined();
        expect(dropdown.props.sortSpec).toBeUndefined();
        expect(dropdown.props.onSortChange).toBeUndefined();
      }
    }
  });

  it('validates created Budget income items by item name without showing Choose a category', async () => {
    const previousMonthBudgets = mockData.monthBudgets;
    mockData.monthBudgets = [monthBudgetFromLines('2026-12', [], {
      incomes: [{
        id: 'yearly-bonus',
        name: 'Annual Bonus',
        category: 'Year-End Bonus',
        amount: 25_000,
        frequency: 'yearly',
        firstDueMonth: '2026-12',
      }],
    })];
    mockParams = { type: 'income', date: '2026-12-15' };
    try {
      let renderer: TestRenderer.ReactTestRenderer | undefined;
      await act(async () => {
        renderer = TestRenderer.create(<TransactionFormScreen />);
      });
      if (!renderer) throw new Error('Transaction form renderer was not created.');
      const dropdown = renderer.root.findAll((node) => String(node.type) === 'dropdown')[0];
      if (!dropdown) throw new Error('Income category dropdown was not rendered.');
      const optionValues = (dropdown.props.options as { value: string }[]).map((opt) => opt.value);
      expect(optionValues).toContain('Annual Bonus');
      expect(optionValues).not.toContain('Year-End Bonus');

      await act(async () => {
        dropdown.props.onChange('Annual Bonus');
      });
      const amount = renderer.root.findAll((node) => String(node.type) === 'moneyfield')[0];
      if (!amount) throw new Error('Amount input was not rendered.');
      await act(async () => {
        amount.props.onChangeText('25000');
      });
      await act(async () => {
        await renderer?.root.findByProps({ accessibilityLabel: 'Save transaction' }).props.onPress();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(JSON.stringify(renderer.toJSON())).not.toContain('Choose a category');
      expect(mockAddTransaction).toHaveBeenCalledWith(expect.objectContaining({
        type: 'income',
        category: 'Annual Bonus',
        amount: 25_000,
      }));
    } finally {
      mockData.monthBudgets = previousMonthBudgets;
    }
  });

  it('allows editing and deleting budget-income linked transactions without the linked-to-another-entry dead end', async () => {
    const previousTransactions = mockData.transactions;
    mockData.transactions = [
      ...previousTransactions,
      {
        id: 'tx-budget-income-1',
        type: 'income',
        amount: 5_000,
        category: 'Salary',
        note: 'Full salary receipt',
        date: '2026-11-05',
        source: { kind: 'budget-income', parentId: 'inc-1', entryId: 'income:2026-11:inc-1' },
      },
    ];
    mockParams = { id: 'tx-budget-income-1' };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    try {
      await act(async () => {
        renderer = TestRenderer.create(<TransactionFormScreen />);
      });
      if (!renderer) throw new Error('Transaction form renderer was not created.');

      const renderedJson = JSON.stringify(renderer.toJSON());
      expect(renderedJson).not.toContain('Linked to another entry');
      expect(renderedJson).not.toContain('Change it from there');

      const formScreen = renderer.root.findAll((node) => node.props.headerAction !== undefined)[0];
      expect(formScreen?.props.headerAction).toMatchObject({ label: 'Delete transaction' });

      const amount = renderer.root.findAll((node) => String(node.type) === 'moneyfield')[0];
      if (!amount) throw new Error('Editable amount input was not rendered for budget-income transaction.');
      await act(async () => {
        amount.props.onChangeText('4500');
      });
      await act(async () => {
        renderer?.root.findByProps({ label: 'Save' }).props.onPress();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(mockUpdateTransaction).toHaveBeenCalledWith('tx-budget-income-1', expect.objectContaining({
        amount: 4_500,
        type: 'income',
        category: 'Salary',
      }));

      (jest.requireMock('../../lib/confirm') as { confirmAsync: jest.Mock }).confirmAsync.mockResolvedValueOnce(true);
      await act(async () => {
        formScreen?.props.headerAction.onPress();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(mockDeleteTransaction).toHaveBeenCalledWith('tx-budget-income-1');
    } finally {
      mockData.transactions = previousTransactions;
      mockParams = {};
      if (renderer) act(() => renderer?.unmount());
    }
  });

  it('prefills shared payment details without auto-saving until the user confirms', async () => {
    mockParams = {
      type: 'expense',
      amount: '450.5',
      date: '2026-12-19',
      note: 'Swiggy',
      category: 'Food',
    };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    try {
      await act(async () => {
        renderer = TestRenderer.create(<TransactionFormScreen />);
      });
      if (!renderer) throw new Error('Transaction form renderer was not created.');

      expect(mockAddTransaction).not.toHaveBeenCalled();

      const amount = renderer.root.findAll((node) => String(node.type) === 'moneyfield')[0];
      const note = renderer.root.findAll((node) => String(node.type) === 'textfield')[0];
      expect(amount?.props.value).toBe('450.5');
      expect(note?.props.value).toBe('Swiggy');

      await act(async () => {
        note?.props.onChangeText('Swiggy Dinner');
      });

      const formScreen = renderer.root.findAll((node) => node.props.saveAction !== undefined)[0];
      await act(async () => {
        formScreen?.props.saveAction.onPress();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });

      expect(mockAddTransaction).toHaveBeenCalledWith(expect.objectContaining({
        type: 'expense',
        amount: 450.5,
        date: '2026-12-19',
        note: 'Swiggy Dinner',
        category: 'Food',
      }));
    } finally {
      mockParams = {};
      if (renderer) act(() => renderer?.unmount());
    }
  });

  it('displays local shared receipt image preview and falls back safely on load error without auto-saving (P35-D-R2)', async () => {
    mockParams = {
      type: 'expense',
      shareImageOnly: '1',
      shareImageUri: 'file:///cache/shared-receipts/receipt-1.jpg',
    };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    try {
      await act(async () => {
        renderer = TestRenderer.create(<TransactionFormScreen />);
      });
      if (!renderer) throw new Error('Transaction form renderer was not created.');

      expect(mockAddTransaction).not.toHaveBeenCalled();

      const previewImage = renderer.root.findByProps({ accessibilityLabel: 'Shared receipt image' });
      expect(previewImage.props.source).toEqual({
        uri: 'file:///cache/shared-receipts/receipt-1.jpg',
      });

      await act(async () => {
        previewImage.props.onError();
      });

      const readonlyRows = renderer.root.findAll((node) => node.props.label === 'Shared receipt image');
      expect(readonlyRows[0]?.props.value).toContain('Could not load the shared receipt image on this device');
    } finally {
      mockParams = {};
      if (renderer) act(() => renderer?.unmount());
    }
  });
});
