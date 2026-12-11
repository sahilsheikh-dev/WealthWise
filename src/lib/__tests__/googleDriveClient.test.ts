import * as AuthSession from 'expo-auth-session';
import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';

import {
  GOOGLE_DRIVE_TOKEN_STORAGE_KEY,
  GoogleDriveNotConfiguredError,
  GoogleDriveOfflineError,
  GoogleDriveTokenRevokedError,
  buildGoogleDriveRedirectUri,
  createGoogleDriveClient,
  isGoogleDriveOAuthConfigured,
  resolveClientIdForPlatform,
} from '../googleDriveClient';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { android: { package: 'com.begawo.WealthWise' }, extra: {} } },
}));
jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('expo-auth-session', () => ({
  makeRedirectUri: jest.fn(
    (options?: { native?: string; scheme?: string }) =>
      options?.native ?? `${options?.scheme ?? 'wealthwise'}://redirect`,
  ),
  AuthRequest: jest.fn(),
  exchangeCodeAsync: jest.fn(),
  refreshAsync: jest.fn(),
  revokeAsync: jest.fn(),
}));
jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', CELLULAR: 'CELLULAR' },
  getNetworkStateAsync: jest.fn(async () => ({
    isConnected: true,
    isInternetReachable: true,
    type: 'WIFI',
  })),
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

