// Games hooks and window integration (#91): the loop pauses when the window
// is minimised or loses focus, and keyboard input stays inside the game.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import useGameLoop from '@/hooks/useGameLoop';
import useKeyboard from '@/hooks/useKeyboard';
import GamesApp, { useWindowRunning } from '@/pages/apps/games';
import { useApp } from '@/context/AppContext';

let mockLocale = 'en';

jest.mock('@/context/I18nContext', () => ({
  useI18n: () => {
    const { messagesFor, translate } = jest.requireActual('@/lib/i18n');
    return {
      locale: mockLocale,
      t: (key, vars) =>
        translate(messagesFor(mockLocale), messagesFor('en'), key, vars),
    };
  },
}));

jest.mock('@/context/AppContext', () => ({
  useApp: jest.fn(),
}));
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));

const mockState = ({ activeApp = 'games', isMinimized = false } = {}) => ({
  state: {
    activeApp,
    openApps: [{ id: 'games', isMinimized }],
  },
  dispatch: jest.fn(),
});

function LoopProbe({ running, onFrame }) {
  useGameLoop(onFrame, { running });
  return null;
}

function KeyboardProbe({ onKey }) {
  const { onKeyDown } = useKeyboard(onKey);
  return (
    <div>
      <div data-testid="game-root" tabIndex={0} onKeyDown={onKeyDown}>
        <input data-testid="inner-input" />
      </div>
      <button data-testid="outside">outside</button>
    </div>
  );
}

describe('useGameLoop', () => {
  let rafCallbacks;
  let raf;
  let cancel;

  beforeEach(() => {
    rafCallbacks = new Map();
    let id = 0;
    raf = jest.fn((cb) => {
      id += 1;
      rafCallbacks.set(id, cb);
      return id;
    });
    cancel = jest.fn((id) => rafCallbacks.delete(id));
    global.requestAnimationFrame = raf;
    global.cancelAnimationFrame = cancel;
  });

  const pump = (now) => {
    const callbacks = [...rafCallbacks.values()];
    rafCallbacks.clear();
    callbacks.forEach((cb) => cb(now));
  };

  it('calls onFrame while running and stops when paused', () => {
    const onFrame = jest.fn();
    const { rerender } = render(
      <LoopProbe running={false} onFrame={onFrame} />,
    );
    expect(raf).not.toHaveBeenCalled();

    rerender(<LoopProbe running onFrame={onFrame} />);
    pump(0);
    pump(16);
    expect(onFrame).toHaveBeenCalledTimes(2);
    expect(onFrame).toHaveBeenLastCalledWith(16);

    // Pause: pending frame is cancelled and nothing new is scheduled.
    rerender(<LoopProbe running={false} onFrame={onFrame} />);
    pump(32);
    expect(onFrame).toHaveBeenCalledTimes(2);
  });

  it('clamps huge deltas after the tab slept', () => {
    const onFrame = jest.fn();
    render(<LoopProbe running onFrame={onFrame} />);
    pump(0);
    pump(5000);
    expect(onFrame).toHaveBeenLastCalledWith(100);
  });
});

