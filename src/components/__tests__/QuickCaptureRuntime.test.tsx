import * as QuickActions from 'expo-quick-actions';
import { Accelerometer } from 'expo-sensors';
import { router, usePathname } from 'expo-router';
import { AppState, Linking } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

import { metaStore } from '../../data/store';
import { syncQuickCaptureNotification } from '../../lib/quickCaptureRuntime';
import { QuickCaptureRuntime } from '../QuickCaptureRuntime';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  usePathname: jest.fn(() => '/'),
}));

jest.mock('../../data/store', () => ({
  metaStore: {
    getMeta: jest.fn(async () => ({})),
    subscribe: jest.fn(() => () => undefined),
  },
}));

jest.mock('../../lib/quickCaptureRuntime', () => ({
  syncQuickCaptureAppShortcuts: jest.fn(async () => true),
  syncQuickCaptureDefaultType: jest.fn(),
  syncQuickCaptureNotification: jest.fn(async () => undefined),
}));

describe('QuickCaptureRuntime (P34-B)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (usePathname as jest.Mock).mockReturnValue('/');
  });

  it('routes app shortcut and deep-link quick-capture events to /transaction-form', async () => {
    let actionListener: ((action: QuickActions.Action) => void) | undefined;
    (QuickActions.addListener as jest.Mock).mockImplementation((cb) => {
      actionListener = cb;
      return { remove: jest.fn() };
    });

    let urlListener: ((event: { url: string }) => void) | undefined;
    const addUrlSpy = jest.spyOn(Linking, 'addEventListener').mockImplementation((_event, cb) => {
      urlListener = cb as (event: { url: string }) => void;
      return { remove: jest.fn() } as never;
    });
    const initialUrlSpy = jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);

    await act(async () => {
      TestRenderer.create(<QuickCaptureRuntime />);
    });

    expect(actionListener).toBeDefined();
    act(() => {
      actionListener?.({ id: 'quick-add-income', title: 'Add Income', params: { type: 'income' } });
    });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/transaction-form',
      params: { type: 'income' },
    });

    expect(urlListener).toBeDefined();
    act(() => {
      urlListener?.({ url: 'wealthwise://transaction-form?type=invest' });
    });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/transaction-form',
      params: { type: 'invest' },
    });

    addUrlSpy.mockRestore();
    initialUrlSpy.mockRestore();
  });

  it('does not push a duplicate /transaction-form route when already on /transaction-form', async () => {
    (usePathname as jest.Mock).mockReturnValue('/transaction-form');
    let actionListener: ((action: QuickActions.Action) => void) | undefined;
    (QuickActions.addListener as jest.Mock).mockImplementation((cb) => {
      actionListener = cb;
      return { remove: jest.fn() };
    });
    const addUrlSpy = jest.spyOn(Linking, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    const initialUrlSpy = jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);

    await act(async () => {
      TestRenderer.create(<QuickCaptureRuntime />);
    });

    act(() => {
      actionListener?.({ id: 'quick-add-expense', title: 'Add Expense', params: { type: 'expense' } });
    });
    expect(router.push).not.toHaveBeenCalled();

    addUrlSpy.mockRestore();
    initialUrlSpy.mockRestore();
  });

  it('subscribes to foreground Accelerometer only when opted in and routes strong shakes', async () => {
    let accelListener: ((sample: { x: number; y: number; z: number }) => void) | undefined;
    (Accelerometer.addListener as jest.Mock).mockImplementation((cb) => {
      accelListener = cb;
      return { remove: jest.fn() };
    });
    const addUrlSpy = jest.spyOn(Linking, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    const initialUrlSpy = jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });

    (metaStore.getMeta as jest.Mock).mockResolvedValueOnce({
      quickCapture: { notificationActionEnabled: false, shakeToAddEnabled: true, defaultTransactionType: 'income' },
    });

    await act(async () => {
      TestRenderer.create(<QuickCaptureRuntime />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(Accelerometer.addListener).toHaveBeenCalledTimes(1);
    act(() => {
      accelListener?.({ x: 2.2, y: 1.4, z: 0.2 });
    });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/transaction-form',
      params: { type: 'expense' },
    });

    addUrlSpy.mockRestore();
    initialUrlSpy.mockRestore();
  });

  it('syncs quick-capture notification only when notificationActionEnabled changes across meta updates', async () => {
    let metaListener: ((meta: Record<string, unknown>) => void) | undefined;
    (metaStore.subscribe as jest.Mock).mockImplementation((cb) => {
      metaListener = cb;
      return () => undefined;
    });
    (metaStore.getMeta as jest.Mock).mockResolvedValueOnce({
      quickCapture: { notificationActionEnabled: true, shakeToAddEnabled: false },
    });
    const addUrlSpy = jest.spyOn(Linking, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    const initialUrlSpy = jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);

    await act(async () => {
      TestRenderer.create(<QuickCaptureRuntime />);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(syncQuickCaptureNotification).toHaveBeenCalledTimes(1);
    expect(syncQuickCaptureNotification).toHaveBeenCalledWith(true);

    act(() => {
      metaListener?.({
        quickCapture: { notificationActionEnabled: true, shakeToAddEnabled: false },
        sortPreferences: { homeDue: { key: 'date', dir: 'asc' } },
      });
    });
    expect(syncQuickCaptureNotification).toHaveBeenCalledTimes(1);

    act(() => {
      metaListener?.({
        quickCapture: { notificationActionEnabled: false, shakeToAddEnabled: false },
      });
    });
    expect(syncQuickCaptureNotification).toHaveBeenCalledTimes(2);
    expect(syncQuickCaptureNotification).toHaveBeenLastCalledWith(false);

    addUrlSpy.mockRestore();
    initialUrlSpy.mockRestore();
  });
});
