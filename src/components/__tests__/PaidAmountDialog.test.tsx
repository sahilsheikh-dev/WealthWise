import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

import { PaidAmountDialog } from '../PaidAmountDialog';

jest.mock('../../theme/useTheme', () => ({
  useTheme: () => ({ colors: { text2: '#666', border: '#ccc', surface: '#fff' } }),
}));

jest.mock('../form/DateField', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    DateField: (props: Record<string, unknown>) => ReactModule.createElement('date-field', props),
  };
});

jest.mock('../form/MoneyField', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    MoneyField: (props: Record<string, unknown>) => ReactModule.createElement('money-field', props),
  };
});

jest.mock('../IconButton', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    IconButton: (props: Record<string, unknown>) =>
      ReactModule.createElement('iconbutton', {
        ...props,
        accessibilityLabel: props.label,
        accessibilityHint: props.hint,
      }),
  };
});

jest.mock('../TopAnchoredSheet', () => {
  const ReactModule = jest.requireActual('react') as typeof React;
  return {
    TopAnchoredSheet: ({ children, visible, onClose }: {
      children: React.ReactNode;
      visible: boolean;
      onClose: () => void;
    }) => visible ? ReactModule.createElement('sheet', { onClose }, children) : null,
  };
});

describe('PaidAmountDialog', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    act(() => {
      jest.runAllTimers();
    });
    jest.useRealTimers();
  });

  it('renders paid amount and payment date defaulting to today', () => {
    const onPaid = jest.fn();
    const onNotPaid = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;

    act(() => {
      renderer = TestRenderer.create(
        <PaidAmountDialog
          visible={true}
          title="Electricity bill"
          dueAmount={150}
          dueDate="2026-11-20"
          defaultDate="2026-11-22"
          onPaid={onPaid}
          onNotPaid={onNotPaid}
        />,
      );
    });

    if (!renderer) throw new Error('Renderer not initialized');

    const moneyField = renderer.root.findByProps({ accessibilityLabel: 'Paid amount' });
    expect(moneyField.props.value).toBe('150');

    const dateField = renderer.root.findByProps({ accessibilityLabel: 'Payment date' });
    expect(dateField.props.value).toBe('2026-11-22');
    expect(dateField.props.label).toBe('Payment date');
  });

  it('keeps the existing choice dialog presentation and adds the styled save tick when save mode is omitted', () => {
    const onPaid = jest.fn();
    const onNotPaid = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PaidAmountDialog
          visible
          title="Home due"
          dueAmount={75}
          onPaid={onPaid}
          onNotPaid={onNotPaid}
        />,
      );
    });
    if (!renderer) throw new Error('Renderer not initialized');
    const close = renderer.root.findByProps({ accessibilityLabel: 'Close payment confirmation' });
    const tick = renderer.root.findByProps({ accessibilityLabel: 'Mark as paid' });
    expect(close.props.icon).toBe('x');
    expect(tick.props.icon).toBe('check');
    expect(tick.props.variant).toBe('primary');
    expect(renderer.root.findAll((node) => node.props.label === 'Paid')).toHaveLength(1);
    expect(renderer.root.findAll((node) => node.props.label === 'Not paid')).toHaveLength(1);

    act(() => close.props.onPress());
    expect(onNotPaid).toHaveBeenCalledTimes(1);
    expect(onPaid).not.toHaveBeenCalled();

    act(() => tick.props.onPress());
    expect(onPaid).toHaveBeenCalledWith(75, expect.any(String));
  });

  it('submits with modified amount and modified payment date', () => {
    const onPaid = jest.fn();
    const onNotPaid = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;

    act(() => {
      renderer = TestRenderer.create(
        <PaidAmountDialog
          visible={true}
          title="Internet bill"
          dueAmount={60}
          dueDate="2026-11-15"
          defaultDate="2026-11-22"
          mode="save"
          onPaid={onPaid}
          onNotPaid={onNotPaid}
        />,
      );
    });

    if (!renderer) throw new Error('Renderer not initialized');

    const moneyField = renderer.root.findByProps({ accessibilityLabel: 'Paid amount' });
    const dateField = renderer.root.findByProps({ accessibilityLabel: 'Payment date' });

    act(() => {
      moneyField.props.onChangeText('65');
      dateField.props.onChange('2026-11-18');
    });

    const save = renderer.root.findByProps({ accessibilityLabel: 'Mark as paid' });
    expect(save.props.icon).toBe('check');
    expect(renderer.root.findAll((node) => node.props.label === 'Paid')).toHaveLength(0);
    expect(renderer.root.findAll((node) => node.props.label === 'Not paid')).toHaveLength(0);
    act(() => save.props.onPress());

    expect(onPaid).toHaveBeenCalledWith(65, '2026-11-18');
    expect(onNotPaid).not.toHaveBeenCalled();
  });

  it('rejects invalid payment date or amount', () => {
    const onPaid = jest.fn();
    const onNotPaid = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;

    act(() => {
      renderer = TestRenderer.create(
        <PaidAmountDialog
          visible={true}
          title="Water bill"
          dueAmount={40}
          defaultDate="2026-11-22"
          mode="save"
          onPaid={onPaid}
          onNotPaid={onNotPaid}
        />,
      );
    });

    if (!renderer) throw new Error('Renderer not initialized');

    const moneyField = renderer.root.findByProps({ accessibilityLabel: 'Paid amount' });
    const dateField = renderer.root.findByProps({ accessibilityLabel: 'Payment date' });

    // Invalid amount
    act(() => {
      moneyField.props.onChangeText('0');
    });
    const save = renderer.root.findByProps({ accessibilityLabel: 'Mark as paid' });
    act(() => {
      save.props.onPress();
    });
    expect(onPaid).not.toHaveBeenCalled();

    // Invalid date
    act(() => {
      moneyField.props.onChangeText('40');
      dateField.props.onChange('invalid-date');
    });
    act(() => {
      save.props.onPress();
    });
    expect(onPaid).not.toHaveBeenCalled();
  });

  it('calls onNotPaid when cancelled', () => {
    const onPaid = jest.fn();
    const onNotPaid = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;

    act(() => {
      renderer = TestRenderer.create(
        <PaidAmountDialog
          visible={true}
          title="Rent"
          dueAmount={1000}
          mode="save"
          onPaid={onPaid}
          onNotPaid={onNotPaid}
        />,
      );
    });

    if (!renderer) throw new Error('Renderer not initialized');

    const sheet = renderer.root.findAll((node) => String(node.type) === 'sheet')[0];
    if (!sheet) throw new Error('Expected the payment dialog sheet.');
    act(() => {
      sheet.props.onClose();
    });

    expect(onNotPaid).toHaveBeenCalled();
    expect(onPaid).not.toHaveBeenCalled();
  });

  it('exposes the tick as the save action and dismisses without recording when the sheet closes', () => {
    const onPaid = jest.fn();
    const onNotPaid = jest.fn();
    let renderer: TestRenderer.ReactTestRenderer | undefined;

    act(() => {
      renderer = TestRenderer.create(
        <PaidAmountDialog
          visible={true}
          title="Rent"
          dueAmount={1000}
          mode="save"
          onPaid={onPaid}
          onNotPaid={onNotPaid}
        />,
      );
    });

    if (!renderer) throw new Error('Renderer not initialized');
    const save = renderer.root.findByProps({ accessibilityLabel: 'Mark as paid' });
    const close = renderer.root.findByProps({ accessibilityLabel: 'Close payment confirmation' });
    expect(close.props.icon).toBe('x');
    expect(save.props.icon).toBe('check');
    expect(save.props.variant).toBe('primary');
    act(() => close.props.onPress());
    expect(onNotPaid).toHaveBeenCalledTimes(1);
    expect(onPaid).not.toHaveBeenCalled();
    act(() => save.props.onPress());
    expect(onPaid).toHaveBeenCalledTimes(1);

    const sheet = renderer.root.findAll((node) => String(node.type) === 'sheet')[0];
    if (!sheet) throw new Error('Expected the payment dialog sheet.');
    act(() => sheet.props.onClose());
    expect(onNotPaid).toHaveBeenCalledTimes(2);
  });

  it('uses the action type for the investment confirmation prompt and fields', () => {
    let renderer: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      renderer = TestRenderer.create(
        <PaidAmountDialog
          visible={true}
          title="Emergency savings"
          dueAmount={125}
          actionLabel="Invested"
          mode="save"
          onPaid={jest.fn()}
          onNotPaid={jest.fn()}
        />,
      );
    });
    if (!renderer) throw new Error('Renderer not initialized');
    expect(renderer.root.findByProps({ accessibilityLabel: 'Invested amount' })).toBeDefined();
    expect(renderer.root.findAll((node) => node.children.join('') === 'Was this invested?')).toHaveLength(1);
    expect(renderer.root.findByProps({ accessibilityLabel: 'Mark as invested' }).props.icon).toBe('check');
    expect(renderer.root.findAll((node) => node.props.label === 'Invested')).toHaveLength(0);
    expect(renderer.root.findAll((node) => node.props.label === 'Not invested')).toHaveLength(0);
  });
});
