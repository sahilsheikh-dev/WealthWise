import type { ISODate } from './types';

export type SharedPaymentInput = {
  text: string;
  subject?: string;
  imageOnly?: boolean;
  imageUri?: string;
  imageError?: boolean;
};

export type SharedPaymentDraft = {
  type: 'expense' | 'income';
  amount?: number;
  date?: ISODate;
  note?: string;
  category?: string;
  imageOnly?: boolean;
  imageUri?: string;
  imageError?: boolean;
};

const SENSITIVE_OR_NOISE_PATTERNS = [
  /\botp\b/i,
  /\bone[- ]?time\s+password\b/i,
  /\bverification\s+code\b/i,
  /\bsecurity\s+code\b/i,
  /\bdo\s+not\s+share\b/i,
  /\bcvv\b/i,
  /\bmpin\b/i,
  /^contents?\s+hidden$/i,
  /^notification\s+content\s+hidden$/i,
  /^sensitive\s+notification\s+content\s+hidden$/i,
];

const CREDIT_VERBS =
  /\b(?:credited|received(?:\s+from)?|deposited|refund(?:ed)?|cashback\s+credited|added\s+to(?:\s+your)?|money\s+received|payment\s+received)\b/i;
const DEBIT_VERBS =
  /\b(?:debited|auto-?debited|spent|paid|sent|charged|withdrawn|purchased|transferred|deducted|recharged)\b/i;

const AMOUNT_BEFORE_PATTERN =
  /(?:₹|rs\.?:?|inr:?|rupees|\$|usd:?)\s*((?:[0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?))/i;
const AMOUNT_AFTER_PATTERN =
  /\b((?:[0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?))\s*(?:₹|rs\.?|inr|rupees|\$|usd)\b/i;
const AMOUNT_VERB_PATTERN =
  /\b(?:debited|auto-?debited|credited|paid|received|spent|transferred|withdrawn|deposited|amount|amt)\s*(?:by|of|:)?\s*(?:₹|rs\.?:?|inr:?|rupees|\$|usd:?)?\s*((?:[0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?))\b/i;

const MONTHS: Readonly<Record<string, string>> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

const EXPENSE_CATEGORY_RULES: readonly (readonly [string, RegExp])[] = [
  [
    'Food',
    /\b(?:swiggy|zomato|uber\s*eats|dominos|pizza|cafe|restaurant|bakery|starbucks|mcdonald|kfc|dunzo|blinkit|zepto|instamart|bigbasket|grocer(?:y|ies)?|supermarket|dining|biryani|tea|coffee)\b/i,
  ],
  [
    'Transport',
    /\b(?:uber|ola|rapido|metro|irctc|rail(?:way)?|petrol|fuel|diesel|shell|hpcl|bpcl|iocl|fastag|parking|toll|cab|auto|rickshaw)\b/i,
  ],
  [
    'Recharge',
    /\b(?:airtel|jio|vodafone|bsnl|recharge|prepaid|postpaid|dth|tatasky|tata\s*play)\b/i,
  ],
  [
    'Utilities',
    /\b(?:electricity|water\s+bill|gas\s+bill|broadband|wifi|wi-fi|fiber|bescom|tata\s*power|adani\s*(?:gas|electricity)|mahadiscom)\b/i,
  ],
  [
    'Subscriptions',
    /\b(?:netflix|spotify|prime\s*video|amazon\s*prime|hotstar|youtube\s*premium|apple\.com|google\s*play|icloud|subscription)\b/i,
  ],
  [
    'Health',
    /\b(?:apollo|pharmeasy|1mg|netmeds|medplus|pharmacy|hospital|clinic|diagnostic|doctor|medical|medicine)\b/i,
  ],
  [
    'Shopping',
    /\b(?:amazon|flipkart|myntra|ajio|nykaa|meesho|reliance\s*digital|croma|ikea|decathlon|dmart|westside|zudio)\b/i,
  ],
  [
    'Travel',
    /\b(?:makemytrip|goibibo|indigo|air\s*india|vistara|akasa|oyo|airbnb|hotel|flight|airline|booking\.com)\b/i,
  ],
  [
    'Education',
    /\b(?:udemy|coursera|byju|unacademy|school|tuition|college|exam|university|books?)\b/i,
  ],
  [
    'Insurance',
    /\b(?:lic|hdfc\s*life|icici\s*prudential|acko|digit\s*insurance|policy|insurance|premium)\b/i,
  ],
  ['EMI', /\b(?:emi|loan\s*(?:repayment|payment))\b/i],
  ['Rent', /\b(?:rent|nobroker|landlord)\b/i],
];

const INCOME_CATEGORY_RULES: readonly (readonly [string, RegExp])[] = [
  ['Salary', /\b(?:salary|payroll|stipend)\b/i],
  ['Freelance', /\b(?:freelance|consulting|retainer|invoice)\b/i],
  ['Rental', /\b(?:rent(?:al)?\s+income|tenant)\b/i],
  ['Interest', /\b(?:interest\s+credited|interest\s+paid|savings\s+interest|fd\s+interest)\b/i],
  ['Business', /\b(?:business|settlement|merchant\s+payout)\b/i],
];

function isValidCalendarISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso;
}

function extractAmount(combined: string): number | undefined {
  const withoutBalance = combined.replace(
    /\b(?:available\s+balance|avl\.?\s*bal|current\s+balance|bal(?:ance)?)\s*[:.-]?\s*(?:₹|rs\.?:?|inr:?|rupees|\$|usd:?)?\s*[0-9,]+(?:\.[0-9]{1,2})?/gi,
    ' ',
  );
  const match =
    withoutBalance.match(AMOUNT_VERB_PATTERN)
    ?? withoutBalance.match(AMOUNT_BEFORE_PATTERN)
    ?? withoutBalance.match(AMOUNT_AFTER_PATTERN);
  if (!match?.[1]) return undefined;
  const parsed = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.round(parsed * 100) / 100;
}

function extractDate(combined: string): ISODate | undefined {
  const isoMatch = combined.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch?.[1] && isValidCalendarISODate(isoMatch[1])) {
    return isoMatch[1];
  }

  const dmyMatch = combined.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  if (dmyMatch?.[1] && dmyMatch[2] && dmyMatch[3]) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const candidate = `${dmyMatch[3]}-${month}-${day}`;
    if (isValidCalendarISODate(candidate)) return candidate;
  }

  const namedMonthMatch = combined.match(
    /\b(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{4})\b/,
  );
  if (namedMonthMatch?.[1] && namedMonthMatch[2] && namedMonthMatch[3]) {
    const month = MONTHS[namedMonthMatch[2].toLowerCase()];
    if (month) {
      const day = namedMonthMatch[1].padStart(2, '0');
      const candidate = `${namedMonthMatch[3]}-${month}-${day}`;
      if (isValidCalendarISODate(candidate)) return candidate;
    }
  }

  return undefined;
}

