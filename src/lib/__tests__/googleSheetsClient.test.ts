import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';

import { buildSheetsExportWorkbook, GOOGLE_SHEETS_TAB_NAMES } from '../../domain/googleSheets';
import { emptyAppData } from '../../domain/actions';
import {
  buildAddChartRequest,
  buildSheetFormattingRequests,
  createGoogleSheetsClient,
  getMissingGoogleSheetsConfigMessage,
  GOOGLE_SHEETS_SCOPES,
  GOOGLE_SHEETS_TOKEN_STORAGE_KEY,
  GoogleSheetsNotConfiguredError,
  GoogleSheetsOfflineError,
  GoogleSheetsPermanentError,
  GoogleSheetsTokenRevokedError,
  isGoogleSheetsOAuthConfigured,
  resolveSheetsClientIdForPlatform,
} from '../googleSheetsClient';

jest.mock('expo-network', () => ({
  getNetworkStateAsync: jest.fn(async () => ({
    isConnected: true,
    isInternetReachable: true,
  })),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const OAUTH_CONFIG = {
  androidClientId: 'android-client-id.apps.googleusercontent.com',
  iosClientId: 'ios-client-id.apps.googleusercontent.com',
};

type FetchMock = NonNullable<Parameters<typeof createGoogleSheetsClient>[1]>;

describe('googleSheetsClient (direct Google Sheets API & native OAuth)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
  });

  it('resolves platform-specific OAuth configuration and reports missing variable names clearly', () => {
    expect(resolveSheetsClientIdForPlatform(OAUTH_CONFIG, 'android')).toBe(OAUTH_CONFIG.androidClientId);
    expect(resolveSheetsClientIdForPlatform(OAUTH_CONFIG, 'ios')).toBe(OAUTH_CONFIG.iosClientId);
    expect(resolveSheetsClientIdForPlatform({}, 'android')).toBeUndefined();
    expect(isGoogleSheetsOAuthConfigured({}, 'android')).toBe(false);
    expect(getMissingGoogleSheetsConfigMessage({}, 'android')).toContain(
      'EXPO_PUBLIC_GOOGLE_SHEETS_ANDROID_CLIENT_ID',
    );
    expect(getMissingGoogleSheetsConfigMessage({}, 'ios')).toContain(
      'EXPO_PUBLIC_GOOGLE_SHEETS_IOS_CLIENT_ID',
    );
    expect(GOOGLE_SHEETS_SCOPES).toEqual([
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/drive.readonly',
    ]);
  });

  it('connects via native Google Sign-In, stores token in SecureStore, and disconnects cleanly', async () => {
    const client = createGoogleSheetsClient(OAUTH_CONFIG);
    expect(client.isConfigured()).toBe(true);

    const res = await client.connect();
    expect(res).toEqual({ accountEmail: 'user@example.com' });
    expect(GoogleSignin.configure).toHaveBeenCalledWith(
      expect.objectContaining({
        scopes: [...GOOGLE_SHEETS_SCOPES],
        iosClientId: OAUTH_CONFIG.iosClientId,
      }),
    );
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      GOOGLE_SHEETS_TOKEN_STORAGE_KEY,
      JSON.stringify({ accessToken: 'mock-access-token', accountEmail: 'user@example.com' }),
    );

    await client.disconnect();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(GOOGLE_SHEETS_TOKEN_STORAGE_KEY);
    expect(GoogleSignin.signOut).toHaveBeenCalled();
  });

  it('throws GoogleSheetsNotConfiguredError when OAuth client ID is missing', async () => {
    const client = createGoogleSheetsClient({});
    expect(client.isConfigured()).toBe(false);
    await expect(client.connect()).rejects.toBeInstanceOf(GoogleSheetsNotConfiguredError);
  });

  it('creates a spreadsheet, lists drive.file spreadsheets, reads tabs, and preserves unrelated user tabs', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ accessToken: 'token-1', accountEmail: 'user@example.com' }),
    );
    const wb = buildSheetsExportWorkbook(emptyAppData('2026-12-01'), '2026-12-13T06:00:00.000Z');

    const mockFetch = jest
      .fn<Promise<unknown>, [string, RequestInit?]>()
      // 1. listSpreadsheets
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          files: [{ id: 'sheet-1', name: 'WealthWise Finance', modifiedTime: '2026-12-13T05:00:00.000Z' }],
        }),
      })
      // 2. createSpreadsheet POST
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          spreadsheetId: 'sheet-created',
          properties: { title: 'WealthWise Finance' },
        }),
      })
      // 3. writeWorkbookToSpreadsheet GET meta (includes an unrelated user tab "MyCustomNotes")
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          properties: { title: 'WealthWise Finance' },
          sheets: [
            { properties: { sheetId: 999, title: 'MyCustomNotes', gridProperties: { rowCount: 100 } } },
            ...GOOGLE_SHEETS_TAB_NAMES.map((title, idx) => ({
              properties: { sheetId: idx + 1, title, gridProperties: { rowCount: 5 } },
              charts: title === 'Dashboard' ? [{ chartId: 77 }] : [],
            })),
          ],
        }),
      })
      // 4. values:batchUpdate (RAW)
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      // 5. values:batchUpdate (USER_ENTERED Dashboard)
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      // 6. values:batchClear (trailing rows on smaller tabs)
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      // 7. batchUpdate (formatting, filters, charts)
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      // 8. readSpreadsheet meta
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          sheets: [
            { properties: { title: 'MyCustomNotes' } },
            { properties: { title: 'Transactions' } },
            { properties: { title: '_SyncMeta' } },
          ],
        }),
      })
      // 9. readSpreadsheet batchGet
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          valueRanges: [
            { values: [['id'], ['tx-1']] },
            { values: [['key', 'value'], ['dataHash', 'abc']] },
          ],
        }),
      });

    const client = createGoogleSheetsClient(OAUTH_CONFIG, mockFetch as unknown as FetchMock);
    const list = await client.listSpreadsheets();
    expect(list).toEqual([
      { id: 'sheet-1', name: 'WealthWise Finance', modifiedTime: '2026-12-13T05:00:00.000Z' },
    ]);

    const created = await client.createSpreadsheet('WealthWise Finance', wb);
    expect(created).toEqual({ id: 'sheet-created', name: 'WealthWise Finance' });

    // Verify unrelated tab MyCustomNotes was never touched in batchUpdate
    const styleCallBody = JSON.parse(String(mockFetch.mock.calls[6]?.[1]?.body ?? '{}'));
    const updatedSheetIds = new Set(
      (styleCallBody.requests ?? [])
        .map((r: { updateSheetProperties?: { properties?: { sheetId?: number } } }) =>
          r.updateSheetProperties?.properties?.sheetId,
        )
        .filter((id: unknown) => typeof id === 'number'),
    );
    expect(updatedSheetIds.has(999)).toBe(false);

    const tabs = await client.readSpreadsheet('sheet-created');
    expect(tabs.Transactions).toEqual([['id'], ['tx-1']]);
    expect(tabs._SyncMeta).toEqual([['key', 'value'], ['dataHash', 'abc']]);
  });

  it('builds valid PIE/COLUMN/BAR chart specs (fixing BAR BOTTOM_AXIS) and throws on invalid chart ranges or API errors', async () => {
    const wb = buildSheetsExportWorkbook(emptyAppData('2026-12-01'), '2026-12-13T06:00:00.000Z');
    const barChart = wb.charts.find((c) => c.chartType === 'BAR');
    expect(barChart).toBeDefined();
    const barReq = buildAddChartRequest(1, barChart!);
    expect(
      (barReq.addChart as { chart: { spec: { basicChart: { series: { targetAxis: string }[] } } } })
        .chart.spec.basicChart.series[0].targetAxis,
    ).toBe('BOTTOM_AXIS');

    expect(() =>
      buildAddChartRequest(1, {
        ...barChart!,
        domainRange: { startRow: 5, endRow: 5, col: 0 },
      }),
    ).toThrow(GoogleSheetsPermanentError);

    const sheetIdMap = new Map<string, number>(
      GOOGLE_SHEETS_TAB_NAMES.map((name, i) => [name, i + 1]),
    );
    const formatReqs = buildSheetFormattingRequests(sheetIdMap, wb);
    expect(formatReqs.some((r) => 'setBasicFilter' in r)).toBe(true);
    expect(formatReqs.some((r) => 'updateSheetProperties' in r)).toBe(true);

    // Chart batchUpdate 400 failure must throw (not swallow)
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ accessToken: 'token-1' }),
    );
    const failChartFetch = jest
      .fn<Promise<unknown>, [string, RequestInit?]>()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          properties: { title: 'WealthWise' },
          sheets: GOOGLE_SHEETS_TAB_NAMES.map((title, idx) => ({
            properties: { sheetId: idx + 1, title, gridProperties: { rowCount: 5 } },
          })),
        }),
      })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => 'Invalid chart request',
      });

    const client = createGoogleSheetsClient(OAUTH_CONFIG, failChartFetch as unknown as FetchMock);
    await expect(client.writeSpreadsheet('sheet-1', wb)).rejects.toBeInstanceOf(
      GoogleSheetsPermanentError,
    );
  });

  it('refreshes expired 401 token once and throws GoogleSheetsTokenRevokedError on 401/403 failure', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ accessToken: 'expired-token', accountEmail: 'user@example.com' }),
    );
    const refreshFetch = jest
      .fn<Promise<unknown>, [string, RequestInit?]>()
      .mockResolvedValueOnce({ ok: false, status: 401 })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ files: [] }) })
      .mockResolvedValueOnce({ ok: false, status: 403 });

    const client = createGoogleSheetsClient(OAUTH_CONFIG, refreshFetch as unknown as FetchMock);
    await expect(client.listSpreadsheets()).resolves.toEqual([]);
    expect(GoogleSignin.clearCachedAccessToken).toHaveBeenCalledWith('expired-token');

    await expect(client.listSpreadsheets()).rejects.toBeInstanceOf(GoogleSheetsTokenRevokedError);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(GOOGLE_SHEETS_TOKEN_STORAGE_KEY);

    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });
    await expect(client.listSpreadsheets()).rejects.toBeInstanceOf(GoogleSheetsOfflineError);
  });

  it('detects .xlsx metadata and converts a copy to native Google Sheet via Drive upload conversion', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ accessToken: 'access-123', accountEmail: 'user@example.com' }),
    );
    const xlsxFetch = jest
      .fn<Promise<unknown>, [string, RequestInit?]>()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'xlsx-1',
          name: 'LegacyBudget.xlsx',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => new Uint8Array([80, 75, 3, 4]).buffer,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'converted-sheet-1',
          name: 'LegacyBudget (WealthWise)',
          mimeType: 'application/vnd.google-apps.spreadsheet',
        }),
      });

    const client = createGoogleSheetsClient(OAUTH_CONFIG, xlsxFetch as unknown as FetchMock);
    const meta = await client.getSpreadsheetMetadata?.('xlsx-1');
    expect(meta).toMatchObject({
      id: 'xlsx-1',
      name: 'LegacyBudget.xlsx',
      isExcelWorkbook: true,
    });

    const converted = await client.convertExcelToGoogleSheet?.('xlsx-1', 'LegacyBudget.xlsx');
    expect(converted).toMatchObject({
      id: 'converted-sheet-1',
      name: 'LegacyBudget (WealthWise)',
      isExcelWorkbook: false,
    });
    expect(xlsxFetch).toHaveBeenCalledWith(
      expect.stringContaining('/upload/drive/v3/files?uploadType=multipart'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('requests missing drive.file or drive.readonly scope on connect and throws if denied', async () => {
    (GoogleSignin.signIn as jest.Mock).mockResolvedValueOnce({
      type: 'success',
      data: {
        user: { email: 'user@example.com' },
        scopes: ['email', 'profile', 'https://www.googleapis.com/auth/drive.file'],
      },
    });
    (GoogleSignin.getTokens as jest.Mock)
      .mockResolvedValueOnce({ accessToken: 'initial-token' })
      .mockResolvedValueOnce({ accessToken: 'scoped-token' });
    (GoogleSignin as unknown as { addScopes?: jest.Mock }).addScopes = jest
      .fn()
      .mockResolvedValueOnce({
        type: 'success',
        data: {
          scopes: [
            'email',
            'profile',
            'https://www.googleapis.com/auth/drive.file',
            'https://www.googleapis.com/auth/drive.readonly',
          ],
        },
      });

    const client = createGoogleSheetsClient(OAUTH_CONFIG, jest.fn() as unknown as FetchMock);
    const res = await client.connect();
    expect(res).toEqual({ accountEmail: 'user@example.com' });
    expect((GoogleSignin as unknown as { addScopes: jest.Mock }).addScopes).toHaveBeenCalledWith({
      scopes: [
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/drive.readonly',
      ],
    });

    (GoogleSignin.signIn as jest.Mock).mockResolvedValueOnce({
      type: 'success',
      data: { user: { email: 'user@example.com' }, scopes: ['email'] },
    });
    (GoogleSignin.getTokens as jest.Mock).mockResolvedValueOnce({ accessToken: 'initial-token' });
    (GoogleSignin as unknown as { addScopes: jest.Mock }).addScopes.mockResolvedValueOnce({
      type: 'cancelled',
    });
    await expect(client.connect()).rejects.toBeInstanceOf(GoogleSheetsTokenRevokedError);
  });

  it('preserves nested folder parents when listing, reading metadata, and converting .xlsx files', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({ accessToken: 'token-123', accountEmail: 'user@example.com' }),
    );
    const nestedFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          files: [
            {
              id: 'nested-xlsx-1',
              name: 'Budget2026.xlsx',
              mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              parents: ['folder-finance-2026'],
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'nested-xlsx-1',
          name: 'Budget2026.xlsx',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          parents: ['folder-finance-2026'],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => new Uint8Array([80, 75, 3, 4]).buffer,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'nested-sheet-converted',
          name: 'Budget2026 (WealthWise)',
          mimeType: 'application/vnd.google-apps.spreadsheet',
          parents: ['folder-finance-2026'],
        }),
      });

    const client = createGoogleSheetsClient(OAUTH_CONFIG, nestedFetch as unknown as FetchMock);
    const listed = await client.listSpreadsheets();
    expect(listed).toEqual([
      expect.objectContaining({
        id: 'nested-xlsx-1',
        parents: ['folder-finance-2026'],
        isExcelWorkbook: true,
      }),
    ]);
    expect(nestedFetch.mock.calls[0]?.[0]).toContain('includeItemsFromAllDrives=true&supportsAllDrives=true');

    const meta = await client.getSpreadsheetMetadata?.('nested-xlsx-1');
    expect(meta?.parents).toEqual(['folder-finance-2026']);

    const converted = await client.convertExcelToGoogleSheet?.(
      'nested-xlsx-1',
      'Budget2026.xlsx',
      meta?.parents,
    );
    expect(converted?.parents).toEqual(['folder-finance-2026']);
    const uploadBody = new TextDecoder().decode(nestedFetch.mock.calls[3]?.[1]?.body as Uint8Array);
    expect(uploadBody).toContain('"parents":["folder-finance-2026"]');
  });

  it('throws GoogleSheetsPermanentError without clearing session when writing to a read-only external Sheet (403) or missing URL file (404)', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ accessToken: 'token-123', accountEmail: 'user@example.com' }),
    );
    (SecureStore.deleteItemAsync as jest.Mock).mockClear();
    const wb = buildSheetsExportWorkbook(emptyAppData('2026-12-01'), '2026-12-13T06:00:00.000Z');
    const mockFetch = jest
      .fn<Promise<unknown>, [string, RequestInit?]>()
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        text: async () => 'The caller does not have permission',
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => 'File not found',
      });

    const client = createGoogleSheetsClient(OAUTH_CONFIG, mockFetch as unknown as FetchMock);
    await expect(client.writeSpreadsheet('external-sheet-1', wb)).rejects.toThrow(
      /read-only under drive\.readonly access/i,
    );
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();

    await expect(client.getSpreadsheetMetadata?.('missing-id')).rejects.toThrow(
      /Could not access that Google Drive file/i,
    );
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });
});
