import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { metaStore, useAppStore } from '../data/store';
import { createGoogleSheetsClient } from '../lib/googleSheetsClient';
import { queueLocalSheetsChange, runGoogleSheetsSync } from '../lib/googleSheetsSyncRuntime';

/**
 * Background-free foreground/reconnect auto-sync listener for optional Google Sheets sync.
 * Local saves remain mandatory and never wait on network or Sheets.
 */
export function GoogleSheetsAutoSync() {
  const status = useAppStore((state) => state.status);
  const data = useAppStore((state) => state.data);
  const revisionRef = useRef(0);
  const lastSerializedRef = useRef<string | null>(null);
  const syncingRef = useRef(false);

  const flushIfEnabled = async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    try {
      const fullMeta = await metaStore.getMeta();
      const sheetsMeta = fullMeta.googleSheets;
      if (!sheetsMeta || !sheetsMeta.config.enabled || !sheetsMeta.config.spreadsheetId) {
        return;
      }
      if (sheetsMeta.state.connectionStatus === 'conflict' || sheetsMeta.state.connectionStatus === 'revoked') {
        return;
      }
      const client = createGoogleSheetsClient();
      if (!client.isConfigured()) return;

      const outcome = await runGoogleSheetsSync({
        data: useAppStore.getState().data,
        meta: sheetsMeta,
        client,
        nowIso: new Date().toISOString(),
      });
      await metaStore.updateMeta({ googleSheets: outcome.meta });
    } catch {
      // Never surface unhandled async errors from background sync listener.
    } finally {
      syncingRef.current = false;
    }
  };

  useEffect(() => {
    if (status !== 'ready') return;
    const serialized = JSON.stringify({
      transactions: data.transactions,
      holdings: data.holdings,
      liabilities: data.liabilities,
      goals: data.goals,
      policies: data.policies,
      budget: data.budget,
      budgetPlan: data.budgetPlan,
      monthBudgets: data.monthBudgets,
      efAllocation: data.efAllocation,
      efCustomBuckets: data.efCustomBuckets,
      efBucketLinks: data.efBucketLinks,
    });

    if (lastSerializedRef.current === null) {
      lastSerializedRef.current = serialized;
      return;
    }
    if (lastSerializedRef.current === serialized) return;
    lastSerializedRef.current = serialized;
    revisionRef.current += 1;
    const rev = revisionRef.current;

    void (async () => {
      const fullMeta = await metaStore.getMeta();
      const sheetsMeta = fullMeta.googleSheets;
      if (!sheetsMeta || !sheetsMeta.config.enabled || !sheetsMeta.config.spreadsheetId) {
        return;
      }
      const nowIso = new Date().toISOString();
      const queued = queueLocalSheetsChange(sheetsMeta, `local-rev-${rev}`, rev, nowIso);
      await metaStore.updateMeta({ googleSheets: queued });
      await flushIfEnabled();
    })();
  }, [status, data]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && status === 'ready') {
        void flushIfEnabled();
      }
    });
    return () => sub.remove();
  }, [status]);

  return null;
}
