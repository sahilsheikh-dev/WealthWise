import * as QuickActions from 'expo-quick-actions';
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Linking } from 'react-native';

import { DEFAULT_QUICK_CAPTURE_PREFERENCES, type BackupMeta } from '../data/metaStore';
import { metaStore } from '../data/store';
import {
  buildQuickAddTransactionRoute,
  parseQuickActionTarget,
  parseQuickCaptureDeepLink,
} from '../domain/quickCapture';
import {
  syncQuickCaptureAppShortcuts,
  syncQuickCaptureNotification,
} from '../lib/quickCaptureRuntime';

/**
 * Coordinates P34-B app shortcuts, quick-capture deep links, and opt-in quick-capture notification sync.
 * Mounted inside `LockGate` so `router.push` routes only after onboarding/unlock.
 */
export function QuickCaptureRuntime() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const handledInitialAction = useRef(false);
  const handledInitialUrl = useRef<string | null>(null);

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
      void syncQuickCaptureNotification(prefs.notificationActionEnabled);
    };

    const unsubscribe = metaStore.subscribe(applyMeta);
    void metaStore.getMeta().then(applyMeta).catch(() => undefined);

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return null;
}
