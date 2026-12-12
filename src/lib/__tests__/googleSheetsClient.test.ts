import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';

import { buildSheetsExportWorkbook } from '../../domain/googleSheets';
import { emptyAppData } from '../../domain/actions';
import {
  createGoogleSheetsClient,
  GOOGLE_SHEETS_SECRET_STORAGE_KEY,
  GoogleSheetsOfflineError,
  GoogleSheetsTokenRevokedError,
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

const VALID_URL = 'https://script.google.com/macros/s/AKfycbTestDeploy/exec';
type HttpFn = NonNullable<Parameters<typeof createGoogleSheetsClient>[0]>;

describe('googleSheetsClient (Apps Script Web App URL)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
  });

  it('connects by pinging the Web App URL and stores optional secret in SecureStore', async () => {
    const mockHttp = jest.fn<Promise<unknown>, [string, { body: string }]>(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, spreadsheetTitle: 'WealthWise Sheet' }),
    }));

    const client = createGoogleSheetsClient(mockHttp as unknown as HttpFn);
    expect(client.isConfigured()).toBe(true);

    const res = await client.connect(VALID_URL, 'top-secret');
    expect(res).toEqual({ spreadsheetTitle: 'WealthWise Sheet' });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      GOOGLE_SHEETS_SECRET_STORAGE_KEY,
      'top-secret',
    );

    const firstInit = mockHttp.mock.calls[0]?.[1];
    expect(firstInit).toBeDefined();
    const callBody = JSON.parse(firstInit?.body ?? '{}');
    expect(callBody).toEqual({ action: 'ping', syncSecret: 'top-secret' });

    await client.disconnect();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(GOOGLE_SHEETS_SECRET_STORAGE_KEY);
  });

  it('reads and writes workbook payloads via Apps Script POST without OAuth', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue('stored-secret');
    const mockHttp = jest
      .fn<Promise<unknown>, [string, { body: string }]>()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          spreadsheetTitle: 'WealthWise Sheet',
          tabs: { Transactions: [['id', 'type'], ['t1', 'expense']] },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, spreadsheetTitle: 'WealthWise Sheet' }),
      });

    const client = createGoogleSheetsClient(mockHttp as unknown as HttpFn);
    const tabs = await client.readSpreadsheet(VALID_URL);
    expect(tabs.Transactions).toHaveLength(2);

    const wb = buildSheetsExportWorkbook(emptyAppData('2026-12-01'), '2026-12-12T04:00:00.000Z');
    const writeRes = await client.writeSpreadsheet(VALID_URL, wb);
    expect(writeRes).toEqual({ spreadsheetTitle: 'WealthWise Sheet' });
    const writePayload = JSON.parse(mockHttp.mock.calls[1]?.[1]?.body ?? '{}');
    expect(writePayload.action).toBe('write');
    expect(writePayload.syncSecret).toBe('stored-secret');
    expect(writePayload.workbook.dataHash).toBe(wb.dataHash);
  });

  it('throws offline, invalid-URL, unauthorized, and HTTP failure errors cleanly', async () => {
    const mockHttp = jest
      .fn<Promise<unknown>, [string, { body: string }]>()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: false, error: 'unauthorized' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Server error',
      });

    const client = createGoogleSheetsClient(mockHttp as unknown as HttpFn);
    await expect(client.connect('https://example.com/bad')).rejects.toThrow(
      'Google Apps Script Web App URL',
    );

    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });
    await expect(client.readSpreadsheet(VALID_URL)).rejects.toBeInstanceOf(
      GoogleSheetsOfflineError,
    );

    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });

    await expect(client.readSpreadsheet(VALID_URL)).rejects.toBeInstanceOf(
      GoogleSheetsTokenRevokedError,
    );
    await expect(client.readSpreadsheet(VALID_URL)).rejects.toThrow(
      'Google Apps Script request failed: 500 Server error',
    );
  });
});
