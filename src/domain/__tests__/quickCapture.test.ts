import {
  buildQuickAddTransactionRoute,
  buildQuickCaptureShortcutUrl,
  DEFAULT_QUICK_CAPTURE_ACTIONS,
  isShakeSample,
  parseQuickActionTarget,
  parseQuickCaptureDeepLink,
  QUICK_CAPTURE_NOTIFICATION_ACTION_ID,
  QUICK_CAPTURE_NOTIFICATION_CATEGORY,
  QUICK_CAPTURE_NOTIFICATION_DATA_TYPE,
  SHAKE_COOLDOWN_MS,
  SHAKE_G_THRESHOLD,
  shouldTriggerShakeCapture,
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

describe('quickCapture shake detection (P34-C)', () => {
  it('detects deliberate shake magnitudes above threshold and ignores resting gravity', () => {
    expect(SHAKE_G_THRESHOLD).toBeGreaterThan(2);
    expect(isShakeSample({ x: 0, y: 0, z: 1 })).toBe(false);
    expect(isShakeSample({ x: 2.0, y: 1.5, z: 0.5 })).toBe(true);
  });

  it('triggers only when opted in, foreground active, not on /transaction-form, and outside cooldown', () => {
    const strong = { x: 2.2, y: 1.4, z: 0.2 };
    expect(
      shouldTriggerShakeCapture({
        sample: strong,
        nowMs: 10_000,
        lastTriggeredMs: null,
        enabled: true,
        appState: 'active',
        pathname: '/',
      }),
    ).toBe(true);

    expect(
      shouldTriggerShakeCapture({
        sample: strong,
        nowMs: 10_500,
        lastTriggeredMs: 10_000,
        enabled: true,
        appState: 'active',
        pathname: '/',
      }),
    ).toBe(false);

    expect(
      shouldTriggerShakeCapture({
        sample: strong,
        nowMs: 10_000 + SHAKE_COOLDOWN_MS,
        lastTriggeredMs: 10_000,
        enabled: true,
        appState: 'active',
        pathname: '/',
      }),
    ).toBe(true);

    expect(
      shouldTriggerShakeCapture({
        sample: strong,
        nowMs: 20_000,
        lastTriggeredMs: null,
        enabled: false,
        appState: 'active',
        pathname: '/',
      }),
    ).toBe(false);

    expect(
      shouldTriggerShakeCapture({
        sample: strong,
        nowMs: 20_000,
        lastTriggeredMs: null,
        enabled: true,
        appState: 'background',
        pathname: '/',
      }),
    ).toBe(false);

    expect(
      shouldTriggerShakeCapture({
        sample: strong,
        nowMs: 20_000,
        lastTriggeredMs: null,
        enabled: true,
        appState: 'active',
        pathname: '/transaction-form',
      }),
    ).toBe(false);
  });

  it('builds external quick-capture shortcut URLs for Action Button, Back Tap, and Shortcuts (P34-D)', () => {
    expect(buildQuickCaptureShortcutUrl()).toBe('wealthwise://quick-capture?type=expense');
    expect(buildQuickCaptureShortcutUrl('income')).toBe('wealthwise://quick-capture?type=income');
    expect(buildQuickCaptureShortcutUrl('invest')).toBe('wealthwise://quick-capture?type=invest');
  });
});
