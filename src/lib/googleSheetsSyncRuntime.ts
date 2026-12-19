import type { ParseBackupResult } from '../domain/backup';
import {
  buildSheetsExportWorkbook,
  detectSheetsConflict,
  enqueueSheetsSyncChange,
  markSheetsQueueRetry,
  parseSheetsImportToBackupPreview,
  parseSheetsSyncMeta,
  type GoogleSheetsConflict,
} from '../domain/googleSheets';
import type { AppData } from '../domain/types';
import type { PersistedGoogleSheetsMeta } from '../data/metaStore';
import {
  GoogleSheetsOfflineError,
  GoogleSheetsPermanentError,
  GoogleSheetsTokenRevokedError,
  type GoogleSheetsClient,
} from './googleSheetsClient';

export type GoogleSheetsSyncOutcome =
  | {
      status: 'synced';
      meta: PersistedGoogleSheetsMeta;
    }
  | {
      status: 'queued';
      meta: PersistedGoogleSheetsMeta;
      reason: string;
    }
  | {
      status: 'conflict';
      meta: PersistedGoogleSheetsMeta;
      conflict: GoogleSheetsConflict;
    }
  | {
      status: 'revoked';
      meta: PersistedGoogleSheetsMeta;
      error: string;
    }
  | {
      status: 'error';
      meta: PersistedGoogleSheetsMeta;
      error: string;
    };

/** Queue a local financial change without blocking mandatory local persistence. */
export function queueLocalSheetsChange(
  meta: PersistedGoogleSheetsMeta,
  changeId: string,
  revision: number,
  nowIso: string,
): PersistedGoogleSheetsMeta {
  if (!meta.config.enabled || !meta.config.spreadsheetId) {
    return meta;
  }
  return {
    ...meta,
    state: enqueueSheetsSyncChange(meta.state, changeId, revision, nowIso),
  };
}

/**
 * Sync local AppData to the selected Google Sheet.
 * - Offline / transient failures preserve local data and keep the queue for retry.
 * - External edits to the Google Sheet trigger an explicit `conflict` outcome without overwriting.
 * - 401/403 revocations transition to `revoked` and clear stored tokens.
 */
export async function runGoogleSheetsSync(params: {
  data: AppData;
  meta: PersistedGoogleSheetsMeta;
  client: GoogleSheetsClient;
  nowIso: string;
  forceOverwriteSheet?: boolean;
}): Promise<GoogleSheetsSyncOutcome> {
  const { data, meta, client, nowIso, forceOverwriteSheet = false } = params;
  const spreadsheetId = meta.config.spreadsheetId;
  if (!spreadsheetId) {
    return {
      status: 'error',
      meta: {
        ...meta,
        state: {
          ...meta.state,
          connectionStatus: 'error',
          lastError: 'Select or create a Google Sheet first.',
        },
      },
      error: 'Select or create a Google Sheet first.',
    };
  }

  const workbook = buildSheetsExportWorkbook(data, nowIso);
  const online = await client.isOnline();
  if (!online) {
    const queuedState = enqueueSheetsSyncChange(
      meta.state,
      `offline-${meta.state.lastLocalRevision + 1}`,
      meta.state.lastLocalRevision + 1,
      nowIso,
    );
    const nextMeta: PersistedGoogleSheetsMeta = {
      ...meta,
      state: markSheetsQueueRetry(
        queuedState,
        'Offline: local changes saved and queued for Google Sheets retry.',
      ),
    };
    return {
      status: 'queued',
      meta: nextMeta,
      reason: 'Offline: local changes saved and queued for Google Sheets retry.',
    };
  }

  try {
    if (!forceOverwriteSheet) {
      const remoteTabs = await client.readSpreadsheet(spreadsheetId);
      const remoteMeta = parseSheetsSyncMeta(remoteTabs._SyncMeta);
      const conflict = detectSheetsConflict({
        localHash: workbook.dataHash,
        lastSyncedHash: meta.state.lastSyncedHash,
        remoteHash: remoteMeta.dataHash,
        remoteUpdatedAt: remoteMeta.lastSyncedAt,
      });
      if (conflict) {
        return {
          status: 'conflict',
          meta: {
            ...meta,
            state: {
              ...meta.state,
              connectionStatus: 'conflict',
              lastError: conflict.message,
            },
          },
          conflict,
        };
      }
    }

    const writeRes = await client.writeSpreadsheet(spreadsheetId, workbook);
    return {
      status: 'synced',
      meta: {
        ...meta,
        config: writeRes.spreadsheetTitle
          ? { ...meta.config, spreadsheetTitle: writeRes.spreadsheetTitle }
          : meta.config,
        state: {
          ...meta.state,
          connectionStatus: 'connected',
          lastSyncedAt: nowIso,
          lastSyncedHash: workbook.dataHash,
          pendingQueue: [],
          lastError: undefined,
        },
      },
    };
  } catch (error) {
    if (error instanceof GoogleSheetsTokenRevokedError) {
      return {
        status: 'revoked',
        meta: {
          ...meta,
          state: {
            ...meta.state,
            connectionStatus: 'revoked',
            lastError: error.message,
          },
        },
        error: error.message,
      };
    }
    if (error instanceof GoogleSheetsOfflineError) {
      const nextMeta: PersistedGoogleSheetsMeta = {
        ...meta,
        state: markSheetsQueueRetry(meta.state, error.message),
      };
      return {
        status: 'queued',
        meta: nextMeta,
        reason: error.message,
      };
    }
    if (error instanceof GoogleSheetsPermanentError) {
      return {
        status: 'error',
        meta: {
          ...meta,
          state: {
            ...meta.state,
            connectionStatus: 'error',
            lastError: error.message,
          },
        },
        error: error.message,
      };
    }
    const message = error instanceof Error ? error.message : 'Google Sheets sync failed.';
    return {
      status: 'error',
      meta: {
        ...meta,
        state: markSheetsQueueRetry(meta.state, message),
      },
      error: message,
    };
  }
}

/** Read and validate a Google Sheet into a standard BackupPreviewResult for user confirmation. */
export async function previewGoogleSheetsImport(params: {
  spreadsheetId: string;
  currentData: AppData;
  client: GoogleSheetsClient;
  nowIso: string;
}): Promise<ParseBackupResult> {
  const { spreadsheetId, currentData, client, nowIso } = params;
  const tabs = await client.readSpreadsheet(spreadsheetId);
  return await parseSheetsImportToBackupPreview(tabs, currentData, nowIso);
}
