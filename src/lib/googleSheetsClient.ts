import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';
import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import {
  assertWorkbookCellLimits,
  GOOGLE_SHEETS_TAB_NAMES,
  type GoogleSheetsChartSpec,
  type GoogleSheetsTabName,
  type GoogleSheetsWorkbook,
} from '../domain/googleSheets';

export const GOOGLE_SHEETS_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const GOOGLE_SHEETS_TOKEN_STORAGE_KEY = 'wealthwise.gsheets.tokens.v1';
const LEGACY_APPS_SCRIPT_SECRET_KEY = 'wealthwise.gsheets.secret.v1';

const GOOGLE_SHEET_MIME_TYPE = 'application/vnd.google-apps.spreadsheet';
const EXCEL_XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_FILES_BASE = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_FILES_URL =
  "https://www.googleapis.com/drive/v3/files?q=(mimeType%3D%27application/vnd.google-apps.spreadsheet%27%20or%20mimeType%3D%27application/vnd.openxmlformats-officedocument.spreadsheetml.sheet%27)%20and%20trashed%3Dfalse&fields=files(id,name,modifiedTime,mimeType,parents)&orderBy=modifiedTime%20desc&pageSize=100&includeItemsFromAllDrives=true&supportsAllDrives=true";

const RAW_FILTER_TABS: readonly GoogleSheetsTabName[] = [
  'Transactions',
  'Assets',
  'AssetLogs',
  'Liabilities',
  'LiabilityPayments',
  'Goals',
  'GoalLinks',
  'Insurance',
  'PolicyPayments',
  'Budget',
  'EmergencyFund',
];

const HIDDEN_META_TABS = new Set<GoogleSheetsTabName>(['_DataChunks', '_SyncMeta']);

export class GoogleSheetsNotConfiguredError extends Error {
  constructor(
    message = 'Google Sheets OAuth client ID is not configured for this build. Set EXPO_PUBLIC_GOOGLE_SHEETS_ANDROID_CLIENT_ID or EXPO_PUBLIC_GOOGLE_SHEETS_IOS_CLIENT_ID.',
  ) {
    super(message);
    this.name = 'GoogleSheetsNotConfiguredError';
  }
}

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
    message = 'Google Sheets access was revoked or permission was denied. Reconnect your Google account.',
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

export type GoogleSheetsOAuthConfig = {
  androidClientId?: string;
  iosClientId?: string;
  webClientId?: string;
  pickerApiKey?: string;
  cloudProjectNumber?: string;
};

export type GoogleSheetsSummary = {
  id: string;
  name: string;
  modifiedTime?: string;
  mimeType?: string;
  parents?: string[];
  isExcelWorkbook?: boolean;
};

export type GoogleSheetsConnectResult = {
  accountEmail?: string;
};

export interface GoogleSheetsClient {
  isConfigured(): boolean;
  isOnline(): Promise<boolean>;
  connect(): Promise<GoogleSheetsConnectResult>;
  disconnect(): Promise<void>;
  listSpreadsheets(): Promise<GoogleSheetsSummary[]>;
  getSpreadsheetMetadata?(spreadsheetId: string): Promise<GoogleSheetsSummary>;
  convertExcelToGoogleSheet?(
    fileId: string,
    originalName?: string,
    parents?: string[],
  ): Promise<GoogleSheetsSummary>;
  convertExcelBytesToGoogleSheet?(
    fileName: string,
    bytes: Uint8Array,
    parents?: string[],
  ): Promise<GoogleSheetsSummary>;
  pickDriveSpreadsheet?(): Promise<GoogleSheetsSummary | null>;
  createSpreadsheet(title: string, workbook: GoogleSheetsWorkbook): Promise<GoogleSheetsSummary>;
  readSpreadsheet(
    spreadsheetId: string,
  ): Promise<Partial<Record<GoogleSheetsTabName, unknown[][]>>>;
  writeSpreadsheet(
    spreadsheetId: string,
    workbook: GoogleSheetsWorkbook,
  ): Promise<{ spreadsheetTitle?: string }>;
}

