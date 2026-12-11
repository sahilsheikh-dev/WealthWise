import * as AuthSession from 'expo-auth-session';
import Constants from 'expo-constants';
import * as Network from 'expo-network';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import type { CloudBackupNetworkState, CloudBackupRecord } from '../domain/cloudBackup';
import { SCHEMA_VERSION } from '../domain/schemas';

export const GOOGLE_DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const GOOGLE_DRIVE_TOKEN_STORAGE_KEY = 'wealthwise.gdrive.tokens.v1';

const GOOGLE_DISCOVERY: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
const DRIVE_ABOUT_URL = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';

export class GoogleDriveNotConfiguredError extends Error {
  constructor(
    message = 'Google Drive OAuth client ID is not configured for this build. Set EXPO_PUBLIC_GOOGLE_DRIVE_ANDROID_CLIENT_ID (or iOS/Web client ID) to enable live Drive sign-in.',
  ) {
    super(message);
    this.name = 'GoogleDriveNotConfiguredError';
  }
}

export class GoogleDriveOfflineError extends Error {
  constructor(message = 'You are offline. Connect to the internet to sync with Google Drive.') {
    super(message);
    this.name = 'GoogleDriveOfflineError';
  }
}

export class GoogleDriveTokenRevokedError extends Error {
  constructor(message = 'Google Drive access was revoked or expired. Reconnect your account.') {
    super(message);
    this.name = 'GoogleDriveTokenRevokedError';
  }
}

export type GoogleDriveOAuthConfig = {
  androidClientId?: string;
  iosClientId?: string;
  webClientId?: string;
};

export type StoredGoogleTokens = {
  accessToken: string;
  refreshToken?: string;
  expiresAtMs?: number;
  accountEmail?: string;
};

export type GoogleDriveConnectResult = {
  accountEmail?: string;
};

export interface GoogleDriveBackupClient {
  isConfigured(): boolean;
  getNetworkState(): Promise<CloudBackupNetworkState>;
  connect(): Promise<GoogleDriveConnectResult>;
  disconnect(): Promise<void>;
  listBackups(): Promise<CloudBackupRecord[]>;
  uploadBackup(fileName: string, encryptedPayload: string): Promise<CloudBackupRecord>;
  downloadBackup(fileId: string): Promise<string>;
  deleteBackup(fileId: string): Promise<void>;
}

/** Read OAuth client IDs from public Expo environment variables or app config extra. */
export function readGoogleDriveOAuthConfig(): GoogleDriveOAuthConfig {
  const extra = Constants.expoConfig?.extra as
    | { googleDriveOAuth?: GoogleDriveOAuthConfig }
    | undefined;
  const fromExtra = extra?.googleDriveOAuth;
  return {
    androidClientId:
      process.env.EXPO_PUBLIC_GOOGLE_DRIVE_ANDROID_CLIENT_ID?.trim()
      || fromExtra?.androidClientId?.trim()
      || undefined,
    iosClientId:
      process.env.EXPO_PUBLIC_GOOGLE_DRIVE_IOS_CLIENT_ID?.trim()
      || fromExtra?.iosClientId?.trim()
      || undefined,
    webClientId:
      process.env.EXPO_PUBLIC_GOOGLE_DRIVE_WEB_CLIENT_ID?.trim()
      || fromExtra?.webClientId?.trim()
      || undefined,
  };
}

/** Resolve the OAuth client ID for the active platform. */
export function resolveClientIdForPlatform(
  config: GoogleDriveOAuthConfig,
  platformOS: string = Platform.OS,
): string | undefined {
  if (platformOS === 'android') return config.androidClientId || config.webClientId;
  if (platformOS === 'ios') return config.iosClientId || config.webClientId;
  return config.webClientId;
}

/** Build the platform-appropriate OAuth redirect URI for Google Drive sign-in. */
export function buildGoogleDriveRedirectUri(
  platformOS: string = Platform.OS,
  androidPackage: string | undefined = Constants.expoConfig?.android?.package,
): string {
  if (platformOS === 'android') {
    const pkg = androidPackage?.trim() || 'com.begawo.WealthWise';
    return AuthSession.makeRedirectUri({
      native: `${pkg}:/oauthredirect`,
    });
  }
  return AuthSession.makeRedirectUri({ scheme: 'wealthwise' });
}