function extractDirection(combined: string): 'expense' | 'income' {
  const creditMatch = CREDIT_VERBS.test(combined);
  const debitMatch = DEBIT_VERBS.test(combined);
  if (creditMatch && !debitMatch) return 'income';
  if (creditMatch && debitMatch) {
    const withoutCounterparty = combined
      .replace(/\bcredited\s+to\s+(?:vpa|upi|beneficiary|[a-z0-9._-]+@[a-z]+)\b/gi, ' ')
      .replace(/\b(?:sent|paid)\s+via\b/gi, ' ');
    if (CREDIT_VERBS.test(withoutCounterparty) && !DEBIT_VERBS.test(withoutCounterparty)) {
      return 'income';
    }
  }
  return 'expense';
}

function extractNote(text: string, subject?: string): string | undefined {
  const cleanSubject = subject?.trim() ?? '';
  const cleanText = text.trim();
  const combined = cleanSubject && !cleanText.toLowerCase().includes(cleanSubject.toLowerCase())
    ? `${cleanSubject} ${cleanText}`
    : cleanText;
  const normalized = combined.replace(/\s+/g, ' ').trim();

  const merchantMatch =
    normalized.match(/\b(?:merchant|payee|beneficiary|counterparty)\s*[:=-]\s*([^;|.!]{2,80})/i)
    ?? normalized.match(/\b(?:to|at|from|towards)\s+([^;|.!]{2,80})/i);

  let candidate = merchantMatch?.[1]?.trim() ?? cleanText;
  candidate = candidate
    .replace(/https?:\/\/\S+/gi, '')
    .replace(
      /\s+\b(?:on\s+\d{1,4}[-/]|towards|debited|credited|sent|paid|your|using|with|ref|utr|upi|a\/c|acct|account|xx+\d+|card|rrn|via)\b.*$/i,
      '',
    )
    .replace(/[;|].*$/g, '')
    .replace(/(?:₹|rs\.?:?|inr:?|\$|usd:?)\s*[\d,.]+/gi, '')
    .replace(/\b[\d,.]+\s*(?:₹|rs\.?|inr|\$|usd)\b/gi, '')
    .replace(/\b[x*]+\d{3,}\b/gi, '')
    .replace(/\b\d{6,}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (candidate.length < 2) return undefined;
  return candidate.slice(0, 80);
}

export function inferSharedPaymentCategory(
  combinedText: string,
  type: 'expense' | 'income',
): string | undefined {
  const rules = type === 'income' ? INCOME_CATEGORY_RULES : EXPENSE_CATEGORY_RULES;
  for (const [category, pattern] of rules) {
    if (pattern.test(combinedText)) {
      return category;
    }
  }
  return undefined;
}

export function sanitizeSharedImageUri(uri?: string): string | undefined {
  const trimmed = uri?.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('file://') || lower.startsWith('content://')) {
    return trimmed;
  }
  return undefined;
}

