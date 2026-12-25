import { render } from '@testing-library/react';
import useWindowShortcuts, {
  WINDOW_TOGGLE_MAXIMIZE_EVENT,
  getNextWindowToFocus,
  getWindowShortcutAction,
} from '@/hooks/useWindowShortcuts';
import { TOGGLE_LAUNCHER_EVENT } from '@/components/Launcher';

function ShortcutHarness(props) {
  useWindowShortcuts(props);
  return null;
}

describe('getWindowShortcutAction', () => {
  it('recognizes Alt+Shift window management shortcuts', () => {
    expect(
      getWindowShortcutAction({
        altKey: true,
        shiftKey: true,
        key: 'w',
        code: 'KeyW',
      }),
    ).toBe('close');
    expect(
      getWindowShortcutAction({
        altKey: true,
        shiftKey: true,
        key: 'M',
        code: 'KeyM',
      }),
    ).toBe('minimize');
    expect(
      getWindowShortcutAction({
        altKey: true,
        shiftKey: true,
        key: 'Enter',
        code: 'Enter',
      }),
    ).toBe('maximize');
    expect(
      getWindowShortcutAction({
        altKey: true,
        shiftKey: true,
        key: 'ArrowRight',
        code: 'ArrowRight',
      }),
    ).toBe('cycle-next');
    expect(
      getWindowShortcutAction({
        altKey: true,
        shiftKey: true,
        key: 'ArrowLeft',
        code: 'ArrowLeft',
      }),
    ).toBe('cycle-prev');
  });

  it('ignores events without Alt+Shift or with extra modifiers', () => {
    expect(
      getWindowShortcutAction({ altKey: false, shiftKey: true, key: 'w' }),
    ).toBeNull();
    expect(
      getWindowShortcutAction({
        altKey: true,
        shiftKey: true,
        ctrlKey: true,
        key: 'w',
      }),
    ).toBeNull();
  });
});

describe('getNextWindowToFocus', () => {
  const apps = [
    { id: 'notes', isMinimized: false },
    { id: 'grouped', groupId: 'g1', isMinimized: false },
    { id: 'browser', isMinimized: true },
    { id: 'monitor', isMinimized: false },
  ];

  it('cycles forward and backward skipping grouped windows', () => {
    expect(getNextWindowToFocus(apps, 'notes', 1)?.id).toBe('browser');
    expect(getNextWindowToFocus(apps, 'monitor', 1)?.id).toBe('notes');
    expect(getNextWindowToFocus(apps, 'notes', -1)?.id).toBe('monitor');
    expect(getNextWindowToFocus(apps, null, 1)?.id).toBe('notes');
    expect(getNextWindowToFocus(apps, null, -1)?.id).toBe('monitor');
  });
});

describe('useWindowShortcuts', () => {
  it('closes, minimizes, maximizes, and cycles windows', () => {
    const dispatch = jest.fn();
    const maximizeListener = jest.fn();
    window.addEventListener(WINDOW_TOGGLE_MAXIMIZE_EVENT, maximizeListener);

    render(
      <ShortcutHarness
        openApps={[
          { id: 'notes', isMinimized: false },
          { id: 'browser', isMinimized: true },
        ]}
        activeApp="notes"
        windowGroups={[]}
        dispatch={dispatch}
      />,
    );

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'W',
        code: 'KeyW',
        altKey: true,
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: 'CLOSE_APP',
      payload: 'notes',
    });

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'M',
        code: 'KeyM',
        altKey: true,
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: 'MINIMIZE_APP',
      payload: { appId: 'notes' },
    });

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        altKey: true,
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(maximizeListener).toHaveBeenCalledTimes(1);
    expect(maximizeListener.mock.calls[0][0].detail).toEqual({
      appId: 'notes',
    });

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        code: 'ArrowRight',
        altKey: true,
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: 'RESTORE_APP',
      payload: { appId: 'browser' },
    });

    window.removeEventListener(WINDOW_TOGGLE_MAXIMIZE_EVENT, maximizeListener);
  });

  it('does not trigger shortcuts inside editable elements or when disabled', () => {
    const dispatch = jest.fn();
    const { rerender } = render(
      <ShortcutHarness
        openApps={[{ id: 'notes', isMinimized: false }]}
        activeApp="notes"
        dispatch={dispatch}
      />,
    );

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'W',
        code: 'KeyW',
        altKey: true,
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(dispatch).not.toHaveBeenCalled();
    document.body.removeChild(input);

    rerender(
      <ShortcutHarness
        openApps={[{ id: 'notes', isMinimized: false }]}
        activeApp="notes"
        dispatch={dispatch}
        disabled
      />,
    );

    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'W',
        code: 'KeyW',
        altKey: true,
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(dispatch).not.toHaveBeenCalled();

    rerender(
      <ShortcutHarness
        openApps={[{ id: 'notes', isMinimized: false }]}
        activeApp="notes"
        dispatch={dispatch}
      />,
    );

    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.appendChild(dialog);
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'W',
        code: 'KeyW',
        altKey: true,
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(dispatch).not.toHaveBeenCalled();
    document.body.removeChild(dialog);

    expect(TOGGLE_LAUNCHER_EVENT).toBe('orbitos:toggle-launcher');
  });
});