/** Return true when an OAuth client ID is available for the active platform. */
export function isGoogleDriveOAuthConfigured(
  config: GoogleDriveOAuthConfig = readGoogleDriveOAuthConfig(),
  platformOS: string = Platform.OS,
): boolean {
  return Boolean(resolveClientIdForPlatform(config, platformOS));
}

async function readStoredTokens(): Promise<StoredGoogleTokens | null> {
  try {
    const raw = await SecureStore.getItemAsync(GOOGLE_DRIVE_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredGoogleTokens>;
    if (!parsed || typeof parsed.accessToken !== 'string' || !parsed.accessToken) return null;
    return {
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : undefined,
      expiresAtMs: typeof parsed.expiresAtMs === 'number' ? parsed.expiresAtMs : undefined,
      accountEmail: typeof parsed.accountEmail === 'string' ? parsed.accountEmail : undefined,
    };
  } catch {
    return null;
  }
}

async function writeStoredTokens(tokens: StoredGoogleTokens): Promise<void> {
  await SecureStore.setItemAsync(GOOGLE_DRIVE_TOKEN_STORAGE_KEY, JSON.stringify(tokens));
}

async function clearStoredTokens(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(GOOGLE_DRIVE_TOKEN_STORAGE_KEY);
  } catch {
    // ignore cleanup failures
  }
}

function parseDriveFileRecord(file: Record<string, unknown>): CloudBackupRecord | null {
  if (typeof file.id !== 'string' || typeof file.name !== 'string') return null;
  const createdMs =
    typeof file.createdTime === 'string' && Number.isFinite(Date.parse(file.createdTime))
      ? Date.parse(file.createdTime)
      : 0;
  const sizeBytes =
    typeof file.size === 'string' || typeof file.size === 'number'
      ? Math.max(0, Math.trunc(Number(file.size) || 0))
      : 0;
  const props =
    file.appProperties && typeof file.appProperties === 'object'
      ? (file.appProperties as Record<string, unknown>)
      : undefined;
  const parsedSchema =
    props && typeof props.schemaVersion === 'string'
      ? Math.max(1, Math.trunc(Number(props.schemaVersion) || SCHEMA_VERSION))
      : SCHEMA_VERSION;
  return {
    id: file.id,
    fileName: file.name,
    createdAtMs: createdMs,
    schemaVersion: parsedSchema,
    sizeBytes,
  };
}

