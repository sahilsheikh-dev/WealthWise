import * as QuickActions from 'expo-quick-actions';
import { router, usePathname } from 'expo-router';
import { Linking } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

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
});