export function parseSharedPaymentText(input: SharedPaymentInput): SharedPaymentDraft | null {
  const text = input.text.trim();
  const subject = input.subject?.trim();
  const combined = subject && !text.toLowerCase().includes(subject.toLowerCase())
    ? `${subject} ${text}`.replace(/\s+/g, ' ').trim()
    : text.replace(/\s+/g, ' ').trim();
  const safeImageUri = sanitizeSharedImageUri(input.imageUri);
  const hasImageContext = Boolean(input.imageOnly || safeImageUri || input.imageError);
  const imageError = input.imageError === true || (Boolean(input.imageUri?.trim()) && !safeImageUri);

  if (!combined) {
    return hasImageContext
      ? {
        type: 'expense',
        imageOnly: true,
        ...(safeImageUri ? { imageUri: safeImageUri } : {}),
        ...(imageError ? { imageError: true } : {}),
      }
      : null;
  }
  if (SENSITIVE_OR_NOISE_PATTERNS.some((pattern) => pattern.test(combined))) {
    return null;
  }

  const type = extractDirection(combined);
  const amount = extractAmount(combined);
  const date = extractDate(combined);
  const note = extractNote(text, subject);
  const category = inferSharedPaymentCategory(combined, type);

  if (amount === undefined && note === undefined && category === undefined && date === undefined) {
    return hasImageContext
      ? {
        type: 'expense',
        imageOnly: true,
        ...(safeImageUri ? { imageUri: safeImageUri } : {}),
        ...(imageError ? { imageError: true } : {}),
      }
      : null;
  }

  return {
    type,
    ...(amount !== undefined ? { amount } : {}),
    ...(date !== undefined ? { date } : {}),
    ...(note !== undefined ? { note } : {}),
    ...(category !== undefined ? { category } : {}),
    ...(safeImageUri ? { imageUri: safeImageUri } : {}),
    ...(input.imageError ? { imageError: true } : {}),
  };
}

export function buildSharedPaymentFormRoute(draft: SharedPaymentDraft): string {
  const params = new URLSearchParams();
  params.set('type', draft.type);
  if (draft.amount !== undefined) params.set('amount', String(draft.amount));
  if (draft.date !== undefined) params.set('date', draft.date);
  if (draft.note !== undefined) params.set('note', draft.note);
  if (draft.category !== undefined) params.set('category', draft.category);
  if (draft.imageOnly) params.set('shareImageOnly', '1');
  if (draft.imageUri) params.set('shareImageUri', draft.imageUri);
  if (draft.imageError) params.set('shareImageError', '1');
  return `/transaction-form?${params.toString().replace(/\+/g, '%20')}`;
}

export function parseSharePaymentDeepLink(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'wealthwise:') return null;
    const target = `${parsed.hostname}${parsed.pathname}`.replace(/^\/+/, '');
    if (target !== 'share-payment') return null;
    const sharedText = parsed.searchParams.get('text')?.trim() ?? '';
    return sharedText.length > 0 ? sharedText : null;
  } catch {
    return null;
  }
}
