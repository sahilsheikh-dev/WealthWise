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
  GOOGLE_SHEETS_TAB_NAMES,
  type GoogleSheetsChartSpec,
  type GoogleSheetsTabName,
  type GoogleSheetsWorkbook,
} from '../domain/googleSheets';

export const GOOGLE_SHEETS_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const GOOGLE_SHEETS_TOKEN_STORAGE_KEY = 'wealthwise.gsheets.tokens.v1';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_FILES_URL =
  "https://www.googleapis.com/drive/v3/files?q=mimeType%3D%27application/vnd.google-apps.spreadsheet%27%20and%20trashed%3Dfalse&fields=files(id,name,modifiedTime)&orderBy=modifiedTime%20desc&pageSize=25";

export class GoogleSheetsNotConfiguredError extends Error {
  constructor(
    message = 'Google Sheets OAuth client ID is not configured for this build. Set EXPO_PUBLIC_GOOGLE_SHEETS_ANDROID_CLIENT_ID (or iOS/Web client ID) to enable Google Sheets sign-in.',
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

export type GoogleSheetsOAuthConfig = {
  androidClientId?: string;
  iosClientId?: string;
  webClientId?: string;
};

export type GoogleSheetsSummary = {
  id: string;
  name: string;
  modifiedTime?: string;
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
  createSpreadsheet(title: string, workbook: GoogleSheetsWorkbook): Promise<GoogleSheetsSummary>;
  readSpreadsheet(
    spreadsheetId: string,
  ): Promise<Partial<Record<GoogleSheetsTabName, unknown[][]>>>;
  writeSpreadsheet(spreadsheetId: string, workbook: GoogleSheetsWorkbook): Promise<void>;
}

/** Read public OAuth client IDs from Expo environment variables or app config extra. */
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
  await SecureStore.deleteItemAsync(GOOGLE_SHEETS_TOKEN_STORAGE_KEY);
}

function buildAddChartRequest(sheetId: number, chart: GoogleSheetsChartSpec): Record<string, unknown> {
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
              series: firstSeries
                ? {
                    sourceRange: {
                      sources: [toGridRange(firstSeries.startRow, firstSeries.endRow, firstSeries.col)],
                    },
                  }
                : undefined,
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
              targetAxis: 'LEFT_AXIS',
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

/** Create the isolated Google Sheets & native Google Sign-In client. */
export function createGoogleSheetsClient(
  oauthConfig: GoogleSheetsOAuthConfig = readGoogleSheetsOAuthConfig(),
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
        await writeStoredSession({ accessToken: tokens.accessToken });
        return tokens.accessToken;
      }
    } catch {
      // fall through to revoked error
    }
    throw new GoogleSheetsTokenRevokedError();
  };

  const authorizedFetch = async (url: string, init?: RequestInit): Promise<Response> => {
    await ensureOnline();
    let token = await getAccessToken();

    const doFetch = (bearer: string) =>
      fetch(url, {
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
          await writeStoredSession({ accessToken: token });
          response = await doFetch(token);
        }
      } catch {
        await clearStoredSession();
        throw new GoogleSheetsTokenRevokedError();
      }
    }
    if (response.status === 401 || response.status === 403) {
      await clearStoredSession();
      throw new GoogleSheetsTokenRevokedError();
    }
    if (!response.ok) {
      throw new Error(`Google Sheets request failed (${response.status}).`);
    }
    return response;
  };

  const writeWorkbookToSpreadsheet = async (
    spreadsheetId: string,
    workbook: GoogleSheetsWorkbook,
  ): Promise<void> => {
    // 1. Inspect existing sheet tabs & charts
    const metaRes = await authorizedFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=sheets(properties(sheetId,title),charts(chartId))`,
    );
    const metaJson = (await metaRes.json()) as {
      sheets?: { properties?: { sheetId?: number; title?: string }; charts?: { chartId?: number }[] }[];
    };
    const existingSheets = metaJson.sheets ?? [];
    const sheetIdByTitle = new Map<string, number>();
    const existingChartIds: number[] = [];
    for (const s of existingSheets) {
      if (s.properties?.title && typeof s.properties.sheetId === 'number') {
        sheetIdByTitle.set(s.properties.title, s.properties.sheetId);
      }
      if (s.properties?.title === 'Dashboard' && Array.isArray(s.charts)) {
        for (const c of s.charts) {
          if (typeof c.chartId === 'number') existingChartIds.push(c.chartId);
        }
      }
    }

    // 2. Create any missing tabs and remove old Dashboard charts before re-adding
    const batchRequests: Record<string, unknown>[] = [];
    for (const tabName of GOOGLE_SHEETS_TAB_NAMES) {
      if (!sheetIdByTitle.has(tabName)) {
        batchRequests.push({
          addSheet: {
            properties: {
              title: tabName,
              hidden: tabName === '_SyncMeta',
            },
          },
        });
      }
    }
    for (const chartId of existingChartIds) {
      batchRequests.push({ deleteEmbeddedObject: { objectId: chartId } });
    }
    if (batchRequests.length > 0) {
      const batchRes = await authorizedFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requests: batchRequests }),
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

    // 3. Clear existing tab values to avoid stale rows after deletions
    await authorizedFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ranges: GOOGLE_SHEETS_TAB_NAMES.map((name) => `${name}!A:Z`),
        }),
      },
    );

    // 4. Write all tabs atomically via values:batchUpdate
    await authorizedFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: GOOGLE_SHEETS_TAB_NAMES.map((name) => ({
            range: `${name}!A1`,
            majorDimension: 'ROWS',
            values: workbook.tabs[name],
          })),
        }),
      },
    );

    // 5. Add Dashboard charts
    const dashboardSheetId = sheetIdByTitle.get('Dashboard');
    if (typeof dashboardSheetId === 'number' && workbook.charts.length > 0) {
      await authorizedFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requests: workbook.charts.map((c) => buildAddChartRequest(dashboardSheetId, c)),
          }),
        },
      );
    }
  };

  return {
    isConfigured: () => isGoogleSheetsOAuthConfigured(oauthConfig),
    isOnline,

    async connect(): Promise<GoogleSheetsConnectResult> {
      if (!isGoogleSheetsOAuthConfigured(oauthConfig)) {
        throw new GoogleSheetsNotConfiguredError();
      }
      await ensureOnline();
      ensureConfiguredNative();

      try {
        if (Platform.OS === 'android') {
          await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
        }
        const response = await GoogleSignin.signIn();
        if (response.type !== 'success') {
          throw new Error('Google Sheets sign-in was cancelled.');
        }
        const tokens = await GoogleSignin.getTokens();
        if (!tokens.accessToken) {
          throw new Error('Google Sheets sign-in did not return an access token.');
        }
        const accountEmail = response.data.user.email;
        await writeStoredSession({ accessToken: tokens.accessToken, accountEmail });
        return { accountEmail };
      } catch (error) {
        if (isErrorWithCode(error)) {
          if (error.code === statusCodes.SIGN_IN_CANCELLED) {
            throw new Error('Google Sheets sign-in was cancelled.');
          }
          if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
            throw new Error('Google Play Services are required for Google Sign-In.');
          }
        }
        throw error;
      }
    },

    async disconnect(): Promise<void> {
      try {
        ensureConfiguredNative();
        await GoogleSignin.revokeAccess();
        await GoogleSignin.signOut();
      } catch {
        // Always clear local session even if remote revocation/sign-out fails offline.
      } finally {
        await clearStoredSession();
      }
    },

    async listSpreadsheets(): Promise<GoogleSheetsSummary[]> {
      const res = await authorizedFetch(DRIVE_FILES_URL);
      const body = (await res.json()) as { files?: GoogleSheetsSummary[] };
      return Array.isArray(body.files) ? body.files : [];
    },

    async createSpreadsheet(
      title: string,
      workbook: GoogleSheetsWorkbook,
    ): Promise<GoogleSheetsSummary> {
      const res = await authorizedFetch(SHEETS_API_BASE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          properties: { title },
          sheets: GOOGLE_SHEETS_TAB_NAMES.map((name) => ({
            properties: { title: name, hidden: tabIsHidden(name) },
          })),
        }),
      });
      const created = (await res.json()) as {
        spreadsheetId: string;
        properties?: { title?: string };
      };
      await writeWorkbookToSpreadsheet(created.spreadsheetId, workbook);
      return {
        id: created.spreadsheetId,
        name: created.properties?.title ?? title,
      };
    },

    async readSpreadsheet(
      spreadsheetId: string,
    ): Promise<Partial<Record<GoogleSheetsTabName, unknown[][]>>> {
      const rangesQuery = GOOGLE_SHEETS_TAB_NAMES.map(
        (name) => `ranges=${encodeURIComponent(`${name}!A:Z`)}`,
      ).join('&');
      const res = await authorizedFetch(
        `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${rangesQuery}`,
      );
      const body = (await res.json()) as {
        valueRanges?: { range?: string; values?: unknown[][] }[];
      };
      const result: Partial<Record<GoogleSheetsTabName, unknown[][]>> = {};
      for (const vr of body.valueRanges ?? []) {
        const rangeName = vr.range?.split('!')[0]?.replace(/^'|'$/g, '') as
          | GoogleSheetsTabName
          | undefined;
        if (rangeName && GOOGLE_SHEETS_TAB_NAMES.includes(rangeName)) {
          result[rangeName] = Array.isArray(vr.values) ? vr.values : [];
        }
      }
      return result;
    },

    writeSpreadsheet: writeWorkbookToSpreadsheet,
  };
}

function tabIsHidden(name: GoogleSheetsTabName): boolean {
  return name === '_SyncMeta';
}