/** Create the isolated Expo SDK 58 Google Drive appDataFolder client. */
export function createGoogleDriveClient(
  oauthConfig: GoogleDriveOAuthConfig = readGoogleDriveOAuthConfig(),
): GoogleDriveBackupClient {
  const getNetworkState = async (): Promise<CloudBackupNetworkState> => {
    try {
      const state = await Network.getNetworkStateAsync();
      const isConnected = Boolean(state.isConnected) && state.isInternetReachable !== false;
      const isWifi = state.type === Network.NetworkStateType.WIFI;
      return { isConnected, isWifi };
    } catch {
      return { isConnected: false, isWifi: false };
    }
  };

  const ensureOnline = async (): Promise<void> => {
    const net = await getNetworkState();
    if (!net.isConnected) throw new GoogleDriveOfflineError();
  };

  const getValidAccessToken = async (): Promise<string> => {
    const clientId = resolveClientIdForPlatform(oauthConfig);
    if (!clientId) throw new GoogleDriveNotConfiguredError();
    const stored = await readStoredTokens();
    if (!stored) throw new GoogleDriveTokenRevokedError();

    const now = Date.now();
    if (!stored.expiresAtMs || stored.expiresAtMs - 60_000 > now) {
      return stored.accessToken;
    }

    if (!stored.refreshToken) {
      await clearStoredTokens();
      throw new GoogleDriveTokenRevokedError();
    }

    try {
      const refreshed = await AuthSession.refreshAsync(
        { clientId, refreshToken: stored.refreshToken },
        GOOGLE_DISCOVERY,
      );
      const next: StoredGoogleTokens = {
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken ?? stored.refreshToken,
        expiresAtMs: refreshed.expiresIn ? now + refreshed.expiresIn * 1000 : undefined,
        accountEmail: stored.accountEmail,
      };
      await writeStoredTokens(next);
      return next.accessToken;
    } catch {
      await clearStoredTokens();
      throw new GoogleDriveTokenRevokedError();
    }
  };

  const driveFetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    await ensureOnline();
    const token = await getValidAccessToken();
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(url, { ...init, headers });
    if (response.status === 401) {
      await clearStoredTokens();
      throw new GoogleDriveTokenRevokedError();
    }
    if (!response.ok) {
      throw new Error(`Google Drive request failed (${response.status}).`);
    }
    return response;
  };

  return {
    isConfigured: () => isGoogleDriveOAuthConfigured(oauthConfig),
    getNetworkState,

    async connect(): Promise<GoogleDriveConnectResult> {
      const clientId = resolveClientIdForPlatform(oauthConfig);
      if (!clientId) throw new GoogleDriveNotConfiguredError();
      await ensureOnline();
      WebBrowser.maybeCompleteAuthSession();

      const redirectUri = buildGoogleDriveRedirectUri();
      const request = new AuthSession.AuthRequest({
        clientId,
        scopes: [GOOGLE_DRIVE_APPDATA_SCOPE],
        redirectUri,
        usePKCE: true,
      });
      const result = await request.promptAsync(GOOGLE_DISCOVERY);
      if (result.type !== 'success' || !result.params.code) {
        throw new Error(
          result.type === 'cancel' || result.type === 'dismiss'
            ? 'Google Drive sign-in was cancelled.'
            : 'Google Drive sign-in did not succeed.',
        );
      }

      const tokenResponse = await AuthSession.exchangeCodeAsync(
        {
          clientId,
          code: result.params.code,
          redirectUri,
          extraParams: request.codeVerifier ? { code_verifier: request.codeVerifier } : undefined,
        },
        GOOGLE_DISCOVERY,
      );

      let accountEmail: string | undefined;
      try {
        const aboutRes = await fetch(DRIVE_ABOUT_URL, {
          headers: { Authorization: `Bearer ${tokenResponse.accessToken}` },
        });
        if (aboutRes.ok) {
          const about = (await aboutRes.json()) as { user?: { emailAddress?: string } };
          accountEmail = about.user?.emailAddress;
        }
      } catch {
        // email lookup is best-effort
      }

      await writeStoredTokens({
        accessToken: tokenResponse.accessToken,
        refreshToken: tokenResponse.refreshToken,
        expiresAtMs: tokenResponse.expiresIn
          ? Date.now() + tokenResponse.expiresIn * 1000
          : undefined,
        accountEmail,
      });
      return { accountEmail };
    },

    async disconnect(): Promise<void> {
      const stored = await readStoredTokens();
      if (stored?.accessToken && GOOGLE_DISCOVERY.revocationEndpoint) {
        try {
          await AuthSession.revokeAsync(
            { token: stored.refreshToken ?? stored.accessToken },
            GOOGLE_DISCOVERY,
          );
        } catch {
          // best-effort revocation; local tokens are still cleared
        }
      }
      await clearStoredTokens();
    },

    async listBackups(): Promise<CloudBackupRecord[]> {
      const query = new URLSearchParams({
        spaces: 'appDataFolder',
        fields: 'files(id,name,createdTime,size,appProperties)',
        orderBy: 'createdTime desc',
      });
      const response = await driveFetch(`${DRIVE_FILES_URL}?${query.toString()}`);
      const json = (await response.json()) as { files?: Record<string, unknown>[] };
      return (json.files ?? [])
        .map(parseDriveFileRecord)
        .filter((item): item is CloudBackupRecord => item !== null);
    },

    async uploadBackup(fileName: string, encryptedPayload: string): Promise<CloudBackupRecord> {
      const boundary = 'wealthwise_drive_multipart_boundary';
      const metadata = JSON.stringify({
        name: fileName,
        parents: ['appDataFolder'],
        mimeType: 'application/json',
        appProperties: {
          app: 'wealthwise',
          schemaVersion: String(SCHEMA_VERSION),
          encrypted: 'true',
        },
      });
      const body = [
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        metadata,
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        encryptedPayload,
        `--${boundary}--`,
      ].join('\r\n');

      const response = await driveFetch(
        `${DRIVE_UPLOAD_URL}&fields=id,name,createdTime,size,appProperties`,
        {
          method: 'POST',
          headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
          body,
        },
      );
      const json = (await response.json()) as Record<string, unknown>;
      const record = parseDriveFileRecord(json);
      if (!record) throw new Error('Google Drive did not return a valid backup record.');
      return record;
    },

    async downloadBackup(fileId: string): Promise<string> {
      const response = await driveFetch(
        `${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`,
      );
      return response.text();
    },

    async deleteBackup(fileId: string): Promise<void> {
      await driveFetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}`, {
        method: 'DELETE',
      });
    },
  };
}
