import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

import type { SharedPaymentInput } from '../domain/paymentSharing';

type NativeSharePaymentModule = {
  getPendingSharedPayment?: () => Promise<{ text?: string; subject?: string } | null>;
  addListener?: (eventName: string) => void;
  removeListeners?: (count: number) => void;
};

const SHARE_RECEIVED_EVENT = 'WealthWiseSharePaymentReceived';

function getNativeModule(): NativeSharePaymentModule | null {
  if (Platform.OS !== 'android') return null;
  return (
    (NativeModules.WealthWiseSharePayment as NativeSharePaymentModule | undefined) ?? null
  );
}

function normalizePayload(raw: { text?: string; subject?: string } | null | undefined): SharedPaymentInput | null {
  if (!raw || typeof raw.text !== 'string') return null;
  const text = raw.text.trim();
  if (!text) return null;
  const subject = typeof raw.subject === 'string' && raw.subject.trim().length > 0
    ? raw.subject.trim()
    : undefined;
  return subject ? { text, subject } : { text };
}

export async function getPendingSharedPayment(): Promise<SharedPaymentInput | null> {
  const mod = getNativeModule();
  if (!mod?.getPendingSharedPayment) return null;
  try {
    const raw = await mod.getPendingSharedPayment();
    return normalizePayload(raw);
  } catch {
    return null;
  }
}

export function subscribeSharedPayment(
  listener: (payload: SharedPaymentInput) => void,
): () => void {
  const mod = getNativeModule();
  if (!mod) return () => undefined;
  const emitter = new NativeEventEmitter(mod as never);
  const subscription = emitter.addListener(
    SHARE_RECEIVED_EVENT,
    (raw: { text?: string; subject?: string } | null | undefined) => {
      const normalized = normalizePayload(raw);
      if (normalized) listener(normalized);
    },
  );
  return () => subscription.remove();
}
