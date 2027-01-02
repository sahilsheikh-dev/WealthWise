import { effectiveMonthBudget } from './budget';
import { TRANSACTION_CATEGORIES } from './schemas';
import type { AppData, ISODate } from './types';

export const DRAFT_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;
export const FINGERPRINT_EXPIRY_MS = 24 * 60 * 60 * 1000;
export const MAX_PENDING_DRAFTS = 25;
export const DEDUP_BUCKET_MS = 5 * 60 * 1000;

export type DetectionSourceApp = {
  packageName: string;
  label: string;
};

export type ObservedSourceApp = {
  packageName: string;
  label: string;
  iconUri?: string;
};

export type SourceAppPickerItem = {
  packageName: string;
  label: string;
  trusted: boolean;
  installed: boolean;
  observed: boolean;
  selected: boolean;
  iconUri?: string;
};

export const DEFAULT_DETECTION_SOURCE_APPS: readonly DetectionSourceApp[] = [
  { packageName: 'com.google.android.apps.nbu.paisa.user', label: 'Google Pay' },
  { packageName: 'com.phonepe.app', label: 'PhonePe' },
  { packageName: 'net.one97.paytm', label: 'Paytm' },
  { packageName: 'in.org.npci.upiapp', label: 'BHIM' },
  { packageName: 'in.amazon.mShop.android.shopping', label: 'Amazon Pay' },
  { packageName: 'com.dreamplug.androidapp', label: 'CRED' },
  { packageName: 'money.jupiter', label: 'Jupiter' },
  { packageName: 'com.epifi.paisa', label: 'Fi Money' },
  { packageName: 'indwin.c3.shareapp', label: 'slice' },
  { packageName: 'com.google.android.apps.messaging', label: 'Google Messages' },
  { packageName: 'com.samsung.android.messaging', label: 'Samsung Messages' },
  { packageName: 'com.android.mms', label: 'Android Messages (SMS)' },
  { packageName: 'com.coloros.mms', label: 'OPPO / realme Messages' },
  { packageName: 'com.oplus.mms', label: 'OnePlus / OPlus Messages' },
  { packageName: 'com.oneplus.mms', label: 'OnePlus Messages' },
  { packageName: 'com.miui.mms', label: 'Xiaomi Messages' },
  { packageName: 'com.snapwork.hdfc', label: 'HDFC Bank' },
  { packageName: 'com.csam.icici.bank.imobile', label: 'ICICI iMobile' },
  { packageName: 'com.sbi.lotusintouch', label: 'SBI YONO' },
  { packageName: 'com.axis.mobile', label: 'Axis Mobile' },
  { packageName: 'com.msf.kbank.mobile', label: 'Kotak Mobile Banking' },
];

export const TRUSTED_PACKAGE_SET: ReadonlySet<string> = new Set(
  DEFAULT_DETECTION_SOURCE_APPS.map((item) => item.packageName),
);

export function isTrustedSourcePackage(packageName: string): boolean {
  return TRUSTED_PACKAGE_SET.has(packageName.trim());
}

export function sourceAppLabel(packageName: string): string {
  const match = DEFAULT_DETECTION_SOURCE_APPS.find((item) => item.packageName === packageName);
  return match?.label ?? packageName;
}

export function buildSourceAppPickerItems(input: {
  installedPackages: readonly string[];
  observedApps: readonly ObservedSourceApp[];
  allowedPackages: readonly string[];
  query: string;
}): SourceAppPickerItem[] {
  const installedSet = new Set(input.installedPackages);
  const selectedSet = new Set(input.allowedPackages);
  const observedMap = new Map(input.observedApps.map((app) => [app.packageName, app]));
  const itemsByPkg = new Map<string, SourceAppPickerItem>();

  for (const app of DEFAULT_DETECTION_SOURCE_APPS) {
    const observed = observedMap.get(app.packageName);
    itemsByPkg.set(app.packageName, {
      packageName: app.packageName,
      label: app.label,
      trusted: true,
      installed: installedSet.has(app.packageName) || observed !== undefined,
      observed: observed !== undefined,
      selected: selectedSet.has(app.packageName),
      iconUri: observed?.iconUri,
    });
  }

  for (const observed of input.observedApps) {
    if (itemsByPkg.has(observed.packageName)) continue;
    itemsByPkg.set(observed.packageName, {
      packageName: observed.packageName,
      label: observed.label.trim() || observed.packageName,
      trusted: isTrustedSourcePackage(observed.packageName),
      installed: true,
      observed: true,
      selected: selectedSet.has(observed.packageName),
      iconUri: observed.iconUri,
    });
  }

  for (const pkg of input.allowedPackages) {
    if (itemsByPkg.has(pkg)) continue;
    itemsByPkg.set(pkg, {
      packageName: pkg,
      label: pkg,
      trusted: isTrustedSourcePackage(pkg),
      installed: installedSet.has(pkg),
      observed: false,
      selected: true,
    });
  }

  const trimmedQuery = input.query.trim().toLowerCase();
  const all = [...itemsByPkg.values()].filter((item) => {
    if (!trimmedQuery) return true;
    return (
      item.label.toLowerCase().includes(trimmedQuery) ||
      item.packageName.toLowerCase().includes(trimmedQuery)
    );
  });

  return all.sort((a, b) => {
    if (a.selected !== b.selected) return a.selected ? -1 : 1;
    if (a.installed !== b.installed) return a.installed ? -1 : 1;
    if (a.trusted !== b.trusted) return a.trusted ? -1 : 1;
    return a.label.localeCompare(b.label);
  });
}