/** Read public OAuth/Picker configuration from Expo environment variables or app config extra. */
export function readGoogleSheetsOAuthConfig(): GoogleSheetsOAuthConfig {
  const extra = Constants.expoConfig?.extra as
    | { googleSheetsOAuth?: GoogleSheetsOAuthConfig }
    | undefined;
  const fromExtra = extra?.googleSheetsOAuth;
  return {
    androidClientId:
      process.env.EXPO_PUBLIC_GOOGLE_SHEETS_ANDROID_CLIENT_ID?.trim()
      || fromExtra?.androidClientId?.trim()
      || undefined,
    iosClientId:
      process.env.EXPO_PUBLIC_GOOGLE_SHEETS_IOS_CLIENT_ID?.trim()
      || fromExtra?.iosClientId?.trim()
      || undefined,
    webClientId:
      process.env.EXPO_PUBLIC_GOOGLE_SHEETS_WEB_CLIENT_ID?.trim()
      || fromExtra?.webClientId?.trim()
      || undefined,
    pickerApiKey:
      process.env.EXPO_PUBLIC_GOOGLE_PICKER_API_KEY?.trim()
      || fromExtra?.pickerApiKey?.trim()
      || undefined,
    cloudProjectNumber:
      process.env.EXPO_PUBLIC_GOOGLE_CLOUD_PROJECT_NUMBER?.trim()
      || fromExtra?.cloudProjectNumber?.trim()
      || undefined,
  };
}

/** Resolve whether OAuth is configured for the active platform. */
export function resolveSheetsClientIdForPlatform(
  config: GoogleSheetsOAuthConfig,
  platformOS: string = Platform.OS,
): string | undefined {
  if (platformOS === 'android') return config.androidClientId || config.webClientId;
  if (platformOS === 'ios') return config.iosClientId || config.webClientId;
  return config.webClientId;
}

export function isGoogleSheetsOAuthConfigured(
  config: GoogleSheetsOAuthConfig = readGoogleSheetsOAuthConfig(),
  platformOS: string = Platform.OS,
): boolean {
  return Boolean(resolveSheetsClientIdForPlatform(config, platformOS));
}

export function getMissingGoogleSheetsConfigMessage(
  config: GoogleSheetsOAuthConfig = readGoogleSheetsOAuthConfig(),
  platformOS: string = Platform.OS,
): string | null {
  if (isGoogleSheetsOAuthConfigured(config, platformOS)) return null;
  if (platformOS === 'ios') {
    return 'Missing EXPO_PUBLIC_GOOGLE_SHEETS_IOS_CLIENT_ID (or EXPO_PUBLIC_GOOGLE_SHEETS_WEB_CLIENT_ID) in this build.';
  }
  if (platformOS === 'android') {
    return 'Missing EXPO_PUBLIC_GOOGLE_SHEETS_ANDROID_CLIENT_ID (or EXPO_PUBLIC_GOOGLE_SHEETS_WEB_CLIENT_ID) in this build.';
  }
  return 'Missing EXPO_PUBLIC_GOOGLE_SHEETS_WEB_CLIENT_ID in this build.';
}

type StoredSheetsSession = {
  accessToken: string;
  accountEmail?: string;
};

async function readStoredSession(): Promise<StoredSheetsSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(GOOGLE_SHEETS_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSheetsSession>;
    if (!parsed || typeof parsed.accessToken !== 'string' || !parsed.accessToken) return null;
    return { accessToken: parsed.accessToken, accountEmail: parsed.accountEmail };
  } catch {
    return null;
  }
}

async function writeStoredSession(session: StoredSheetsSession): Promise<void> {
  await SecureStore.setItemAsync(GOOGLE_SHEETS_TOKEN_STORAGE_KEY, JSON.stringify(session));
}

async function clearStoredSession(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(GOOGLE_SHEETS_TOKEN_STORAGE_KEY);
    await SecureStore.deleteItemAsync(LEGACY_APPS_SCRIPT_SECRET_KEY);
  } catch {
    // Ignore cleanup errors on disconnect.
  }
}

