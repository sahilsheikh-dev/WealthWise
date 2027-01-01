import type { Transaction } from './types';

export interface QuickCaptureActionSpec {
  id: 'quick-add-expense' | 'quick-add-income' | 'quick-add-invest';
  title: string;
  icon: 'compose' | 'add' | 'bookmark';
  params: { type: Transaction['type'] };
}

export const QUICK_CAPTURE_NOTIFICATION_CATEGORY = 'wealthwise-quick-capture';
export const QUICK_CAPTURE_NOTIFICATION_ACTION_ID = 'quick-add-transaction';
export const QUICK_CAPTURE_NOTIFICATION_DATA_TYPE = 'wealthwise-quick-capture';
export const QUICK_CAPTURE_NOTIFICATION_ID = 'wealthwise-quick-capture-persistent';

export const DEFAULT_QUICK_CAPTURE_ACTIONS: readonly QuickCaptureActionSpec[] = [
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
];

function normalizeTransactionType(value: unknown): Transaction['type'] | null {
  if (value === 'expense' || value === 'income' || value === 'invest') return value;
  return null;
}

/**
 * Builds the Expo Router target for opening the transaction form from a quick-capture entry point.
 */
export function buildQuickAddTransactionRoute(type: Transaction['type'] = 'expense') {
  return {
    pathname: '/transaction-form' as const,
    params: { type },
  };
}

export const QUICK_CAPTURE_TYPE_OPTIONS: readonly {
  value: Transaction['type'];
  label: string;
}[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'invest', label: 'Investment' },
];

/**
 * Builds the `wealthwise://quick-capture` URL for iOS Shortcuts, Action Button, Back Tap, and external launchers.
 */
export function buildQuickCaptureShortcutUrl(type: Transaction['type'] = 'expense'): string {
  return `wealthwise://quick-capture?type=${type}`;
}

/**
 * Maps an app-shortcut action payload to a validated transaction type, or null if unrelated.
 */
export function parseQuickActionTarget(
  action: { id?: string; params?: Record<string, unknown> | null } | null | undefined,
): Transaction['type'] | null {
  if (!action) return null;
  const fromParams = normalizeTransactionType(action.params?.type);
  if (fromParams) return fromParams;
  if (action.id === 'quick-add-expense') return 'expense';
  if (action.id === 'quick-add-income') return 'income';
  if (action.id === 'quick-add-invest') return 'invest';
  return null;
}

/**
 * Extracts a quick-add transaction type from a `wealthwise://` quick-capture or transaction-form URL.
 */
export function parseQuickCaptureDeepLink(url: string | null | undefined): Transaction['type'] | null {
  if (!url || !url.startsWith('wealthwise://')) return null;
  const withoutScheme = url.slice('wealthwise://'.length);
  const [pathPart, queryPart = ''] = withoutScheme.split('?');
  const normalizedPath = pathPart.replace(/^\/+/, '').replace(/\/+$/, '');
  if (normalizedPath !== 'quick-capture' && normalizedPath !== 'transaction-form') {
    return null;
  }
  const params = new URLSearchParams(queryPart);
  return normalizeTransactionType(params.get('type')) ?? 'expense';
}

export const SHAKE_G_THRESHOLD = 2.3;
export const SHAKE_COOLDOWN_MS = 2500;

export interface AccelerometerSample {
  x: number;
  y: number;
  z: number;
}

/**
 * Returns true when the 3-axis accelerometer magnitude (in g) exceeds the shake threshold.
 */
export function isShakeSample(sample: AccelerometerSample): boolean {
  const magnitude = Math.sqrt(sample.x ** 2 + sample.y ** 2 + sample.z ** 2);
  return Number.isFinite(magnitude) && magnitude >= SHAKE_G_THRESHOLD;
}

/**
 * Evaluates whether a foreground shake sample should open `/transaction-form` without duplicating routes.
 */
export function shouldTriggerShakeCapture(input: {
  sample: AccelerometerSample;
  nowMs: number;
  lastTriggeredMs: number | null;
  enabled: boolean;
  appState: string;
  pathname: string;
}): boolean {
  if (!input.enabled || input.appState !== 'active') return false;
  if (input.pathname === '/transaction-form') return false;
  if (input.lastTriggeredMs !== null && input.nowMs - input.lastTriggeredMs < SHAKE_COOLDOWN_MS) {
    return false;
  }
  return isShakeSample(input.sample);
}