export type RawDetectedNotification = {
  packageName: string;
  title: string;
  text: string;
  postedAtMs: number;
};

export type PendingTransactionDraft = {
  id: string;
  type: 'expense' | 'income';
  amount: number;
  date: ISODate;
  suggestedNote: string;
  sourcePackage: string;
  confidence: 'high' | 'medium';
  fingerprint: string;
  createdAtMs: number;
  expiresAtMs: number;
};

export function isReviewableTransactionDraft(
  draft: Partial<PendingTransactionDraft> | null | undefined,
): draft is PendingTransactionDraft {
  if (!draft) return false;
  const date = draft.date;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  return typeof draft.id === 'string'
    && draft.id.trim().length > 0
    && (draft.type === 'expense' || draft.type === 'income')
    && typeof draft.amount === 'number'
    && Number.isFinite(draft.amount)
    && draft.amount > 0
    && Number.isFinite(parsedDate.getTime())
    && parsedDate.toISOString().slice(0, 10) === date
    && typeof draft.suggestedNote === 'string'
    && draft.suggestedNote.trim().length > 0
    && draft.suggestedNote.length <= 80
    && typeof draft.sourcePackage === 'string'
    && draft.sourcePackage.trim().length > 0;
}

export type SeenDetectionFingerprint = {
  fingerprint: string;
  seenAtMs: number;
};

const HIDDEN_PATTERNS = [
  /^contents?\s+hidden$/i,
  /^notification\s+content\s+hidden$/i,
  /^sensitive\s+notification\s+content\s+hidden$/i,
  /^\d+\s+new\s+messages?$/i,
];

const IGNORE_PATTERNS = [
  /\botp\b/i,
  /\bone[- ]?time\s+password\b/i,
  /\bverification\s+code\b/i,
  /\bsecurity\s+code\b/i,
  /\bdo\s+not\s+share\b/i,
  /\bcvv\b/i,
  /\bmpin\b/i,
  /\bpre[- ]?approved\b/i,
  /\bapply\s+now\b/i,
  /\bcashback\s+up\s+to\b/i,
  /\bwin\s+up\s+to\b/i,
  /\b(?:avail|get|flat|up\s+to)\s+(?:\d+%\s+)?discount\b/i,
  /\bdiscount\s+(?:code|coupon|offer)\b/i,
  /\b(?:voucher|coupon|gift\s+card|scratch\s+card|promo\s*code|referral\s+bonus|refer\s*(?:&|and)\s*earn|reward\s+points|supercoins?)\b/i,
  /\b(?:get|earn|win|avail|claim|unlock|grab)\s+(?:assured\s+)?(?:up\s+to\s+)?(?:(?:₹|rs\.?:?|inr:?|\$)\s*[0-9,.]+|\d+%)\s*(?:cashback|reward|off|discount)\b/i,
  /\b(?:get|earn|win|avail|claim|unlock|grab)\s+(?:assured\s+)?(?:up\s+to\s+)?cashback\b/i,
  /\bcashback\s+(?:offer|up\s+to|on\s+(?:your\s+)?next|when\s+you|if\s+you|worth|waiting|reward)\b/i,
  /\b(?:eligible\s+for|flat|assured)\s+(?:(?:₹|rs\.?:?|inr:?|\$)\s*[0-9,.]+|\d+%)\s*cashback\b/i,
  /\b(?:limited\s+(?:time|period)\s+offer|special\s+offer|exclusive\s+offer|cashback\s+offer|min(?:imum)?\s+(?:spend|order|transaction)|valid\s+(?:till|until))\b/i,
  /\bfailed\b/i,
  /\bdeclined\b/i,
  /\bunsuccessful\b/i,
  /\bcould\s+not\s+be\s+completed\b/i,
  /\b(?:not|never)\s+(?:yet\s+)?(?:been\s+)?(?:debited|credited|paid|received|deposited|completed|processed|successful)\b/i,
  /\b(?:pending|in\s+progress|processing|under\s+process|reversed|reversal|cancelled|canceled|voided|on\s+hold|due)\b/i,
  /\b(?:will|may|might|scheduled\s+to)\s+(?:be\s+)?(?:debited|charged|deducted|paid)\b/i,
  /\brequest\s+for\b/i,
  /\brequested\s+(?:rs\.?|inr|₹|\$)/i,
  /\bpayment\s+request\b/i,
];