describe('googleDriveClient', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
      type: 'WIFI',
    });
  });

  it('resolves platform client IDs and reports unconfigured state cleanly', async () => {
    const emptyConfig = {};
    expect(isGoogleDriveOAuthConfigured(emptyConfig, 'android')).toBe(false);
    expect(resolveClientIdForPlatform({ androidClientId: 'android-id' }, 'android')).toBe('android-id');
    expect(resolveClientIdForPlatform({ iosClientId: 'ios-id' }, 'ios')).toBe('ios-id');
    expect(resolveClientIdForPlatform({ webClientId: 'web-id' }, 'web')).toBe('web-id');

    const unconfigured = createGoogleDriveClient(emptyConfig);
    expect(unconfigured.isConfigured()).toBe(false);
    await expect(unconfigured.connect()).rejects.toBeInstanceOf(GoogleDriveNotConfiguredError);
  });

  it('maps expo-network state to CloudBackupNetworkState and throws when offline', async () => {
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValueOnce({
      isConnected: false,
      isInternetReachable: false,
      type: 'NONE',
    });
    const client = createGoogleDriveClient({ androidClientId: 'android-id', webClientId: 'web-id' });
    await expect(client.getNetworkState()).resolves.toEqual({ isConnected: false, isWifi: false });

    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValueOnce({
      isConnected: false,
      isInternetReachable: false,
      type: 'NONE',
    });
    await expect(client.listBackups()).rejects.toBeInstanceOf(GoogleDriveOfflineError);
  });

  it('handles PKCE connect, list, upload, download, delete, and 401 token revocation', async () => {
    const promptAsync = jest.fn(async () => ({ type: 'success', params: { code: 'auth-code' } }));
    (AuthSession.AuthRequest as unknown as jest.Mock).mockImplementation(() => ({
      codeVerifier: 'verifier-1',
      promptAsync,
    }));
    (AuthSession.exchangeCodeAsync as jest.Mock).mockResolvedValue({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresIn: 3600,
    });

    const mockFetch = jest.fn()
      // about user email lookup during connect
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ user: { emailAddress: 'owner@example.com' } }),
      })
      // listBackups
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          files: [
            {
              id: 'file-1',
              name: 'wealthwise-cloud-backup-2026-12-11-v27.wwbackup.json',
              createdTime: '2026-12-11T10:00:00.000Z',
              size: '512',
              appProperties: { schemaVersion: '27' },
            },
          ],
        }),
      })
      // uploadBackup
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'file-2',
          name: 'wealthwise-cloud-backup-2026-12-11-v27.wwbackup.json',
          createdTime: '2026-12-11T11:00:00.000Z',
          size: '600',
          appProperties: { schemaVersion: '27' },
        }),
      })
      // downloadBackup
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => '{"format":"wealthwise-encrypted-backup"}',
      })
      // deleteBackup
      .mockResolvedValueOnce({
        ok: true,
        status: 204,
      })
      // revoked 401
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
      });

    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(mockFetch as never);

    try {
      const client = createGoogleDriveClient({ androidClientId: 'android-id', webClientId: 'web-id' });
      const connectResult = await client.connect();
      expect(connectResult).toEqual({ accountEmail: 'owner@example.com' });
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
        GOOGLE_DRIVE_TOKEN_STORAGE_KEY,
        expect.stringContaining('access-1'),
      );

      (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
        JSON.stringify({
          accessToken: 'access-1',
          refreshToken: 'refresh-1',
          expiresAtMs: Date.now() + 3_600_000,
          accountEmail: 'owner@example.com',
        }),
      );

      const list = await client.listBackups();
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe('file-1');

      const uploaded = await client.uploadBackup('test.json', '{"encrypted":true}');
      expect(uploaded.id).toBe('file-2');

      const downloaded = await client.downloadBackup('file-1');
      expect(downloaded).toContain('wealthwise-encrypted-backup');

      await client.deleteBackup('file-1');

      await expect(client.listBackups()).rejects.toBeInstanceOf(GoogleDriveTokenRevokedError);
      expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(GOOGLE_DRIVE_TOKEN_STORAGE_KEY);

      await client.disconnect();
      expect(AuthSession.revokeAsync).toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('uses package-based native redirect URI on Android and preserves wealthwise scheme on iOS', () => {
    expect(buildGoogleDriveRedirectUri('android', 'com.begawo.WealthWise')).toBe(
      'com.begawo.WealthWise:/oauthredirect',
    );
    expect(AuthSession.makeRedirectUri).toHaveBeenCalledWith({
      native: 'com.begawo.WealthWise:/oauthredirect',
    });

    expect(buildGoogleDriveRedirectUri('ios', 'com.begawo.WealthWise')).toBe(
      'wealthwise://redirect',
    );
    expect(AuthSession.makeRedirectUri).toHaveBeenCalledWith({ scheme: 'wealthwise' });
  });

  it('passes Android redirect URI through PKCE connect and handles cancel, error, and token refresh', async () => {
    const cancelPrompt = jest.fn(async () => ({ type: 'cancel' }));
    (AuthSession.AuthRequest as unknown as jest.Mock).mockImplementationOnce(() => ({
      codeVerifier: 'verifier-cancel',
      promptAsync: cancelPrompt,
    }));
    const client = createGoogleDriveClient({ androidClientId: 'android-id', webClientId: 'web-id' });
    await expect(client.connect()).rejects.toThrow('Google Drive sign-in was cancelled.');

    const errorPrompt = jest.fn(async () => ({ type: 'error', params: {} }));
    (AuthSession.AuthRequest as unknown as jest.Mock).mockImplementationOnce(() => ({
      codeVerifier: 'verifier-err',
      promptAsync: errorPrompt,
    }));
    await expect(client.connect()).rejects.toThrow('Google Drive sign-in did not succeed.');

    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({
        accessToken: 'expired-access',
        refreshToken: 'refresh-1',
        expiresAtMs: Date.now() - 10_000,
        accountEmail: 'owner@example.com',
      }),
    );
    (AuthSession.refreshAsync as jest.Mock).mockResolvedValueOnce({
      accessToken: 'refreshed-access',
      refreshToken: 'refresh-2',
      expiresIn: 3600,
    });
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ files: [] }),
    } as never);

    try {
      await expect(client.listBackups()).resolves.toEqual([]);
      expect(AuthSession.refreshAsync).toHaveBeenCalled();
      expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
        GOOGLE_DRIVE_TOKEN_STORAGE_KEY,
        expect.stringContaining('refreshed-access'),
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
