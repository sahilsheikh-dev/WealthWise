import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';

import {
  assertWorkbookCellLimits,
  validateAppsScriptWebAppUrl,
  type GoogleSheetsTabName,
  type GoogleSheetsWorkbook,
} from '../domain/googleSheets';

export const GOOGLE_SHEETS_SECRET_STORAGE_KEY = 'wealthwise.gsheets.secret.v1';

export class GoogleSheetsOfflineError extends Error {
  constructor(
    message = 'You are offline. Local changes are saved and queued for Google Sheets.',
  ) {
    super(message);
    this.name = 'GoogleSheetsOfflineError';
  }
}

export class GoogleSheetsTokenRevokedError extends Error {
  constructor(
    message = 'Apps Script rejected the sync secret or access was revoked. Reconnect with the matching Web App URL and secret.',
  ) {
    super(message);
    this.name = 'GoogleSheetsTokenRevokedError';
  }
}

export class GoogleSheetsPermanentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleSheetsPermanentError';
  }
}

export type GoogleSheetsConnectResult = {
  spreadsheetTitle?: string;
};

export interface GoogleSheetsClient {
  isConfigured(): boolean;
  isOnline(): Promise<boolean>;
  connect(webAppUrl: string, syncSecret?: string): Promise<GoogleSheetsConnectResult>;
  disconnect(): Promise<void>;
  readSpreadsheet(
    webAppUrl: string,
  ): Promise<Partial<Record<GoogleSheetsTabName, unknown[][]>>>;
  writeSpreadsheet(
    webAppUrl: string,
    workbook: GoogleSheetsWorkbook,
  ): Promise<{ spreadsheetTitle?: string }>;
}

async function readStoredSecret(): Promise<string | undefined> {
  try {
    const value = await SecureStore.getItemAsync(GOOGLE_SHEETS_SECRET_STORAGE_KEY);
    return value?.trim() || undefined;
  } catch {
    return undefined;
  }
}

async function writeStoredSecret(secret?: string): Promise<void> {
  const trimmed = secret?.trim();
  if (!trimmed) {
    await SecureStore.deleteItemAsync(GOOGLE_SHEETS_SECRET_STORAGE_KEY);
    return;
  }
  await SecureStore.setItemAsync(GOOGLE_SHEETS_SECRET_STORAGE_KEY, trimmed);
}

async function clearStoredSecret(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(GOOGLE_SHEETS_SECRET_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors on disconnect.
  }
}

type AppsScriptResponse = {
  ok?: boolean;
  error?: string;
  spreadsheetTitle?: string;
  tabs?: Partial<Record<GoogleSheetsTabName, unknown[][]>>;
};

/** Create the isolated zero-login Google Apps Script Web App client. */
export function createGoogleSheetsClient(
  fetchImpl: typeof fetch = fetch,
): GoogleSheetsClient {
  const isOnline = async (): Promise<boolean> => {
    try {
      const state = await Network.getNetworkStateAsync();
      return Boolean(state.isConnected) && state.isInternetReachable !== false;
    } catch {
      return false;
    }
  };

  const ensureOnline = async (): Promise<void> => {
    if (!(await isOnline())) {
      throw new GoogleSheetsOfflineError();
    }
  };

  const postToAppsScript = async (
    rawUrl: string,
    payload: Record<string, unknown>,
    explicitSecret?: string,
  ): Promise<AppsScriptResponse> => {
    const validated = validateAppsScriptWebAppUrl(rawUrl);
    if (!validated.ok) {
      throw new Error(validated.message);
    }
    await ensureOnline();
    const syncSecret = explicitSecret !== undefined ? explicitSecret.trim() : await readStoredSecret();
    const res = await fetchImpl(validated.url, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        ...payload,
        ...(syncSecret ? { syncSecret } : {}),
      }),
    });

    if (res.status === 401 || res.status === 403) {
      throw new GoogleSheetsTokenRevokedError();
    }
    if (res.status === 400 || res.status === 404 || res.status === 422) {
      const detail = await res.text().catch(() => '');
      throw new GoogleSheetsPermanentError(
        `Google Apps Script rejected request (${res.status})${detail ? `: ${detail}` : ''}`,
      );
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Google Apps Script request failed: ${res.status}${detail ? ` ${detail}` : ''}`);
    }

    const parsed = (await res.json()) as AppsScriptResponse;
    if (!parsed || parsed.ok === false) {
      if (parsed?.error === 'unauthorized') {
        throw new GoogleSheetsTokenRevokedError();
      }
      const errMsg = parsed?.error || 'Google Apps Script returned an error.';
      if (/50000|Cell limit exceeded|Unsupported action/i.test(errMsg)) {
        throw new GoogleSheetsPermanentError(errMsg);
      }
      throw new Error(errMsg);
    }
    return parsed;
  };

  return {
    isConfigured: () => true,
    isOnline,

    async connect(webAppUrl: string, syncSecret?: string): Promise<GoogleSheetsConnectResult> {
      const validated = validateAppsScriptWebAppUrl(webAppUrl);
      if (!validated.ok) {
        throw new Error(validated.message);
      }
      const trimmedSecret = syncSecret?.trim();
      const response = await postToAppsScript(
        validated.url,
        { action: 'ping' },
        trimmedSecret ?? '',
      );
      await writeStoredSecret(trimmedSecret);
      return {
        spreadsheetTitle: response.spreadsheetTitle,
      };
    },

    async disconnect(): Promise<void> {
      await clearStoredSecret();
    },

    async readSpreadsheet(
      webAppUrl: string,
    ): Promise<Partial<Record<GoogleSheetsTabName, unknown[][]>>> {
      const response = await postToAppsScript(webAppUrl, { action: 'read' });
      return response.tabs ?? {};
    },

    async writeSpreadsheet(
      webAppUrl: string,
      workbook: GoogleSheetsWorkbook,
    ): Promise<{ spreadsheetTitle?: string }> {
      try {
        assertWorkbookCellLimits(workbook);
      } catch (error) {
        throw new GoogleSheetsPermanentError(
          error instanceof Error ? error.message : 'Google Sheets cell limit exceeded.',
        );
      }
      const response = await postToAppsScript(webAppUrl, {
        action: 'write',
        workbook: {
          tabs: workbook.tabs,
          charts: workbook.charts,
          dataHash: workbook.dataHash,
          exportedAt: workbook.exportedAt,
        },
      });
      return { spreadsheetTitle: response.spreadsheetTitle };
    },
  };
}