const CREDIT_VERBS = /\b(?:credited|received(?:\s+from)?|deposited|refund(?:ed)?|cashback\s+credited|added\s+to(?:\s+your)?|money\s+received|payment\s+received)\b/i;
const DEBIT_VERBS = /\b(?:debited|auto-?debited|spent|paid|sent|charged|withdrawn|purchased|transferred|deducted|recharged)\b/i;
const BALANCE_ONLY = /\b(?:available\s+balance|avl\.?\s*bal|current\s+balance)\b/i;

const AMOUNT_BEFORE_PATTERN = /(?:₹|rs\.?:?|inr:?|rupees|\$|usd:?)\s*((?:[0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?))/i;
const AMOUNT_AFTER_PATTERN = /\b((?:[0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?))\s*(?:₹|rs\.?|inr|rupees|\$|usd)\b/i;
const AMOUNT_VERB_PATTERN = /\b(?:debited|auto-?debited|credited|paid|received|spent|transferred|withdrawn|deposited)\s*(?:by|of|for|:)?\s*(?:₹|rs\.?:?|inr:?|rupees|\$|usd:?)?\s*((?:[0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?))\b/i;

function extractAmount(combined: string): number | null {
  const withoutBalance = combined.replace(
    /\b(?:available\s+balance|avl\.?\s*bal|current\s+balance|closing\s+balance|bal(?:ance)?)\s*[:.-]?\s*(?:₹|rs\.?:?|inr:?|rupees|\$|usd:?)?\s*[0-9,]+(?:\.[0-9]{1,2})?/gi,
    ' ',
  );
  const match =
    withoutBalance.match(AMOUNT_VERB_PATTERN)
    ?? withoutBalance.match(AMOUNT_BEFORE_PATTERN)
    ?? withoutBalance.match(AMOUNT_AFTER_PATTERN);
  if (!match?.[1]) return null;
  const parsed = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function fnv1a64Hex(input: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

function toISODateLocal(ms: number): ISODate {
  const date = new Date(ms);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractSuggestedNote(title: string, text: string, type: 'expense' | 'income'): string {
  const combined = `${title} ${text}`.replace(/\s+/g, ' ').trim();
  const merchantMatch =
    combined.match(/\b(?:merchant|payee|beneficiary|counterparty)\s*[:=-]\s*([^;|.!]{2,80})/i)
    ?? combined.match(/\b(?:to|at|from|via|towards)\s+([^;|.!]{2,80})/i);
  let candidate = merchantMatch?.[1]?.trim() ?? title.trim();
  candidate = candidate
    .replace(/\s+\b(?:debited|credited|sent|paid|your|on|using|with|ref|utr|upi|a\/c|acct|account|xx+\d+|card|rrn)\b.*$/i, '')
    .replace(/[;|].*$/g, '')
    .replace(/(?:₹|rs\.?|inr|\$|usd)\s*[\d,.]+/gi, '')
    .replace(/\b\d{6,}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!candidate || candidate.length < 2) {
    candidate = type === 'income' ? 'Detected credit' : 'Detected payment';
  }
  return candidate.slice(0, 80);
}

export function computeDetectionFingerprint(params: {
  type: 'expense' | 'income';
  amount: number;
  postedAtMs: number;
  suggestedNote: string;
}): string {
  const bucket = Math.floor(params.postedAtMs / DEDUP_BUCKET_MS);
  const normalizedNote = params.suggestedNote.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24);
  const cents = Math.round(params.amount * 100);
  return fnv1a64Hex(`${params.type}|${cents}|${bucket}|${normalizedNote}`);
}

export function parseTransactionNotification(
  input: RawDetectedNotification,
  nowMs: number,
  draftId: string,
): PendingTransactionDraft | null {
  const title = input.title.trim();
  const text = input.text.trim();
  const combined = `${title} ${text}`.replace(/\s+/g, ' ').trim();

  if (!combined || !input.packageName.trim()) return null;
  if (HIDDEN_PATTERNS.some((pattern) => pattern.test(title) || pattern.test(text))) return null;
  if (IGNORE_PATTERNS.some((pattern) => pattern.test(combined))) return null;
  if (/\b(?:payment|transaction|transfer|purchase)\s+(?:is\s+)?(?:due|pending|processing|reversed|cancelled|canceled)\b/i.test(combined)) return null;

  const creditMatch = CREDIT_VERBS.test(combined);
  const debitMatch = DEBIT_VERBS.test(combined);
  if (!creditMatch && !debitMatch) {
    if (BALANCE_ONLY.test(combined)) return null;
    return null;
  }

  let isCredit = creditMatch;
  if (creditMatch && debitMatch) {
    const withoutCounterparty = combined
      .replace(/\bcredited\s+to\s+(?:vpa|upi|beneficiary|[a-z0-9._-]+@[a-z]+)\b/gi, ' ')
      .replace(/\b(?:sent|paid)\s+via\b/gi, ' ');
    const cleanedCredit = CREDIT_VERBS.test(withoutCounterparty);
    const cleanedDebit = DEBIT_VERBS.test(withoutCounterparty);
    if ((cleanedCredit && cleanedDebit) || (!cleanedCredit && !cleanedDebit)) {
      return null;
    }
    isCredit = cleanedCredit;
  }

  const parsedAmount = extractAmount(combined);
  if (parsedAmount === null) return null;

  const type: 'expense' | 'income' = isCredit ? 'income' : 'expense';
  const postedAtMs = Number.isFinite(input.postedAtMs) && input.postedAtMs > 0 ? input.postedAtMs : nowMs;
  const suggestedNote = extractSuggestedNote(title, text, type);
  const fingerprint = computeDetectionFingerprint({
    type,
    amount: parsedAmount,
    postedAtMs,
    suggestedNote,
  });

  const draft: PendingTransactionDraft = {
    id: draftId,
    type,
    amount: Math.round(parsedAmount * 100) / 100,
    date: toISODateLocal(postedAtMs),
    suggestedNote,
    sourcePackage: input.packageName.trim(),
    confidence: title.length > 0 && text.length > 0 ? 'high' : 'medium',
    fingerprint,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + DRAFT_EXPIRY_MS,
  };
  return isReviewableTransactionDraft(draft) ? draft : null;
}

export function pruneExpiredDetectionState(
  drafts: readonly PendingTransactionDraft[],
  seenFingerprints: readonly SeenDetectionFingerprint[],
  nowMs: number,
): {
  drafts: PendingTransactionDraft[];
  seenFingerprints: SeenDetectionFingerprint[];
} {
  return {
    drafts: drafts.filter(
      (draft) => draft.expiresAtMs > nowMs && isReviewableTransactionDraft(draft),
    ),
    seenFingerprints: seenFingerprints.filter(
      (entry) => nowMs - entry.seenAtMs <= FINGERPRINT_EXPIRY_MS,
    ),
  };
}

export function reconcileTransactionDrafts(
  existingDrafts: readonly PendingTransactionDraft[],
  existingSeen: readonly SeenDetectionFingerprint[],
  incoming: readonly RawDetectedNotification[],
  nowMs: number,
  createId: (index: number) => string,
): {
  drafts: PendingTransactionDraft[];
  seenFingerprints: SeenDetectionFingerprint[];
  addedDrafts: PendingTransactionDraft[];
} {
  const pruned = pruneExpiredDetectionState(existingDrafts, existingSeen, nowMs);
  const seenSet = new Set(pruned.seenFingerprints.map((item) => item.fingerprint));
  for (const draft of pruned.drafts) {
    seenSet.add(draft.fingerprint);
  }

  const addedDrafts: PendingTransactionDraft[] = [];
  const nextSeen = [...pruned.seenFingerprints];

  incoming.forEach((raw, index) => {
    const parsed = parseTransactionNotification(raw, nowMs, createId(index));
    if (!parsed) return;
    if (seenSet.has(parsed.fingerprint)) return;
    seenSet.add(parsed.fingerprint);
    addedDrafts.push(parsed);
    nextSeen.push({ fingerprint: parsed.fingerprint, seenAtMs: nowMs });
  });

  const combinedDrafts = [...addedDrafts.reverse(), ...pruned.drafts].slice(0, MAX_PENDING_DRAFTS);
  return {
    drafts: combinedDrafts,
    seenFingerprints: nextSeen,
    addedDrafts,
  };
}

export function incomeCategoriesForTransaction(
  data: AppData,
  month: string,
  today: ISODate,
): string[] {
  const { budget } = effectiveMonthBudget(data, month, today);
  const monthIncomeNames = (budget?.incomes ?? [])
    .map((item) => item.name.trim())
    .filter(Boolean);
  const planIncomeNames = (data.budgetPlan?.incomes ?? [])
    .map((item) => item.name.trim())
    .filter(Boolean);
  return [...new Set([
    'Salary',
    ...monthIncomeNames,
    ...planIncomeNames,
    'Withdrawal',
  ])];
}
