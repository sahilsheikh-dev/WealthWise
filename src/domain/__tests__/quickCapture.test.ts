import {
  buildQuickAddTransactionRoute,
  DEFAULT_QUICK_CAPTURE_ACTIONS,
  parseQuickActionTarget,
  parseQuickCaptureDeepLink,
  QUICK_CAPTURE_NOTIFICATION_ACTION_ID,
  QUICK_CAPTURE_NOTIFICATION_CATEGORY,
  QUICK_CAPTURE_NOTIFICATION_DATA_TYPE,
} from '../quickCapture';

describe('quickCapture domain helpers (P34-B)', () => {
  it('defines the three default app shortcuts for Expense, Income, and Investment', () => {
    expect(DEFAULT_QUICK_CAPTURE_ACTIONS).toEqual([
      {
        id: 'quick-add-expense',
        title: 'Add Expense',
        icon: 'compose',
        params: { type: 'expense' },
      },
      {
        id: 'quick-add-income',
        title: 'Add Income',
        icon: 'add',
        params: { type: 'income' },
      },
      {
        id: 'quick-add-invest',
        title: 'Add Investment',
        icon: 'bookmark',
        params: { type: 'invest' },
      },
    ]);
  });

  it('builds /transaction-form routes with the requested transaction type', () => {
    expect(buildQuickAddTransactionRoute()).toEqual({
      pathname: '/transaction-form',
      params: { type: 'expense' },
    });
    expect(buildQuickAddTransactionRoute('income')).toEqual({
      pathname: '/transaction-form',
      params: { type: 'income' },
    });
    expect(buildQuickAddTransactionRoute('invest')).toEqual({
      pathname: '/transaction-form',
      params: { type: 'invest' },
    });
  });

  it('parses quick action targets from id or params and ignores unknown actions', () => {
    expect(parseQuickActionTarget({ id: 'quick-add-expense', params: { type: 'expense' } })).toBe('expense');
    expect(parseQuickActionTarget({ id: 'quick-add-income', params: null })).toBe('income');
    expect(parseQuickActionTarget({ id: 'quick-add-invest' })).toBe('invest');
    expect(parseQuickActionTarget({ id: 'custom', params: { type: 'income' } })).toBe('income');
    expect(parseQuickActionTarget({ id: 'other', params: { type: 'unknown' } })).toBeNull();
    expect(parseQuickActionTarget(null)).toBeNull();
  });

  it('parses wealthwise:// quick-capture and transaction-form deep links safely', () => {
    expect(parseQuickCaptureDeepLink('wealthwise://quick-capture')).toBe('expense');
    expect(parseQuickCaptureDeepLink('wealthwise://quick-capture?type=income')).toBe('income');
    expect(parseQuickCaptureDeepLink('wealthwise://transaction-form?type=invest')).toBe('invest');
    expect(parseQuickCaptureDeepLink('wealthwise://transaction-form?type=bogus')).toBe('expense');
    expect(parseQuickCaptureDeepLink('wealthwise://settings')).toBeNull();
    expect(parseQuickCaptureDeepLink('https://example.com/quick-capture')).toBeNull();
    expect(parseQuickCaptureDeepLink('')).toBeNull();
    expect(parseQuickCaptureDeepLink(undefined)).toBeNull();
  });

  it('exposes stable notification category and action identifiers', () => {
    expect(QUICK_CAPTURE_NOTIFICATION_CATEGORY).toBe('wealthwise-quick-capture');
    expect(QUICK_CAPTURE_NOTIFICATION_ACTION_ID).toBe('quick-add-transaction');
    expect(QUICK_CAPTURE_NOTIFICATION_DATA_TYPE).toBe('wealthwise-quick-capture');
  });
});
