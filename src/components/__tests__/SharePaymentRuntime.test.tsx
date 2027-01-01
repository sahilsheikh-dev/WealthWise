import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { SharePaymentRuntime } from '../SharePaymentRuntime';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockPathname = '/';

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
  },
  usePathname: () => mockPathname,
}));

const mockGetPendingSharedPayment = jest.fn();
let liveListener: ((payload: { text: string; subject?: string }) => void) | null = null;

jest.mock('../../lib/sharePaymentIntent', () => ({
  getPendingSharedPayment: () => mockGetPendingSharedPayment(),
  subscribeSharedPayment: (listener: (payload: { text: string; subject?: string }) => void) => {
    liveListener = listener;
    return () => {
      liveListener = null;
    };
  },
}));

const mockGetInitialURL = jest.fn();
let urlListener: ((event: { url: string }) => void) | null = null;

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: {
    currentState: 'active',
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  Linking: {
    getInitialURL: () => mockGetInitialURL(),
    addEventListener: (_event: string, listener: (event: { url: string }) => void) => {
      urlListener = listener;
      return { remove: jest.fn() };
    },
  },
}));

describe('SharePaymentRuntime', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPathname = '/';
    liveListener = null;
    urlListener = null;
    mockGetPendingSharedPayment.mockResolvedValue(null);
    mockGetInitialURL.mockResolvedValue(null);
  });

  it('routes cold-start shared payment text to prefilled /transaction-form without saving', async () => {
    mockGetPendingSharedPayment.mockResolvedValueOnce({
      text: 'Paid ₹320 to Swiggy on 2026-12-19 via UPI',
    });

    await act(async () => {
      TestRenderer.create(<SharePaymentRuntime />);
      await Promise.resolve();
    });

    expect(mockPush).toHaveBeenCalledWith(
      '/transaction-form?type=expense&amount=320&date=2026-12-19&note=Swiggy&category=Food',
    );
  });

  it('routes warm-start shared payment events and replaces if already on /transaction-form', async () => {
    mockPathname = '/transaction-form';

    await act(async () => {
      TestRenderer.create(<SharePaymentRuntime />);
      await Promise.resolve();
    });

    act(() => {
      liveListener?.({ text: 'Spent Rs 850 at Uber on 2026-12-19' });
    });

    expect(mockReplace).toHaveBeenCalledWith(
      '/transaction-form?type=expense&amount=850&date=2026-12-19&note=Uber&category=Transport',
    );
  });

  it('routes wealthwise://share-payment deep links and ignores OTP shares', async () => {
    await act(async () => {
      TestRenderer.create(<SharePaymentRuntime />);
      await Promise.resolve();
    });

    act(() => {
      urlListener?.({ url: 'wealthwise://share-payment?text=OTP%20123456%20for%20Rs%20500' });
    });
    expect(mockPush).not.toHaveBeenCalled();

    act(() => {
      urlListener?.({
        url: 'wealthwise://share-payment?text=Paid%20%E2%82%B9199%20to%20Netflix%20on%202026-12-19',
      });
    });
    expect(mockPush).toHaveBeenCalledWith(
      '/transaction-form?type=expense&amount=199&date=2026-12-19&note=Netflix&category=Subscriptions',
    );
  });

  it('routes image-only UPI receipt shares with local imageUri or safe fallback error to /transaction-form (P35-D-R2)', async () => {
    mockGetPendingSharedPayment.mockResolvedValueOnce({
      text: '',
      imageOnly: true,
      imageUri: 'file:///cache/shared-receipts/receipt-1.jpg',
    });

    await act(async () => {
      TestRenderer.create(<SharePaymentRuntime />);
      await Promise.resolve();
    });

    expect(mockPush).toHaveBeenCalledWith(
      '/transaction-form?type=expense&shareImageOnly=1&shareImageUri=file%3A%2F%2F%2Fcache%2Fshared-receipts%2Freceipt-1.jpg',
    );

    mockPush.mockClear();
    mockGetPendingSharedPayment.mockResolvedValueOnce({
      text: 'Paid ₹500 to Swiggy on 2027-01-02',
      imageUri: 'file:///cache/shared-receipts/receipt-2.jpg',
    });

    await act(async () => {
      TestRenderer.create(<SharePaymentRuntime />);
      await Promise.resolve();
    });

    expect(mockPush).toHaveBeenCalledWith(
      '/transaction-form?type=expense&amount=500&date=2027-01-02&note=Swiggy&category=Food&shareImageUri=file%3A%2F%2F%2Fcache%2Fshared-receipts%2Freceipt-2.jpg',
    );

    mockPush.mockClear();
    mockGetPendingSharedPayment.mockResolvedValueOnce({
      text: '',
      imageOnly: true,
      imageError: true,
    });

    await act(async () => {
      TestRenderer.create(<SharePaymentRuntime />);
      await Promise.resolve();
    });

    expect(mockPush).toHaveBeenCalledWith(
      '/transaction-form?type=expense&shareImageOnly=1&shareImageError=1',
    );
  });
});
