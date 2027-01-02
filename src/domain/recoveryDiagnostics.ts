import { appDataSchema, SCHEMA_VERSION } from './schemas';
import type { ISODate } from './types';

function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * Builds a privacy-safe diagnostic report from unreadable persisted storage
 * without including any personal financial data (names, amounts, notes, or raw entries).
 */
export function buildSanitizedRecoveryReport(raw: string, generatedAt: ISODate): string {
  const byteLength = utf8Bytes(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return JSON.stringify(
      {
        app: 'wealthwise',
        generatedAt,
        currentSchemaVersion: SCHEMA_VERSION,
        status: 'invalid-json',
        byteLength,
        parseError: error instanceof Error ? error.message : 'Unable to parse JSON',
        containsFinancialData: false,
      },
      null,
      2,
    );
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return JSON.stringify(
      {
        app: 'wealthwise',
        generatedAt,
        currentSchemaVersion: SCHEMA_VERSION,
        status: 'invalid-blob',
        byteLength,
        valueType: Array.isArray(parsed) ? 'array' : typeof parsed,
        containsFinancialData: false,
      },
      null,
      2,
    );
  }

  const envelope = parsed as Record<string, unknown>;
  const state = typeof envelope.state === 'object' && envelope.state !== null && !Array.isArray(envelope.state)
    ? (envelope.state as Record<string, unknown>)
    : null;
  const data = state && typeof state.data === 'object' && state.data !== null && !Array.isArray(state.data)
    ? (state.data as Record<string, unknown>)
    : null;

  const countOf = (key: string) => (data && Array.isArray(data[key]) ? data[key].length : null);
  const holdings = data && Array.isArray(data.holdings) ? data.holdings : [];
  const valuationMethods = Array.from(
    new Set(
      holdings
        .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
        .map((item) => item.valuationMethod)
        .filter((method): method is string => typeof method === 'string'),
    ),
  );

  const validation = data ? appDataSchema.safeParse(data) : null;
  const schemaIssues = validation && !validation.success
    ? validation.error.issues.slice(0, 20).map((issue) => ({
      path: issue.path.join('.'),
      code: issue.code,
      message: issue.message,
    }))
    : [];

  return JSON.stringify(
    {
      app: 'wealthwise',
      generatedAt,
      currentSchemaVersion: SCHEMA_VERSION,
      persistedVersion: typeof envelope.version === 'number' ? envelope.version : null,
      status: data ? (validation?.success ? 'valid-schema' : 'invalid-schema') : 'missing-data',
      byteLength,
      topLevelKeys: Object.keys(envelope),
      dataKeys: data ? Object.keys(data) : [],
      entityCounts: {
        transactions: countOf('transactions'),
        holdings: countOf('holdings'),
        goals: countOf('goals'),
        liabilities: countOf('liabilities'),
        policies: countOf('policies'),
      },
      holdingValuationMethods: valuationMethods,
      schemaIssues,
      containsFinancialData: false,
    },
    null,
    2,
  );
}
