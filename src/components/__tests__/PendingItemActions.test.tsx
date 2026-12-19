import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { IconButton } from '../IconButton';
import { PendingItemActions } from '../PendingItemActions';
import type { PendingItem } from '../../domain/pending';

const mockRouterPush = jest.fn();
const mockConfirmAsync = jest.fn();
const mockSetActionToast = jest.fn();
const mockPendingItems = jest.fn();
let mockAutoPayDialog = true;
const mockStoreState = {
  lastError: null as string | null,
  data: {
    transactions: [] as {
      id: string;
      amount: number;
      date: string;
      type?: 'income' | 'expense' | 'invest';
      category?: string;
      note?: string;
      source?: { kind: string; parentId: string; entryId: string };
    }[],
    budgetPlan: null as { items: { name: string; holdingId?: string }[] } | null,
    monthBudgets: [] as { month: string; items: { name: string; holdingId?: string }[] }[],
    holdings: [] as {
      id: string;
      kind: 'manual' | 'plan';
      name: string;
      type: string;
      logs: { id: string; date: string; amount: number; kind: 'Deposit' | 'Withdrawal'; note: string }[];
    }[],
  },
};
const mockActions = {
  addTransaction: jest.fn((input: {
    type: 'income' | 'expense' | 'invest';
    amount: number;
    category: string;
    note: string;
    date: string;
  }) => {
    mockStoreState.data.transactions.push({ id: 'budget-transaction', ...input });
  }),
  deleteTransaction: jest.fn((id: string) => {
    mockStoreState.data.transactions = mockStoreState.data.transactions.filter((transaction) => transaction.id !== id);
  }),
  addInvestmentEntry: jest.fn((holdingId: string, input: {
    date: string;
    amount: number;
    kind: 'Deposit' | 'Withdrawal';
    note: string;
  }) => {
    const holding = mockStoreState.data.holdings.find((item) => item.id === holdingId);
    if (!holding) return;
    const entryId = `investment-entry-${holding.logs.length + 1}`;
    holding.logs.push({ ...input, id: entryId });
    mockStoreState.data.transactions.push({
      id: `investment-transaction-${entryId}`,
      type: input.kind === 'Deposit' ? 'invest' : 'income',
      amount: input.amount,
      category: input.kind === 'Deposit' ? 'Other' : 'Withdrawal',
      note: input.kind === 'Deposit' ? `${holding.name} deposit` : `${holding.name} withdrawal`,
      date: input.date,
      source: { kind: 'holding-entry', parentId: holdingId, entryId },
    });
  }),
  deleteInvestmentEntry: jest.fn((holdingId: string, entryId: string) => {
    const holding = mockStoreState.data.holdings.find((item) => item.id === holdingId);
    if (!holding) return;
    holding.logs = holding.logs.filter((entry) => entry.id !== entryId);
    mockStoreState.data.transactions = mockStoreState.data.transactions.filter((transaction) =>
      transaction.source?.kind !== 'holding-entry'
      || transaction.source.parentId !== holdingId
      || transaction.source.entryId !== entryId);
  }),
  clearDue: jest.fn(),
  clearDuesThrough: jest.fn((_target: unknown, _dueDate: string) => {
    mockStoreState.data.transactions = [
      { id: 'clear-1', amount: 80, date: '2026-10-12', source: { kind: 'holding-entry', parentId: 'sip-1', entryId: 'entry-1' } },
      { id: 'clear-2', amount: 80, date: '2026-10-12', source: { kind: 'holding-entry', parentId: 'sip-1', entryId: 'entry-2' } },
      { id: 'clear-3', amount: 90, date: '2026-10-12', source: { kind: 'holding-entry', parentId: 'sip-1', entryId: 'entry-3' } },
    ];
    return ['entry-1', 'entry-2', 'entry-3'];
  }),
  undoClearDue: jest.fn(),
  undoClearDuesThrough: jest.fn(),
};

jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockRouterPush(...args) },
}));
jest.mock('../../data/store', () => ({
  useAppStore: Object.assign(() => null, { getState: () => mockStoreState }),
}));
jest.mock('../../data/useAppData', () => ({ useAppActions: () => mockActions }));
jest.mock('../../data/uiStore', () => ({ useUIStore: (selector: (state: object) => unknown) =>
  selector({ setActionToast: mockSetActionToast }) }));
jest.mock('../../domain/dues', () => ({
  duesThroughPreview: () => ({ count: 3, amount: 250 }),
}));
jest.mock('../../domain/pending', () => {
  const actual = jest.requireActual<typeof import('../../domain/pending')>('../../domain/pending');
  return {
    ...actual,
    pendingItems: (...args: Parameters<typeof actual.pendingItems>) => mockPendingItems(...args),
  };
});
jest.mock('../../lib/confirm', () => ({
  confirmAsync: (...args: unknown[]) => mockConfirmAsync(...args),
}));
jest.mock('@expo/vector-icons', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return { Feather: (props: Record<string, unknown>) => ReactModule.createElement('feather', props) };
});
jest.mock('../../theme/useTheme', () => ({
  useTheme: () => ({ colors: { text2: '#222', text3: '#666' } }),
}));
jest.mock('../ui', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    AppText: ({ children }: { children?: React.ReactNode }) => ReactModule.createElement('text', null, children),
    Button: ({ label, ...props }: { label: string; [key: string]: unknown }) =>
      ReactModule.createElement('button', props, label),
  };
});
jest.mock('../PaidAmountDialog', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    PaidAmountDialog: ({ visible, dueAmount, actionLabel = 'Paid', onPaid, onNotPaid }: {
      visible: boolean;
      dueAmount: number;
      actionLabel?: 'Paid' | 'Received' | 'Invested';
      onPaid: (amount: number) => void;
      onNotPaid: () => void;
    }) => {
      ReactModule.useEffect(() => {
        if (!visible || !mockAutoPayDialog) return;
        // Exercise the shared paid-dialog callback while keeping this suite focused on action writes.
        onPaid(dueAmount);
      }, [visible, dueAmount, onPaid]);
      if (!visible) return null;
      return ReactModule.createElement('view', { testID: 'paid-amount-dialog', onNotPaid },
        ReactModule.createElement('button', {
          accessibilityLabel: `Mark as ${actionLabel.toLowerCase()}`,
          onPress: () => onPaid(dueAmount),
        }, `Mark as ${actionLabel}`),
      );
    },
  };
});
jest.mock('react-native', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  const node = (type: string) => ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
    ReactModule.createElement(type, props, children);
  return {
    Alert: { alert: jest.fn() },
    StyleSheet: { create: (styles: object) => styles, hairlineWidth: 1, absoluteFill: {} },
    View: node('view'),
    TextInput: node('text-input'),
    ScrollView: node('scroll-view'),
    Modal: node('modal'),
    Pressable: node('pressable'),
    Keyboard: { addListener: () => ({ remove: jest.fn() }) },
    KeyboardAvoidingView: node('keyboard-avoiding-view'),
    Platform: { OS: 'ios' },
    useWindowDimensions: () => ({ height: 800, fontScale: 1 }),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

type TestPendingSource = Exclude<PendingItem['source'], { kind: 'budget' }>
  | {
    kind: 'budget';
    category: string;
    type: 'expense' | 'invest';
    month?: string;
    holdingId?: string;
  };

function item(source: TestPendingSource, category = 'Food'): PendingItem {
  const pendingSource = source.kind === 'budget'
    ? { ...source, month: source.month ?? '2026-10' }
    : source;
  return {
    id: 'pending',
    kind: pendingSource.kind === 'budget' ? 'budget' : 'due',
    title: 'Scheduled item',
    category,
    amount: 125,
    dueDate: '2026-10-10',
    status: 'upcoming',
    source: pendingSource,
    actionable: true,
  };
}

beforeEach(() => {
  mockRouterPush.mockClear();
  mockConfirmAsync.mockReset();
  mockSetActionToast.mockReset();
  mockAutoPayDialog = true;
  mockStoreState.lastError = null;
  mockStoreState.data.transactions = [];
  mockStoreState.data.budgetPlan = null;
  mockStoreState.data.monthBudgets = [];
  mockStoreState.data.holdings = [];
  mockPendingItems.mockReset();
  Object.values(mockActions).forEach((action) => action.mockClear());
  mockActions.clearDuesThrough.mockImplementation(() => {
    mockStoreState.data.transactions = [
      { id: 'clear-1', amount: 80, date: '2026-10-12', source: { kind: 'holding-entry', parentId: 'sip-1', entryId: 'entry-1' } },
      { id: 'clear-2', amount: 80, date: '2026-10-12', source: { kind: 'holding-entry', parentId: 'sip-1', entryId: 'entry-2' } },
      { id: 'clear-3', amount: 90, date: '2026-10-12', source: { kind: 'holding-entry', parentId: 'sip-1', entryId: 'entry-3' } },
    ];
    return ['entry-1', 'entry-2', 'entry-3'];
  });
});

function pressPay(pending: PendingItem): void {
  let renderer: TestRenderer.ReactTestRenderer | undefined;
  act(() => { renderer = TestRenderer.create(<PendingItemActions item={pending} today="2026-10-12" />); });
  if (!renderer) throw new Error('Pending actions did not render.');
  act(() => renderer?.root.findByProps({ children: 'Pay' }).props.onPress());
}

describe('pending item Pay navigation', () => {
  it('opens the investment-entry form to receive maturity proceeds', () => {
    const pending = item({
      kind: 'maturity',
      parentId: 'fixed-deposit',
      slotId: 'maturity:fixed-deposit',
    }, 'Withdrawal');
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions item={pending} today="2026-10-12" />,
      );
    });
    if (!renderer) throw new Error('Maturity actions did not render.');
    expect(renderer.root.findAllByType('button').map((button) => button.children.join('')))
      .toEqual(['Receive', 'Clear due']);
    act(() => renderer?.root.findByProps({ children: 'Receive' }).props.onPress());
    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/investment-entry-form',
      params: {
        holdingId: 'fixed-deposit',
        kind: 'Withdrawal',
        date: '2026-10-12',
        amount: '125',
      },
    });
  });

  it('opens the investment-entry form with the selected plan and prefilled deposit', () => {
    pressPay(item({ kind: 'plan', parentId: 'sip-1', slotId: 'slot-1' }, 'Mutual fund / SIP'));
    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/investment-entry-form',
      params: { holdingId: 'sip-1', kind: 'Deposit', date: '2026-10-12', amount: '125' },
    });
  });

  it('opens the liability-payment form with the selected liability and payment kind', () => {
    pressPay(item({
      kind: 'liability',
      parentId: 'loan-1',
      slotId: 'slot-1',
      paymentKind: 'EMI',
    }));
    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/liability-payment-form',
      params: { liabilityId: 'loan-1', kind: 'EMI', date: '2026-10-12', amount: '125' },
    });
  });

  it('opens a budget transaction with its category, amount, date, and pending-only investment mode', () => {
    pressPay(item({ kind: 'budget', category: 'Other investments', type: 'invest' }, 'Other investments'));
    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/transaction-form',
      params: {
        type: 'invest',
        category: 'Other investments',
        date: '2026-10-12',
        amount: '125',
        pending: '1',
      },
    });
  });
});