export function buildAddChartRequest(
  sheetId: number,
  chart: GoogleSheetsChartSpec,
): Record<string, unknown> {
  if (chart.domainRange.startRow >= chart.domainRange.endRow) {
    throw new GoogleSheetsPermanentError(
      `Invalid domainRange for chart "${chart.title}" (${chart.domainRange.startRow} >= ${chart.domainRange.endRow}).`,
    );
  }
  if (chart.seriesRanges.length === 0) {
    throw new GoogleSheetsPermanentError(`Chart "${chart.title}" must define at least one series range.`);
  }

  const toGridRange = (startRow: number, endRow: number, col: number) => ({
    sheetId,
    startRowIndex: startRow,
    endRowIndex: endRow,
    startColumnIndex: col,
    endColumnIndex: col + 1,
  });

  if (chart.chartType === 'PIE') {
    const firstSeries = chart.seriesRanges[0];
    return {
      addChart: {
        chart: {
          spec: {
            title: chart.title,
            pieChart: {
              legendPosition: 'RIGHT_LEGEND',
              domain: {
                sourceRange: {
                  sources: [
                    toGridRange(chart.domainRange.startRow, chart.domainRange.endRow, chart.domainRange.col),
                  ],
                },
              },
              series: {
                sourceRange: {
                  sources: [toGridRange(firstSeries.startRow, firstSeries.endRow, firstSeries.col)],
                },
              },
            },
          },
          position: {
            overlayPosition: {
              anchorCell: {
                sheetId,
                rowIndex: chart.anchorRow,
                columnIndex: chart.anchorCol,
              },
            },
          },
        },
      },
    };
  }

  const targetAxis = chart.chartType === 'BAR' ? 'BOTTOM_AXIS' : 'LEFT_AXIS';
  return {
    addChart: {
      chart: {
        spec: {
          title: chart.title,
          basicChart: {
            chartType: chart.chartType,
            legendPosition: 'BOTTOM_LEGEND',
            domains: [
              {
                domain: {
                  sourceRange: {
                    sources: [
                      toGridRange(chart.domainRange.startRow, chart.domainRange.endRow, chart.domainRange.col),
                    ],
                  },
                },
              },
            ],
            series: chart.seriesRanges.map((s) => ({
              series: {
                sourceRange: {
                  sources: [toGridRange(s.startRow, s.endRow, s.col)],
                },
              },
              targetAxis,
            })),
          },
        },
        position: {
          overlayPosition: {
            anchorCell: {
              sheetId,
              rowIndex: chart.anchorRow,
              columnIndex: chart.anchorCol,
            },
          },
        },
      },
    },
  };
}