describe('useKeyboard', () => {
  it('handles keys on the game root and ignores everything else', () => {
    const onKey = jest.fn();
    render(<KeyboardProbe onKey={onKey} />);

    fireEvent.keyDown(screen.getByTestId('game-root'), { key: 'ArrowUp' });
    expect(onKey).toHaveBeenCalledWith('ArrowUp', expect.anything());

    fireEvent.keyDown(screen.getByTestId('outside'), { key: 'ArrowUp' });
    expect(onKey).toHaveBeenCalledTimes(1);
  });

  it('never steals keys from text inputs', () => {
    const onKey = jest.fn();
    render(<KeyboardProbe onKey={onKey} />);
    fireEvent.keyDown(screen.getByTestId('inner-input'), { key: 'a' });
    expect(onKey).not.toHaveBeenCalled();
  });

  it('restricts handling to the given key list', () => {
    const onKey = jest.fn();
    function LimitedProbe() {
      const { onKeyDown } = useKeyboard(onKey, { keys: ['x'] });
      return <div data-testid="limited" tabIndex={0} onKeyDown={onKeyDown} />;
    }
    render(<LimitedProbe />);

    const root = screen.getByTestId('limited');
    expect(fireEvent.keyDown(root, { key: 'x' })).toBe(false);
    expect(onKey).toHaveBeenCalledTimes(1);

    // Unlisted keys pass through untouched (Tab keeps moving focus).
    expect(fireEvent.keyDown(root, { key: 'y' })).toBe(true);
    expect(fireEvent.keyDown(root, { key: 'Tab' })).toBe(true);
    expect(onKey).toHaveBeenCalledTimes(1);

    // Single letters match case-insensitively.
    fireEvent.keyDown(root, { key: 'X' });
    expect(onKey).toHaveBeenCalledTimes(2);
  });

  it('lets modifier shortcuts through untouched', () => {
    const onKey = jest.fn();
    render(<KeyboardProbe onKey={onKey} />);
    const root = screen.getByTestId('game-root');

    expect(fireEvent.keyDown(root, { key: 'r', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(root, { key: 'r', metaKey: true })).toBe(true);
    expect(fireEvent.keyDown(root, { key: 'F5', altKey: true })).toBe(true);
    expect(onKey).not.toHaveBeenCalled();
  });

  it('keeps native Enter/Space activation on buttons', () => {
    function ButtonProbe() {
      const { onKeyDown } = useKeyboard(jest.fn());
      return (
        <div data-testid="game-root" tabIndex={0} onKeyDown={onKeyDown}>
          <button data-testid="cell">cell</button>
        </div>
      );
    }
    render(<ButtonProbe />);
    const cell = screen.getByTestId('cell');

    expect(fireEvent.keyDown(cell, { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(cell, { key: ' ' })).toBe(true);
  });
});

describe('useWindowRunning', () => {
  function Probe() {
    const running = useWindowRunning();
    return <span data-testid="running">{String(running)}</span>;
  }

  it('is true only while the window is active and not minimised', () => {
    useApp.mockReturnValue(mockState());
    const { rerender } = render(<Probe />);
    expect(screen.getByTestId('running').textContent).toBe('true');

    useApp.mockReturnValue(mockState({ isMinimized: true }));
    rerender(<Probe />);
    expect(screen.getByTestId('running').textContent).toBe('false');

    useApp.mockReturnValue(mockState({ activeApp: 'notes' }));
    rerender(<Probe />);
    expect(screen.getByTestId('running').textContent).toBe('false');
  });
});

describe('GamesApp launcher', () => {
  beforeEach(() => {
    mockLocale = 'en';
    window.localStorage.clear();
    useApp.mockReturnValue(mockState());
  });

  it('lists both games and shows stored best scores', () => {
    window.localStorage.setItem(
      'orbitos-games:scores:u1',
      JSON.stringify({ snake: 7, sweeper: 33 }),
    );
    render(<GamesApp />);
    expect(screen.getByText('Orbit Snake')).toBeInTheDocument();
    expect(screen.getByText('Asteroid Sweeper')).toBeInTheDocument();
    expect(screen.getByText('7 stars')).toBeInTheDocument();
    expect(screen.getByText('33s best')).toBeInTheDocument();
  });

  it('opens a game from the launcher', () => {
    render(<GamesApp />);
    fireEvent.click(screen.getByText('Asteroid Sweeper'));
    expect(screen.getByTestId('sweeper-grid')).toBeInTheDocument();
    fireEvent.click(screen.getByText('← Arcade'));
    expect(screen.getByText('Orbit Snake')).toBeInTheDocument();
  });

  it('renders localized launcher labels in another locale', () => {
    mockLocale = 'de';
    window.localStorage.setItem(
      'orbitos-games:scores:u1',
      JSON.stringify({ snake: 5, sweeper: 20 }),
    );
    render(<GamesApp />);
    expect(screen.getByText('5 Sterne')).toBeInTheDocument();
    expect(screen.getByText('20 s Bestzeit')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Highscores werden auf diesem Gerät für dein Konto gespeichert.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('Orbit Snake'));
    expect(
      screen.getByRole('button', { name: '← Spielhalle' }),
    ).toBeInTheDocument();
  });
});
