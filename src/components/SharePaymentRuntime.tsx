import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import {
  buildSharedPaymentFormRoute,
  parseSharedPaymentText,
  parseSharePaymentDeepLink,
  type SharedPaymentInput,
} from '../domain/paymentSharing';
import {
  getPendingSharedPayment,
  subscribeSharedPayment,
} from '../lib/sharePaymentIntent';

/**
 * Handles user-initiated payment confirmation shares (Android ACTION_SEND text/plain
 * and `wealthwise://share-payment?text=...` deep links) inside `LockGate`, opening
 * `/transaction-form` with parsed fields prefilled without saving automatically.
 */
export function SharePaymentRuntime() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const handledInitialUrl = useRef<string | null>(null);
  const lastHandledPayload = useRef<string | null>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const openSharedPayment = (input: SharedPaymentInput) => {
      const dedupKey = `${input.subject ?? ''}|${input.text}|${input.imageOnly ? '1' : '0'}`;
      if (lastHandledPayload.current === dedupKey) return;
      const draft = parseSharedPaymentText(input);
      if (!draft) return;
      lastHandledPayload.current = dedupKey;
      const route = buildSharedPaymentFormRoute(draft) as Href;
      if (pathnameRef.current === '/transaction-form') {
        router.replace(route);
      } else {
        router.push(route);
      }
    };

    const checkPendingNativeShare = async () => {
      if (Platform.OS !== 'android') return;
      const pending = await getPendingSharedPayment();
      if (pending) openSharedPayment(pending);
    };

    void checkPendingNativeShare();

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkPendingNativeShare();
      }
    });

    const nativeShareSub = subscribeSharedPayment(openSharedPayment);

    void Linking.getInitialURL()
      .then((url) => {
        if (!url || handledInitialUrl.current === url) return;
        handledInitialUrl.current = url;
        const sharedText = parseSharePaymentDeepLink(url);
        if (sharedText) openSharedPayment({ text: sharedText });
      })
      .catch(() => undefined);

    const linkingSub = Linking.addEventListener('url', ({ url }) => {
      const sharedText = parseSharePaymentDeepLink(url);
      if (sharedText) openSharedPayment({ text: sharedText });
    });

    return () => {
      appStateSub.remove();
      nativeShareSub();
      linkingSub.remove();
    };
  }, []);

  return null;
}
