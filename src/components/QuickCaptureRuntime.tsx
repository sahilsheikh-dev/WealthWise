import * as QuickActions from 'expo-quick-actions';
import { Accelerometer } from 'expo-sensors';
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { DEFAULT_QUICK_CAPTURE_PREFERENCES, type BackupMeta } from '../data/metaStore';
import { metaStore } from '../data/store';
import {
  buildQuickAddTransactionRoute,
  parseQuickActionTarget,
  parseQuickCaptureDeepLink,
  shouldTriggerShakeCapture,
} from '../domain/quickCapture';
import {
  syncQuickCaptureAppShortcuts,
  syncQuickCaptureDefaultType,
  syncQuickCaptureNotification,
} from '../lib/quickCaptureRuntime';
import type { Transaction } from '../domain/types';

/**
 * Coordinates P34-B app shortcuts, quick-capture deep links, and opt-in quick-capture notification sync.
 * Mounted inside `LockGate` so `router.push` routes only after onboarding/unlock.
 */
export function QuickCaptureRuntime() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const handledInitialAction = useRef(false);
  const handledInitialUrl = useRef<string | null>(null);
  const lastShakeAtMs = useRef<number | null>(null);
  const lastNotifEnabledRef = useRef<boolean | null>(null);
  const lastDefaultTypeRef = useRef<Transaction['type']>('expense');
  const [shakeEnabled, setShakeEnabled] = useState(false);
  const [appState, setAppState] = useState<string>(AppState.currentState ?? 'active');

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    void syncQuickCaptureAppShortcuts();
  }, []);

  useEffect(() => {
    const navigateQuickAdd = (type: 'expense' | 'income' | 'invest') => {
      if (pathnameRef.current === '/transaction-form') return;
      router.push(buildQuickAddTransactionRoute(type) as Href);
    };

    if (!handledInitialAction.current) {
      handledInitialAction.current = true;
      const initialType = parseQuickActionTarget(QuickActions.initial);
      if (initialType) {
        navigateQuickAdd(initialType);
      }
    }

    const actionSub = QuickActions.addListener((action) => {
      const targetType = parseQuickActionTarget(action);
      if (targetType) {
        navigateQuickAdd(targetType);
      }
    });

    void Linking.getInitialURL()
      .then((url) => {
        if (!url || handledInitialUrl.current === url) return;
        handledInitialUrl.current = url;
        const deepLinkType = parseQuickCaptureDeepLink(url);
        if (deepLinkType) {
          navigateQuickAdd(deepLinkType);
        }
      })
      .catch(() => undefined);

    const linkingSub = Linking.addEventListener('url', ({ url }) => {
      const deepLinkType = parseQuickCaptureDeepLink(url);
      if (deepLinkType) {
        navigateQuickAdd(deepLinkType);
      }
    });

    return () => {
      actionSub.remove();
      linkingSub.remove();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const applyMeta = (meta: BackupMeta) => {
      if (!active) return;
      const prefs = meta.quickCapture ?? DEFAULT_QUICK_CAPTURE_PREFERENCES;
      const defaultType = prefs.defaultTransactionType ?? 'expense';
      lastDefaultTypeRef.current = defaultType;
      syncQuickCaptureDefaultType(defaultType);
      setShakeEnabled(Boolean(prefs.shakeToAddEnabled));
      const notifEnabled = Boolean(prefs.notificationActionEnabled);
      if (lastNotifEnabledRef.current !== notifEnabled) {
        lastNotifEnabledRef.current = notifEnabled;
        if (defaultType === 'expense') {
          void syncQuickCaptureNotification(notifEnabled);
        } else {
          void syncQuickCaptureNotification(notifEnabled, defaultType);
        }
      }
    };

    const unsubscribe = metaStore.subscribe(applyMeta);
    void metaStore.getMeta().then(applyMeta).catch(() => undefined);

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      setAppState(nextState);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || !shakeEnabled || appState !== 'active') return undefined;
    let subscription: { remove: () => void } | undefined;
    let active = true;

    void Accelerometer.isAvailableAsync()
      .then((available) => {
        if (!active || !available) return;
        Accelerometer.setUpdateInterval(120);
        subscription = Accelerometer.addListener((sample) => {
          const nowMs = Date.now();
          if (
            shouldTriggerShakeCapture({
              sample,
              nowMs,
              lastTriggeredMs: lastShakeAtMs.current,
              enabled: true,
              appState: AppState.currentState ?? 'active',
              pathname: pathnameRef.current,
            })
          ) {
            lastShakeAtMs.current = nowMs;
            router.push(buildQuickAddTransactionRoute(lastDefaultTypeRef.current) as Href);
          }
        });
      })
      .catch(() => undefined);

    return () => {
      active = false;
      subscription?.remove();
    };
  }, [appState, shakeEnabled]);

  return null;
}
