import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

import type { SharedPaymentInput } from '../domain/paymentSharing';

type NativeSharePaymentPayload = {
  text?: string;
  subject?: string;
  imageOnly?: boolean;
  imageUri?: string;
  imageError?: boolean;
};

type NativeSharePaymentModule = {
  getPendingSharedPayment?: () => Promise<NativeSharePaymentPayload | null>;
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

function normalizePayload(raw: NativeSharePaymentPayload | null | undefined): SharedPaymentInput | null {
  if (!raw) return null;
  const text = typeof raw.text === 'string' ? raw.text.trim() : '';
  const subject = typeof raw.subject === 'string' && raw.subject.trim().length > 0
    ? raw.subject.trim()
    : undefined;
  const imageOnly = raw.imageOnly === true;
  const imageUri = typeof raw.imageUri === 'string' && raw.imageUri.trim().length > 0
    ? raw.imageUri.trim()
    : undefined;
  const imageError = raw.imageError === true;
  if (!text && !imageOnly && !imageUri && !imageError) return null;
  return {
    text,
    ...(subject ? { subject } : {}),
    ...(imageOnly ? { imageOnly: true } : {}),
    ...(imageUri ? { imageUri } : {}),
    ...(imageError ? { imageError: true } : {}),
  };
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
    (raw: NativeSharePaymentPayload | null | undefined) => {
      const normalized = normalizePayload(raw);
      if (normalized) listener(normalized);
    },
  );
  return () => subscription.remove();
}
