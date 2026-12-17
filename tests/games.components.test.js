// Keyboard interaction tests for the game components (#91): control keys are
// handled, everything else (Tab, browser keys, modifier shortcuts) passes
// through, and native button activation is preserved.
import { fireEvent, render, screen } from '@testing-library/react';
import OrbitSnake from '@/components/games/OrbitSnake';
import AsteroidSweeper from '@/components/games/AsteroidSweeper';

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

beforeEach(() => {
  mockLocale = 'en';
});

describe('OrbitSnake keyboard', () => {
  it('handles only its control keys and lets everything else through', () => {
    render(<OrbitSnake running={false} onScore={jest.fn()} />);
    const root = screen.getByRole('application');

    // fireEvent returns false when preventDefault was called on the event.
    expect(fireEvent.keyDown(root, { key: 'ArrowUp' })).toBe(false);
    expect(fireEvent.keyDown(root, { key: 'w' })).toBe(false);
    expect(fireEvent.keyDown(root, { key: 'W' })).toBe(false);
    expect(fireEvent.keyDown(root, { key: ' ' })).toBe(false);

    expect(fireEvent.keyDown(root, { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(root, { key: 'F5' })).toBe(true);
    expect(fireEvent.keyDown(root, { key: 'r', ctrlKey: true })).toBe(true);
  });

  it('shows the best score and hides it when there is none yet', () => {
    const { rerender } = render(
      <OrbitSnake running={false} onScore={jest.fn()} best={7} />,
    );
    expect(screen.getByText(/Best 7/)).toBeInTheDocument();

    rerender(<OrbitSnake running={false} onScore={jest.fn()} />);
    expect(screen.queryByText(/Best/)).toBeNull();
  });
});

describe('AsteroidSweeper keyboard', () => {
  it('flags the focused cell with F and unflags it again', () => {
    render(<AsteroidSweeper running={false} onWin={jest.fn()} />);
    const cell = screen.getAllByRole('button', { name: 'Hidden sector' })[0];

    fireEvent.keyDown(cell, { key: 'f' });
    const flagged = screen.getByRole('button', { name: 'Flagged sector' });
    expect(flagged).toBeInTheDocument();

    fireEvent.keyDown(flagged, { key: 'F' });
    expect(screen.queryByRole('button', { name: 'Flagged sector' })).toBeNull();
  });

  it('lets Tab, Enter and Space pass through to native focus and activation', () => {
    render(<AsteroidSweeper running={false} onWin={jest.fn()} />);
    const cell = screen.getAllByRole('button', { name: 'Hidden sector' })[0];

    expect(fireEvent.keyDown(cell, { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(cell, { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(cell, { key: ' ' })).toBe(true);
  });

  it('renders localized labels in another locale', () => {
    mockLocale = 'de';
    render(<AsteroidSweeper running={false} onWin={jest.fn()} best={12} />);
    expect(
      screen.getByRole('button', { name: 'Neuer Sektor' }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Verdeckter Sektor' }).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('Bestzeit 12 s')).toBeInTheDocument();
  });
});