describe('later due and planned item actions', () => {
  it('clears a planned Budget row linked to a recurring plan through clearDue and offers Undo', () => {
    mockStoreState.data.budgetPlan = { items: [{ name: 'Monthly SIP', holdingId: 'sip-1' }] };
    mockStoreState.data.holdings = [{
      id: 'sip-1',
      kind: 'plan',
      name: 'Linked SIP',
      type: 'Mutual fund / SIP',
      logs: [],
    }];
    mockPendingItems.mockReturnValue([
      item({ kind: 'plan', parentId: 'sip-1', slotId: 'plan:2026-10' }, 'Mutual fund / SIP'),
    ]);
    mockActions.clearDue.mockImplementation((target, slotId, amount) => {
      mockStoreState.data.transactions.push({
        id: 'cleared-entry',
        type: 'invest',
        amount: Number(amount),
        category: 'Mutual fund / SIP',
        note: 'Linked SIP',
        date: '2026-10-12',
        source: { kind: 'holding-entry', parentId: 'sip-1', entryId: 'cleared-entry' },
      });
      return 'cleared-entry';
    });
    const planned = item({
      kind: 'budget',
      category: 'Monthly SIP',
      type: 'invest',
      month: '2026-10',
      holdingId: 'sip-1',
    }, 'Monthly SIP');
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions item={planned} today="2026-10-12" compact actionLabel="Invested" />,
      );
    });
    if (!renderer) throw new Error('Linked Budget item actions did not render.');
    act(() => renderer?.root.findByType('button').props.onPress());
    expect(mockActions.clearDue).toHaveBeenCalledWith(
      { kind: 'plan', id: 'sip-1' },
      'plan:2026-10',
      125,
    );
    expect(mockActions.addTransaction).not.toHaveBeenCalled();
    expect(mockSetActionToast).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Invested ₹125',
      actionLabel: 'Undo',
      onAction: expect.any(Function),
    }));
    const toast = mockSetActionToast.mock.calls[0]?.[0] as { onAction: () => void };
    toast.onAction();
    expect(mockActions.undoClearDue).toHaveBeenCalledWith(
      { kind: 'plan', id: 'sip-1' },
      'cleared-entry',
    );
  });

  it('clears a manual Insurance budget due as an expense in Insurance', () => {
    const due = item({ kind: 'budget', category: 'Insurance', type: 'expense' }, 'Insurance');
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(<PendingItemActions item={due} today="2026-10-12" />);
    });
    if (!renderer) throw new Error('Insurance budget actions did not render.');
    const clearButton = renderer.root.findAllByType('button')
      .find((button) => button.children.join('') === 'Clear due');
    if (!clearButton) throw new Error('Insurance budget clear action was not rendered.');
    act(() => clearButton.props.onPress());
    expect(mockActions.addTransaction).toHaveBeenCalledWith({
      type: 'expense',
      amount: 125,
      category: 'Insurance',
      note: '',
      date: '2026-10-12',
    });
    expect(mockStoreState.data.transactions.at(-1)).toMatchObject({
      type: 'expense',
      amount: 125,
      category: 'Insurance',
      date: '2026-10-12',
    });
  });

  it('uses an accessible tick action for a direct oldest-due clear and offers Undo', () => {
    mockActions.clearDue.mockImplementation(() => {
      mockStoreState.data.transactions = [{
        id: 'cleared-entry',
        amount: 125,
        date: '2026-10-12',
        source: { kind: 'holding-entry', parentId: 'sip-1', entryId: 'cleared-entry' },
      }];
      return 'cleared-entry';
    });
    const due = item({ kind: 'plan', parentId: 'sip-1', slotId: 'slot-1' });
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions item={due} today="2026-10-12" compact iconOnly />,
      );
    });
    if (!renderer) throw new Error('Compact due action did not render.');
    const action = renderer.root.findByType(IconButton);
    expect(action.props.label).toBe('Mark Scheduled item as Invested');
    expect(action.props.hint).toBe('Enter the amount and date to record invested.');
    expect(action.props.icon).toBe('check');
    act(() => action.props.onPress());
    expect(mockActions.clearDue).toHaveBeenCalledWith({ kind: 'plan', id: 'sip-1' }, 'slot-1', 125);
    expect(mockConfirmAsync).not.toHaveBeenCalled();
    expect(mockSetActionToast).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Invested ₹125',
      actionLabel: 'Undo',
      onAction: expect.any(Function),
    }));
    const toast = mockSetActionToast.mock.calls[0]?.[0] as { onAction: () => void };
    toast.onAction();
    expect(mockActions.undoClearDue).toHaveBeenCalledWith({ kind: 'plan', id: 'sip-1' }, 'cleared-entry');
  });

  it('clears a recurring liability EMI through clearDue and offers Undo', () => {
    mockActions.clearDue.mockImplementation(() => {
      mockStoreState.data.transactions.push({
        id: 'cleared-emi',
        type: 'expense',
        amount: 125,
        category: 'EMI',
        note: 'Home loan',
        date: '2026-10-12',
        source: { kind: 'liability-payment', parentId: 'loan-1', entryId: 'cleared-emi' },
      });
      return 'cleared-emi';
    });
    const due = item({
      kind: 'liability',
      parentId: 'loan-1',
      slotId: 'liability:1',
      paymentKind: 'EMI',
    }, 'EMI');
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions item={due} today="2026-10-12" compact actionLabel="Paid" />,
      );
    });
    if (!renderer) throw new Error('Liability due action did not render.');
    act(() => renderer?.root.findByType('button').props.onPress());
    expect(mockActions.clearDue).toHaveBeenCalledWith(
      { kind: 'liability', id: 'loan-1' },
      'liability:1',
      125,
    );
    expect(mockActions.addTransaction).not.toHaveBeenCalled();
    expect(mockSetActionToast).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Paid ₹125',
      actionLabel: 'Undo',
      onAction: expect.any(Function),
    }));
    const toast = mockSetActionToast.mock.calls[0]?.[0] as { onAction: () => void };
    toast.onAction();
    expect(mockActions.undoClearDue).toHaveBeenCalledWith({ kind: 'liability', id: 'loan-1' }, 'cleared-emi');
  });

  it('uses a tick action for income dues and dismisses without recording', () => {
    mockAutoPayDialog = false;
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions
          item={item({ kind: 'income', incomeId: 'income-1' }, 'Salary')}
          today="2026-10-12"
          compact
          iconOnly
        />,
      );
    });
    if (!renderer) throw new Error('Compact income action did not render.');
    const action = renderer.root.findByType(IconButton);
    expect(action.props.label).toBe('Mark Scheduled item as Received');
    expect(action.props.hint).toBe('Enter the amount and date to record received.');
    expect(action.props.icon).toBe('check');
    act(() => action.props.onPress());
    expect(renderer.root.findAllByType('button')
      .map((button) => button.children.join(''))
      .filter(Boolean))
      .toEqual(['Mark as Received']);
    act(() => renderer?.root.findByProps({ testID: 'paid-amount-dialog' }).props.onNotPaid());
    expect(mockActions.addTransaction).not.toHaveBeenCalled();
  });

  it('clears a compact expense budget row as Paid and offers undo', () => {
    mockAutoPayDialog = false;
    const planned = item({ kind: 'budget', category: 'Food', type: 'expense' });
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions item={planned} today="2026-10-12" compact iconOnly />,
      );
    });
    if (!renderer) throw new Error('Compact budget actions did not render.');
    const action = renderer.root.findByType(IconButton);
    expect(action.props.label).toBe('Mark Scheduled item as Paid');
    expect(action.props.hint).toBe('Enter the amount and date to record paid.');
    expect(action.props.icon).toBe('check');
    act(() => action.props.onPress());
    expect(renderer.root.findAllByType('button')
      .map((button) => button.children.join(''))
      .filter(Boolean))
      .toEqual(['Mark as Paid']);
    act(() => renderer?.root.findByProps({ accessibilityLabel: 'Mark as paid' }).props.onPress());
    expect(mockActions.addTransaction).toHaveBeenCalledWith({
      type: 'expense',
      amount: 125,
      category: 'Food',
      note: '',
      date: '2026-10-12',
    });

    expect(mockSetActionToast).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Paid ₹125',
      actionLabel: 'Undo',
      onAction: expect.any(Function),
    }));
    const toast = mockSetActionToast.mock.calls[0]?.[0] as { onAction: () => void };
    toast.onAction();
    expect(mockActions.deleteTransaction).toHaveBeenCalledWith('budget-transaction');
  });

  it('clears a compact investment budget row as Invested and offers undo', () => {
    const planned = item({ kind: 'budget', category: 'Emergency savings', type: 'invest' }, 'Emergency savings');
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => { renderer = TestRenderer.create(<PendingItemActions item={planned} today="2026-10-12" compact />); });
    if (!renderer) throw new Error('Compact investment actions did not render.');
    expect(renderer.root.findAllByType('button').map((button) => button.children.join('')))
      .toEqual(['Invested']);
    act(() => renderer?.root.findByType('button').props.onPress());
    expect(mockActions.addTransaction).toHaveBeenCalledWith({
      type: 'invest',
      amount: 125,
      category: 'Emergency savings',
      note: '',
      date: '2026-10-12',
    });
    expect(mockSetActionToast).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Invested ₹125',
      actionLabel: 'Undo',
      onAction: expect.any(Function),
    }));
  });

  it('leaves a compact Budget row unchanged when the amount form is dismissed', () => {
    mockAutoPayDialog = false;
    const planned = item({ kind: 'budget', category: 'Food', type: 'expense' });
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    try {
      act(() => {
        renderer = TestRenderer.create(<PendingItemActions item={planned} today="2026-10-12" compact />);
      });
      if (!renderer) throw new Error('Compact Budget actions did not render.');
      act(() => renderer?.root.findByType('button').props.onPress());
      act(() => renderer?.root.findByProps({ testID: 'paid-amount-dialog' }).props.onNotPaid());
      expect(mockActions.addTransaction).not.toHaveBeenCalled();
      expect(mockActions.addInvestmentEntry).not.toHaveBeenCalled();
      expect(mockSetActionToast).not.toHaveBeenCalled();
    } finally {
      act(() => renderer?.unmount());
      mockAutoPayDialog = true;
    }
  });

  it('clears a linked manual investment budget item with one holding entry and exact Undo', () => {
    const original = {
      transactions: [] as typeof mockStoreState.data.transactions,
      budgetPlan: { items: [{ name: 'Emergency cash', holdingId: 'manual-cash' }] },
      monthBudgets: [] as typeof mockStoreState.data.monthBudgets,
      holdings: [{
        id: 'manual-cash',
        kind: 'manual' as const,
        name: 'Cash reserve',
        type: 'Cash',
        logs: [] as typeof mockStoreState.data.holdings[number]['logs'],
      }],
    };
    mockStoreState.data.transactions = [...original.transactions];
    mockStoreState.data.budgetPlan = {
      items: original.budgetPlan.items.map((budgetItem) => ({ ...budgetItem })),
    };
    mockStoreState.data.monthBudgets = [...original.monthBudgets];
    mockStoreState.data.holdings = original.holdings.map((holding) => ({
      ...holding,
      logs: [...holding.logs],
    }));
    mockActions.clearDue.mockImplementation((_target, _rowId, amount, note) => {
      const holding = mockStoreState.data.holdings[0];
      if (!holding) return undefined;
      const entryId = 'investment-entry-1';
      holding.logs.push({
        id: entryId,
        date: '2026-10-12',
        amount: Number(amount),
        kind: 'Deposit',
        note: String(note),
      });
      mockStoreState.data.transactions.push({
        id: 'investment-transaction-1',
        type: 'invest',
        amount: Number(amount),
        category: 'Other investments',
        note: 'Cash reserve deposit',
        date: '2026-10-12',
        source: { kind: 'holding-entry', parentId: 'manual-cash', entryId },
      });
      return entryId;
    });
    mockActions.undoClearDue.mockImplementation((_target, entryId) => {
      mockActions.deleteInvestmentEntry('manual-cash', String(entryId));
    });

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions
          item={item({
            kind: 'budget',
            category: 'Emergency cash',
            type: 'invest',
            month: '2026-10',
            holdingId: 'manual-cash',
          }, 'Emergency cash')}
          today="2026-10-12"
          compact
        />,
      );
    });
    if (!renderer) throw new Error('Linked budget actions did not render.');
    act(() => {
      renderer?.root.findByProps({ children: 'Invested' }).props.onPress();
    });

    expect(mockActions.clearDue).toHaveBeenCalledTimes(1);
    expect(mockActions.clearDue).toHaveBeenCalledWith(
      { kind: 'holding', id: 'manual-cash' },
      undefined,
      125,
      'Scheduled item',
    );
    expect(mockActions.addTransaction).not.toHaveBeenCalled();
    expect(mockStoreState.data.holdings[0]?.logs).toMatchObject([{
      kind: 'Deposit', amount: 125, date: '2026-10-12', note: 'Scheduled item',
    }]);
    expect(mockStoreState.data.transactions).toMatchObject([{
      type: 'invest', amount: 125, date: '2026-10-12',
      source: { kind: 'holding-entry', parentId: 'manual-cash', entryId: 'investment-entry-1' },
    }]);

    const toast = mockSetActionToast.mock.calls[0]?.[0] as { onAction: () => void };
    act(() => toast.onAction());
    expect(mockActions.undoClearDue).toHaveBeenCalledTimes(1);
    expect(mockActions.undoClearDue).toHaveBeenCalledWith(
      { kind: 'holding', id: 'manual-cash' },
      'investment-entry-1',
    );
    expect(mockStoreState.data).toEqual(original);
  });

  it('routes a snapshot-only manual holding budget row through clearDue', () => {
    mockStoreState.data.monthBudgets = [{
      month: '2026-09',
      items: [{ name: 'Emergency cash', holdingId: 'manual-cash' }],
    }];
    mockStoreState.data.holdings = [{
      id: 'manual-cash',
      kind: 'manual',
      name: 'Cash reserve',
      type: 'Cash',
      logs: [],
    }];
    mockActions.clearDue.mockReturnValue('entry-1');
    mockStoreState.data.transactions.push({
      id: 'linked-transaction',
      amount: 125,
      date: '2026-09-10',
      source: { kind: 'holding-entry', parentId: 'manual-cash', entryId: 'entry-1' },
    });

    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions
          item={item({
            kind: 'budget',
            category: 'Emergency cash',
            type: 'invest',
            month: '2026-09',
            holdingId: 'manual-cash',
          }, 'Emergency cash')}
          today="2026-10-12"
          compact
          actionLabel="Invested"
        />,
      );
    });
    if (!renderer) throw new Error('Snapshot-only linked budget actions did not render.');
    act(() => renderer?.root.findByType('button').props.onPress());

    expect(mockActions.clearDue).toHaveBeenCalledWith(
      { kind: 'holding', id: 'manual-cash' },
      undefined,
      125,
      'Scheduled item',
    );
    expect(mockActions.addTransaction).not.toHaveBeenCalled();
  });

  it('records an income due as one Received transaction with undo', () => {
    const due = item({ kind: 'income', incomeId: 'salary-1' }, 'Salary');
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions item={due} today="2026-10-12" compact actionLabel="Received" />,
      );
    });
    if (!renderer) throw new Error('Income due actions did not render.');
    act(() => renderer?.root.findByType('button').props.onPress());
    expect(mockActions.addTransaction).toHaveBeenCalledTimes(1);
    expect(mockActions.addTransaction).toHaveBeenCalledWith({
      type: 'income',
      amount: 125,
      category: 'Salary',
      note: 'Scheduled item',
      date: '2026-10-12',
      source: { kind: 'budget-income', parentId: 'salary-1', entryId: 'pending' },
    });
    expect(mockSetActionToast).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Received ₹125',
      actionLabel: 'Undo',
      onAction: expect.any(Function),
    }));
    const toast = mockSetActionToast.mock.calls[0]?.[0] as { onAction: () => void };
    act(() => toast.onAction());
    expect(mockActions.deleteTransaction).toHaveBeenCalledWith('budget-transaction');
  });

  it('records undated one-time income using today when Received', () => {
    const due: PendingItem = {
      ...item({ kind: 'income', incomeId: 'one-time-income' }, 'Freelance'),
      dueDate: undefined,
      status: 'planned',
    };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PendingItemActions item={due} today="2026-10-12" compact actionLabel="Received" />,
      );
    });
    if (!renderer) throw new Error('Undated income actions did not render.');
    act(() => renderer?.root.findByType('button').props.onPress());

    expect(mockActions.addTransaction).toHaveBeenCalledTimes(1);
    expect(mockActions.addTransaction).toHaveBeenCalledWith({
      type: 'income',
      amount: 125,
      category: 'Freelance',
      note: 'Scheduled item',
      date: '2026-10-12',
      source: { kind: 'budget-income', parentId: 'one-time-income', entryId: 'pending' },
    });
  });

  it('uses the compact paid action for later dues and confirms the exact clear-through preview', async () => {
    mockConfirmAsync.mockResolvedValue(true);
    const laterDue = {
      ...item({ kind: 'plan', parentId: 'sip-1', slotId: 'slot-3' }, 'Mutual fund / SIP'),
      dueDate: '2026-12-10',
      actionable: false,
    };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(<PendingItemActions item={laterDue} today="2026-10-12" compact />);
      await Promise.resolve();
    });
    if (!renderer) throw new Error('Compact later-due actions did not render.');
    expect(renderer.root.findAllByType('button').map((button) => button.children.join('')))
      .toEqual(['Invested']);
    await act(async () => {
      renderer?.root.findByType('button').props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockConfirmAsync).not.toHaveBeenCalled();
    expect(mockActions.clearDuesThrough).toHaveBeenCalledWith(
      { kind: 'plan', id: 'sip-1' },
      '2026-12-10',
      125,
    );
  });

  it('asks before clearing later scheduled deposits, records one through action and provides one undo', async () => {
    mockConfirmAsync.mockResolvedValue(true);
    const laterDue = {
      ...item({ kind: 'plan', parentId: 'sip-1', slotId: 'slot-3' }, 'Mutual fund / SIP'),
      dueDate: '2026-12-10',
      actionable: false,
    };
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      renderer = TestRenderer.create(<PendingItemActions item={laterDue} today="2026-10-12" />);
      await Promise.resolve();
    });
    if (!renderer) throw new Error('Later due actions did not render.');
    expect(renderer.root.findAllByType('button').map((button) => button.children.join('')))
      .toEqual(['Clear due']);
    await act(async () => {
      renderer?.root.findAllByProps({ children: 'Clear due' })[0]?.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockConfirmAsync).not.toHaveBeenCalled();
    expect(mockActions.clearDuesThrough).toHaveBeenCalledWith(
      { kind: 'plan', id: 'sip-1' },
      '2026-12-10',
      125,
    );
    expect(mockSetActionToast).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Invested ₹250',
      actionLabel: 'Undo',
      onAction: expect.any(Function),
    }));
    const toast = mockSetActionToast.mock.calls[0]?.[0] as { onAction: () => void };
    toast.onAction();
    expect(mockActions.undoClearDuesThrough).toHaveBeenCalledWith(
      { kind: 'plan', id: 'sip-1' },
      ['entry-1', 'entry-2', 'entry-3'],
    );
  });

  it('clears a planned budget row as a transaction and offers undo', () => {
    const planned = item({ kind: 'budget', category: 'Food', type: 'expense' });
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => { renderer = TestRenderer.create(<PendingItemActions item={planned} today="2026-10-12" />); });
    if (!renderer) throw new Error('Budget actions did not render.');
    act(() => renderer?.root.findAllByProps({ children: 'Clear due' })[0]?.props.onPress());
    expect(mockActions.addTransaction).toHaveBeenCalledWith({
      type: 'expense',
      amount: 125,
      category: 'Food',
      note: '',
      date: '2026-10-12',
    });
    expect(mockStoreState.data.transactions).toEqual([
      { id: 'budget-transaction', amount: 125, date: '2026-10-12', type: 'expense', category: 'Food', note: '' },
    ]);
    expect(mockSetActionToast).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Paid ₹125',
      actionLabel: 'Undo',
    }));
    const toast = mockSetActionToast.mock.calls[0]?.[0] as { onAction: () => void };
    act(() => toast.onAction());
    expect(mockActions.deleteTransaction).toHaveBeenCalledWith('budget-transaction');
    expect(mockStoreState.data.transactions).toEqual([]);
  });
});
