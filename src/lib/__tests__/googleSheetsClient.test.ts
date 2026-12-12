import { GoogleSignin } from '@react-native-google-signin/google-signin';
import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';

import { emptyAppData } from '../../domain/actions';
import { buildSheetsExportWorkbook } from '../../domain/googleSheets';
import {
  GOOGLE_SHEETS_TOKEN_STORAGE_KEY,
  GoogleSheetsNotConfiguredError,
  GoogleSheetsOfflineError,
  GoogleSheetsTokenRevokedError,
  createGoogleSheetsClient,
  isGoogleSheetsOAuthConfigured,
  resolveSheetsClientIdForPlatform,
} from '../googleSheetsClient';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(),
    getTokens: jest.fn(),
    clearCachedAccessToken: jest.fn(async () => undefined),
    revokeAccess: jest.fn(async () => undefined),
    signOut: jest.fn(async () => undefined),
  },
  isErrorWithCode: jest.fn(() => false),
  statusCodes: {
    SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
    PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: {} } },
}));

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

describe('googleSheetsClient', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
  });

  it('checks platform client IDs and throws GoogleSheetsNotConfiguredError when unconfigured', async () => {
    expect(isGoogleSheetsOAuthConfigured({}, 'android')).toBe(false);
    expect(resolveSheetsClientIdForPlatform({ androidClientId: 'a-id' }, 'android')).toBe('a-id');
    expect(resolveSheetsClientIdForPlatform({ iosClientId: 'i-id' }, 'ios')).toBe('i-id');

    const client = createGoogleSheetsClient({});
    expect(client.isConfigured()).toBe(false);
    await expect(client.connect()).rejects.toBeInstanceOf(GoogleSheetsNotConfiguredError);
  });

  it('throws GoogleSheetsOfflineError when offline', async () => {
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValueOnce({
      isConnected: false,
      isInternetReachable: false,
    });
    const client = createGoogleSheetsClient({ androidClientId: 'a-id', iosClientId: 'i-id', webClientId: 'w-id' });
    await expect(client.connect()).rejects.toBeInstanceOf(GoogleSheetsOfflineError);
  });

  it('connects with native Google Sign-In, creates/reads/writes Sheets, refreshes 401, handles 403 revocation, and disconnects', async () => {
    (GoogleSignin.signIn as jest.Mock).mockResolvedValueOnce({
      type: 'success',
      data: { user: { email: 'owner@example.com' } },
    });
    (GoogleSignin.getTokens as jest.Mock).mockResolvedValue({
      accessToken: 'token-1',
    });

    const workbook = buildSheetsExportWorkbook(emptyAppData('2026-12-12'), '2026-12-12T04:00:00.000Z');
    const fetchMock = jest
      .fn()
      // listSpreadsheets
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ files: [{ id: 'sheet-1', name: 'WealthWise Sheet' }] }),
      })
      // createSpreadsheet -> POST /v4/spreadsheets
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ spreadsheetId: 'sheet-new', properties: { title: 'WealthWise' } }),
      })
      // writeWorkbookToSpreadsheet -> GET metadata
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          sheets: [{ properties: { sheetId: 1, title: 'Dashboard' }, charts: [] }],
        }),
      })
      // batchUpdate (add missing tabs)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ replies: [] }),
      })
      // values:batchClear
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      // values:batchUpdate
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      // addChart batchUpdate
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) })
      // readSpreadsheet -> 401 triggers refresh + retry
      .mockResolvedValueOnce({ ok: false, status: 401 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          valueRanges: [{ range: 'Transactions!A1:Z10', values: workbook.tabs.Transactions }],
        }),
      })
      // revoked 403
      .mockResolvedValueOnce({ ok: false, status: 403 });

    const spy = jest.spyOn(globalThis, 'fetch').mockImplementation(fetchMock as never);
    try {
      const client = createGoogleSheetsClient({ androidClientId: 'a-id', iosClientId: 'i-id', webClientId: 'w-id' });
      const connectRes = await client.connect();
      expect(connectRes.accountEmail).toBe('owner@example.com');
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
        GOOGLE_SHEETS_TOKEN_STORAGE_KEY,
        expect.stringContaining('token-1'),
      );

      (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
        JSON.stringify({ accessToken: 'token-1', accountEmail: 'owner@example.com' }),
      );

      const sheets = await client.listSpreadsheets();
      expect(sheets).toHaveLength(1);

      const created = await client.createSpreadsheet('WealthWise', workbook);
      expect(created.id).toBe('sheet-new');

      const read = await client.readSpreadsheet('sheet-new');
      expect(read.Transactions).toBeDefined();
      expect(GoogleSignin.clearCachedAccessToken).toHaveBeenCalled();

      await expect(client.listSpreadsheets()).rejects.toBeInstanceOf(GoogleSheetsTokenRevokedError);
      expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(GOOGLE_SHEETS_TOKEN_STORAGE_KEY);

      await client.disconnect();
      expect(GoogleSignin.revokeAccess).toHaveBeenCalled();
      expect(GoogleSignin.signOut).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