export function buildSheetFormattingRequests(
  sheetIdByTitle: Map<string, number>,
  workbook: GoogleSheetsWorkbook,
): Record<string, unknown>[] {
  const requests: Record<string, unknown>[] = [];

  for (const tabName of GOOGLE_SHEETS_TAB_NAMES) {
    const sheetId = sheetIdByTitle.get(tabName);
    if (typeof sheetId !== 'number') continue;
    const rows = workbook.tabs[tabName] ?? [];
    const width = Math.max(1, ...(rows.map((r) => (Array.isArray(r) ? r.length : 0))));
    const frozenRowCount = tabName === 'Dashboard' ? 2 : 1;

    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: { frozenRowCount },
          hidden: HIDDEN_META_TABS.has(tabName),
        },
        fields: 'gridProperties.frozenRowCount,hidden',
      },
    });

    if (!HIDDEN_META_TABS.has(tabName)) {
      requests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 0,
            endRowIndex: tabName === 'Dashboard' ? 2 : 1,
            startColumnIndex: 0,
            endColumnIndex: width,
          },
          cell: {
            userEnteredFormat: {
              textFormat: { bold: true },
              backgroundColor: { red: 0.93, green: 0.96, blue: 0.98 },
            },
          },
          fields: 'userEnteredFormat(textFormat.bold,backgroundColor)',
        },
      });
    }

    if (RAW_FILTER_TABS.includes(tabName) && rows.length > 0) {
      requests.push({
        setBasicFilter: {
          filter: {
            range: {
              sheetId,
              startRowIndex: 0,
              endRowIndex: rows.length,
              startColumnIndex: 0,
              endColumnIndex: width,
            },
          },
        },
      });
    }
  }

  const txSheetId = sheetIdByTitle.get('Transactions');
  const txRows = workbook.tabs.Transactions ?? [];
  if (typeof txSheetId === 'number' && txRows.length > 1) {
    requests.push({
      repeatCell: {
        range: { sheetId: txSheetId, startRowIndex: 1, endRowIndex: txRows.length, startColumnIndex: 1, endColumnIndex: 2 },
        cell: { userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'yyyy-mm-dd' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    });
    requests.push({
      repeatCell: {
        range: { sheetId: txSheetId, startRowIndex: 1, endRowIndex: txRows.length, startColumnIndex: 3, endColumnIndex: 4 },
        cell: { userEnteredFormat: { numberFormat: { type: 'NUMBER', pattern: '#,##0' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    });
  }

  return requests;
}

/** Create the isolated direct Google Sheets API & native Google Sign-In client. */
export function createGoogleSheetsClient(
  oauthConfig: GoogleSheetsOAuthConfig = readGoogleSheetsOAuthConfig(),
  fetchImpl: typeof fetch = fetch,
): GoogleSheetsClient {
  let configuredNative = false;

  const ensureConfiguredNative = () => {
    if (configuredNative) return;
    GoogleSignin.configure({
      scopes: [...GOOGLE_SHEETS_SCOPES],
      ...(oauthConfig.webClientId ? { webClientId: oauthConfig.webClientId } : {}),
      ...(oauthConfig.iosClientId ? { iosClientId: oauthConfig.iosClientId } : {}),
    });
    configuredNative = true;
  };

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

  const getAccessToken = async (): Promise<string> => {
    const stored = await readStoredSession();
    if (stored?.accessToken) return stored.accessToken;
    try {
      ensureConfiguredNative();
      const tokens = await GoogleSignin.getTokens();
      if (tokens.accessToken) {
        await writeStoredSession({ accessToken: tokens.accessToken, accountEmail: stored?.accountEmail });
        return tokens.accessToken;
      }
    } catch {
      // fall through to revoked error
    }
    throw new GoogleSheetsTokenRevokedError();
  };

  const ensureDriveFileScope = async (
    grantedScopes?: readonly string[] | null,
    currentToken?: string,
  ): Promise<string | undefined> => {
    const requiredScope = GOOGLE_SHEETS_SCOPES[0];
    if (Array.isArray(grantedScopes) && grantedScopes.includes(requiredScope)) {
      return currentToken;
    }
    if (typeof GoogleSignin.addScopes === 'function') {
      const addRes = await GoogleSignin.addScopes({ scopes: [...GOOGLE_SHEETS_SCOPES] });
      if (addRes && 'type' in addRes && addRes.type === 'cancelled') {
        throw new GoogleSheetsTokenRevokedError(
          'Google Drive file permission (drive.file) was not granted. Allow Drive file access when signing in.',
        );
      }
      if (
        addRes &&
        'data' in addRes &&
        Array.isArray(addRes.data?.scopes) &&
        !addRes.data.scopes.includes(requiredScope)
      ) {
        throw new GoogleSheetsTokenRevokedError(
          'Google Drive file permission (drive.file) was not granted. Allow Drive file access when signing in.',
        );
      }
    }
    if (currentToken) {
      await GoogleSignin.clearCachedAccessToken(currentToken).catch(() => undefined);
    }
    const refreshed = await GoogleSignin.getTokens();
    return refreshed.accessToken;
  };

  const authorizedFetch = async (
    url: string,
    init?: RequestInit,
    options?: { fileScopedLookup?: boolean },
  ): Promise<Response> => {
    await ensureOnline();
    let token = await getAccessToken();
    const stored = await readStoredSession();

    const doFetch = (bearer: string) =>
      fetchImpl(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${bearer}`,
          ...(init?.headers ?? {}),
        },
      });

    let response = await doFetch(token);
    if (response.status === 401) {
      try {
        ensureConfiguredNative();
        await GoogleSignin.clearCachedAccessToken(token);
        const refreshed = await GoogleSignin.getTokens();
        if (refreshed.accessToken) {
          token = refreshed.accessToken;
          await writeStoredSession({ accessToken: token, accountEmail: stored?.accountEmail });
          response = await doFetch(token);
        }
      } catch {
        await clearStoredSession();
        throw new GoogleSheetsTokenRevokedError();
      }
    }
    if (response.status === 403 && !options?.fileScopedLookup) {
      const detail = typeof response.text === 'function' ? await response.text().catch(() => '') : '';
      const scopeError = /insufficient|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions/i.test(detail);
      if (scopeError) {
        try {
          ensureConfiguredNative();
          const refreshedToken = await ensureDriveFileScope(null, token);
          if (refreshedToken) {
            token = refreshedToken;
            await writeStoredSession({ accessToken: token, accountEmail: stored?.accountEmail });
            response = await doFetch(token);
          }
        } catch {
          await clearStoredSession();
          throw new GoogleSheetsTokenRevokedError(
            'Google Drive file permission (drive.file) is required. Reconnect your Google account and grant Drive file access.',
          );
        }
      } else {
        await clearStoredSession();
        throw new GoogleSheetsTokenRevokedError();
      }
    }
    if (response.status === 401 || (response.status === 403 && !options?.fileScopedLookup)) {
      await clearStoredSession();
      throw new GoogleSheetsTokenRevokedError();
    }
    if (options?.fileScopedLookup && (response.status === 403 || response.status === 404)) {
      throw new GoogleSheetsPermanentError(
        'WealthWise does not have permission to open that file yet under drive.file access. Choose it via Select existing sheet, pick an .xlsx file, or create a New Sheet.',
      );
    }
    if (response.status === 400 || response.status === 404 || response.status === 422) {
      const detail = typeof response.text === 'function' ? await response.text().catch(() => '') : '';
      throw new GoogleSheetsPermanentError(
        `Google Sheets API rejected request (${response.status})${detail ? `: ${detail}` : ''}`,
      );
    }
    if (!response.ok) {
      throw new Error(`Google Sheets request failed (${response.status}).`);
    }
    return response;
  };

  const writeWorkbookToSpreadsheet = async (
    spreadsheetId: string,
    workbook: GoogleSheetsWorkbook,
  ): Promise<{ spreadsheetTitle?: string }> => {
    try {
      assertWorkbookCellLimits(workbook);
    } catch (error) {
      throw new GoogleSheetsPermanentError(
        error instanceof Error ? error.message : 'Google Sheets cell limit exceeded.',
      );
    }

    // 1. Inspect existing sheet tabs, row counts, & Dashboard charts (preserving unrelated user tabs)
    const metaRes = await authorizedFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=properties(title),sheets(properties(sheetId,title,gridProperties(rowCount)),charts(chartId))`,
    );
    const metaJson = (await metaRes.json()) as {
      properties?: { title?: string };
      sheets?: {
        properties?: { sheetId?: number; title?: string; gridProperties?: { rowCount?: number } };
        charts?: { chartId?: number }[];
      }[];
    };
    const existingSheets = metaJson.sheets ?? [];
    const sheetIdByTitle = new Map<string, number>();
    const existingRowCountByTitle = new Map<string, number>();
    const existingChartIds: number[] = [];
    for (const s of existingSheets) {
      const title = s.properties?.title;
      if (title && typeof s.properties?.sheetId === 'number') {
        sheetIdByTitle.set(title, s.properties.sheetId);
        if (typeof s.properties.gridProperties?.rowCount === 'number') {
          existingRowCountByTitle.set(title, s.properties.gridProperties.rowCount);
        }
      }
      if (title === 'Dashboard' && Array.isArray(s.charts)) {
        for (const c of s.charts) {
          if (typeof c.chartId === 'number') existingChartIds.push(c.chartId);
        }
      }
    }

    // 2. Create any missing WealthWise-managed tabs
    const addTabRequests: Record<string, unknown>[] = [];
    for (const tabName of GOOGLE_SHEETS_TAB_NAMES) {
      if (!sheetIdByTitle.has(tabName)) {
        addTabRequests.push({
          addSheet: {
            properties: {
              title: tabName,
              hidden: HIDDEN_META_TABS.has(tabName),
            },
          },
        });
      }
    }
    if (addTabRequests.length > 0) {
      const batchRes = await authorizedFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requests: addTabRequests }),
        },
      );
      const batchJson = (await batchRes.json()) as {
        replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[];
      };
      for (const reply of batchJson.replies ?? []) {
        const props = reply.addSheet?.properties;
        if (props?.title && typeof props.sheetId === 'number') {
          sheetIdByTitle.set(props.title, props.sheetId);
        }
      }
    }

    // 3. Write Dashboard (USER_ENTERED) and raw/meta tabs (RAW) BEFORE clearing trailing rows
    const rawTabs = GOOGLE_SHEETS_TAB_NAMES.filter((name) => name !== 'Dashboard');
    await authorizedFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: rawTabs.map((name) => ({
            range: `${name}!A1`,
            majorDimension: 'ROWS',
            values: workbook.tabs[name],
          })),
        }),
      },
    );

    await authorizedFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: [
            {
              range: 'Dashboard!A1',
              majorDimension: 'ROWS',
              values: workbook.tabs.Dashboard,
            },
          ],
        }),
      },
    );

    // 4. Clear only trailing rows beyond newly written content on WealthWise-managed tabs
    const trailingRanges: string[] = [];
    for (const tabName of GOOGLE_SHEETS_TAB_NAMES) {
      const newRows = workbook.tabs[tabName]?.length ?? 0;
      const oldRows = existingRowCountByTitle.get(tabName) ?? 0;
      if (oldRows > newRows) {
        trailingRanges.push(`${tabName}!A${newRows + 1}:Z${oldRows}`);
      }
    }
    if (trailingRanges.length > 0) {
      await authorizedFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ranges: trailingRanges }),
        },
      );
    }

    // 5. Apply formatting, frozen headers, filters, and Dashboard charts (never swallow chart errors)
    const styleAndChartRequests: Record<string, unknown>[] = [
      ...buildSheetFormattingRequests(sheetIdByTitle, workbook),
      ...existingChartIds.map((objectId) => ({ deleteEmbeddedObject: { objectId } })),
    ];
    const dashboardSheetId = sheetIdByTitle.get('Dashboard');
    if (typeof dashboardSheetId === 'number' && workbook.charts.length > 0) {
      for (const chart of workbook.charts) {
        styleAndChartRequests.push(buildAddChartRequest(dashboardSheetId, chart));
      }
    }
    if (styleAndChartRequests.length > 0) {
      await authorizedFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requests: styleAndChartRequests }),
        },
      );
    }

    return { spreadsheetTitle: metaJson.properties?.title };
  };

  const convertExcelBytesToGoogleSheet = async (
    fileName: string,
    bytes: Uint8Array,
    parents?: string[],
  ): Promise<GoogleSheetsSummary> => {
    const baseName = fileName.replace(/\.xlsx$/i, '').trim() || 'WealthWise Workbook';
    const convertedTitle = `${baseName} (WealthWise)`;
    const boundary = 'wealthwise_xlsx_convert_boundary';
    const metadataPart = JSON.stringify({
      name: convertedTitle,
      mimeType: GOOGLE_SHEET_MIME_TYPE,
      ...(parents && parents.length > 0 ? { parents } : {}),
    });

    const encoder = new TextEncoder();
    const preamble = encoder.encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n--${boundary}\r\nContent-Type: ${EXCEL_XLSX_MIME_TYPE}\r\n\r\n`,
    );
    const epilogue = encoder.encode(`\r\n--${boundary}--`);
    const bodyBytes = new Uint8Array(preamble.length + bytes.byteLength + epilogue.length);
    bodyBytes.set(preamble, 0);
    bodyBytes.set(bytes, preamble.length);
    bodyBytes.set(epilogue, preamble.length + bytes.byteLength);

    const uploadRes = await authorizedFetch(
      `${DRIVE_UPLOAD_BASE}?uploadType=multipart&supportsAllDrives=true&fields=id,name,modifiedTime,mimeType,parents`,
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: bodyBytes,
      },
    );
    const created = (await uploadRes.json()) as {
      id?: string;
      name?: string;
      modifiedTime?: string;
      mimeType?: string;
      parents?: string[];
    };
    if (!created.id) {
      throw new GoogleSheetsPermanentError(
        'Google Drive did not return a converted spreadsheet ID.',
      );
    }
    return {
      id: created.id,
      name: created.name ?? convertedTitle,
      modifiedTime: created.modifiedTime,
      mimeType: created.mimeType ?? GOOGLE_SHEET_MIME_TYPE,
      ...(Array.isArray(created.parents) && created.parents.length > 0 ? { parents: created.parents } : {}),
      isExcelWorkbook: false,
    };
  };

  return {
    isConfigured: () => isGoogleSheetsOAuthConfigured(oauthConfig),
    isOnline,

    async connect(): Promise<GoogleSheetsConnectResult> {
      if (!isGoogleSheetsOAuthConfigured(oauthConfig)) {
        throw new GoogleSheetsNotConfiguredError(
          getMissingGoogleSheetsConfigMessage(oauthConfig) ?? undefined,
        );
      }
      await ensureOnline();
      ensureConfiguredNative();
      try {
        if (Platform.OS === 'android') {
          await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        }
        const signInRes = await GoogleSignin.signIn();
        if (signInRes.type === 'cancelled') {
          throw new Error('Google sign-in was cancelled.');
        }
        let tokens = await GoogleSignin.getTokens();
        if (!tokens.accessToken) {
          throw new GoogleSheetsTokenRevokedError();
        }
        const grantedScopes = signInRes.data?.scopes;
        if (Array.isArray(grantedScopes) && !grantedScopes.includes(GOOGLE_SHEETS_SCOPES[0])) {
          const updatedToken = await ensureDriveFileScope(grantedScopes, tokens.accessToken);
          if (!updatedToken) {
            throw new GoogleSheetsTokenRevokedError(
              'Google Drive file permission (drive.file) was not granted. Allow Drive file access when signing in.',
            );
          }
          tokens = { ...tokens, accessToken: updatedToken };
        }
        const accountEmail = signInRes.data?.user?.email;
        await writeStoredSession({ accessToken: tokens.accessToken, accountEmail });
        return { accountEmail };
      } catch (error) {
        if (isErrorWithCode(error)) {
          if (error.code === statusCodes.SIGN_IN_CANCELLED) {
            throw new Error('Google sign-in was cancelled.');
          }
          if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
            throw new Error('Google Play Services is unavailable on this device.');
          }
          if (error.code === statusCodes.SIGN_IN_REQUIRED) {
            throw new GoogleSheetsTokenRevokedError();
          }
        }
        throw error;
      }
    },

    async disconnect(): Promise<void> {
      await clearStoredSession();
      try {
        ensureConfiguredNative();
        await GoogleSignin.signOut();
      } catch {
        // Ignore native sign-out error when already signed out.
      }
    },

    async listSpreadsheets(): Promise<GoogleSheetsSummary[]> {
      const res = await authorizedFetch(DRIVE_FILES_URL);
      const json = (await res.json()) as {
        files?: { id?: string; name?: string; modifiedTime?: string; mimeType?: string; parents?: string[] }[];
      };
      return (json.files ?? [])
        .filter((f): f is { id: string; name: string; modifiedTime?: string; mimeType?: string; parents?: string[] } =>
          Boolean(f.id && f.name),
        )
        .map((f) => {
          const isExcelWorkbook =
            f.mimeType === EXCEL_XLSX_MIME_TYPE || /\.xlsx$/i.test(f.name);
          return {
            id: f.id,
            name: f.name,
            modifiedTime: f.modifiedTime,
            ...(f.mimeType ? { mimeType: f.mimeType } : {}),
            ...(Array.isArray(f.parents) && f.parents.length > 0 ? { parents: f.parents } : {}),
            ...(isExcelWorkbook ? { isExcelWorkbook: true } : {}),
          };
        });
    },

    async getSpreadsheetMetadata(spreadsheetId: string): Promise<GoogleSheetsSummary> {
      const res = await authorizedFetch(
        `${DRIVE_FILES_BASE}/${encodeURIComponent(spreadsheetId)}?supportsAllDrives=true&fields=id,name,modifiedTime,mimeType,parents`,
        undefined,
        { fileScopedLookup: true },
      );
      const file = (await res.json()) as {
        id?: string;
        name?: string;
        modifiedTime?: string;
        mimeType?: string;
        parents?: string[];
      };
      if (!file.id || !file.name) {
        throw new GoogleSheetsPermanentError('Could not load spreadsheet details from Google Drive.');
      }
      const isExcelWorkbook =
        file.mimeType === EXCEL_XLSX_MIME_TYPE || /\.xlsx$/i.test(file.name);
      if (file.mimeType && file.mimeType !== GOOGLE_SHEET_MIME_TYPE && !isExcelWorkbook) {
        throw new GoogleSheetsPermanentError(
          `Unsupported Google Drive file format (${file.mimeType}). Select a Google Sheet or .xlsx workbook.`,
        );
      }
      return {
        id: file.id,
        name: file.name,
        modifiedTime: file.modifiedTime,
        mimeType: file.mimeType,
        ...(Array.isArray(file.parents) && file.parents.length > 0 ? { parents: file.parents } : {}),
        isExcelWorkbook,
      };
    },

    convertExcelBytesToGoogleSheet,

    async convertExcelToGoogleSheet(
      fileId: string,
      originalName?: string,
      parents?: string[],
    ): Promise<GoogleSheetsSummary> {
      const downloadRes = await authorizedFetch(
        `${DRIVE_FILES_BASE}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
      );
      const buffer = await downloadRes.arrayBuffer();
      return await convertExcelBytesToGoogleSheet(
        originalName ?? 'WealthWise Workbook',
        new Uint8Array(buffer),
        parents,
      );
    },

    async pickDriveSpreadsheet(): Promise<GoogleSheetsSummary | null> {
      await ensureOnline();
      const DocumentPicker = await import('expo-document-picker');
      const { File } = await import('expo-file-system');
      const picked = await DocumentPicker.getDocumentAsync({
        type: [EXCEL_XLSX_MIME_TYPE, 'application/vnd.ms-excel', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.[0]) {
        return null;
      }
      const asset = picked.assets[0];
      const fileName = asset.name ?? 'Workbook.xlsx';
      if (!/\.xlsx$/i.test(fileName) && asset.mimeType !== EXCEL_XLSX_MIME_TYPE) {
        throw new GoogleSheetsPermanentError(
          'Select an .xlsx Excel workbook from Google Drive or your device to convert and link it.',
        );
      }
      const fileHandle = new File(asset.uri);
      try {
        const bytes = await fileHandle.bytes();
        return await convertExcelBytesToGoogleSheet(fileName, bytes);
      } finally {
        try {
          fileHandle.delete();
        } catch {
          // Ignore cache cleanup errors.
        }
      }
    },

    async createSpreadsheet(
      title: string,
      workbook: GoogleSheetsWorkbook,
    ): Promise<GoogleSheetsSummary> {
      try {
        assertWorkbookCellLimits(workbook);
      } catch (error) {
        throw new GoogleSheetsPermanentError(
          error instanceof Error ? error.message : 'Google Sheets cell limit exceeded.',
        );
      }
      const res = await authorizedFetch(SHEETS_API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          properties: { title },
          sheets: GOOGLE_SHEETS_TAB_NAMES.map((tabName) => ({
            properties: {
              title: tabName,
              hidden: HIDDEN_META_TABS.has(tabName),
            },
          })),
        }),
      });
      const created = (await res.json()) as {
        spreadsheetId?: string;
        properties?: { title?: string };
      };
      if (!created.spreadsheetId) {
        throw new Error('Google Sheets did not return a spreadsheet ID.');
      }
      await writeWorkbookToSpreadsheet(created.spreadsheetId, workbook);
      return {
        id: created.spreadsheetId,
        name: created.properties?.title ?? title,
      };
    },

    async readSpreadsheet(
      spreadsheetId: string,
    ): Promise<Partial<Record<GoogleSheetsTabName, unknown[][]>>> {
      const metaRes = await authorizedFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=sheets(properties(title))`,
      );
      const metaJson = (await metaRes.json()) as {
        sheets?: { properties?: { title?: string } }[];
      };
      const existingTitles = new Set(
        (metaJson.sheets ?? []).map((s) => s.properties?.title).filter(Boolean),
      );
      const targetTabs = GOOGLE_SHEETS_TAB_NAMES.filter((name) => existingTitles.has(name));
      if (targetTabs.length === 0) return {};

      const query = targetTabs
        .map((name) => `ranges=${encodeURIComponent(`${name}!A:Z`)}`)
        .join('&');
      const res = await authorizedFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING&${query}`,
      );
      const json = (await res.json()) as {
        valueRanges?: { range?: string; values?: unknown[][] }[];
      };
      const result: Partial<Record<GoogleSheetsTabName, unknown[][]>> = {};
      (json.valueRanges ?? []).forEach((vr, index) => {
        const tabName = targetTabs[index];
        if (tabName && Array.isArray(vr.values)) {
          result[tabName] = vr.values;
        }
      });
      return result;
    },

    async writeSpreadsheet(
      spreadsheetId: string,
      workbook: GoogleSheetsWorkbook,
    ): Promise<{ spreadsheetTitle?: string }> {
      return await writeWorkbookToSpreadsheet(spreadsheetId, workbook);
    },
  };
}
