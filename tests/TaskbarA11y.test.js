/**
 * @fileoverview Accessibility tests for the Taskbar (#81)
 *
 * Verifies that taskbar controls expose accessible names and the right
 * menu/dialog semantics. The I18n mock returns the key itself, so names are
 * asserted as their translation keys.
 */

const { render, screen, fireEvent } = require('@testing-library/react');
const React = require('react');

const mockState = { openApps: [], activeApp: null };
const mockDispatch = jest.fn();

jest.mock('../src/context/AppContext', () => ({
  useApp: () => ({ state: mockState, dispatch: mockDispatch }),
}));

jest.mock('../src/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      glass: 'glass',
      startMenu: 'start-menu',
      text: { startMenu: 'text-start-menu' },
    },
  }),
}));

jest.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({ user: { username: 'ada', displayName: 'Ada' } }),
}));

jest.mock('../src/context/I18nContext', () => ({
  useI18n: () => ({
    t: (key) => key,
    locale: 'en',
    locales: [],
    setLocale: jest.fn(),
  }),
}));

jest.mock('../src/context/MusicContext', () => ({
  useMusic: () => ({
    currentTrack: null,
    isPlaying: false,
    hasStarted: false,
    togglePlay: jest.fn(),
    next: jest.fn(),
    previous: jest.fn(),
  }),
}));

jest.mock('../src/components/NotificationCenter', () => () => null);

const Taskbar = require('../src/components/Taskbar').default;

describe('Taskbar accessibility (#81)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockState.openApps = [];
    mockState.activeApp = null;
  });

  test('the bar is a labelled landmark', () => {
    render(React.createElement(Taskbar));

    // A plain labelled region, not role="toolbar": toolbar would promise
    // arrow-key roving navigation we do not implement yet (#81 follow-up).
    const region = screen.getByRole('region', { name: 'taskbar.label' });
    expect(region).toBeInTheDocument();
  });

  test('the start button has an accessible name and menu semantics', () => {
    render(React.createElement(Taskbar));

    const start = screen.getByRole('button', { name: 'taskbar.startMenu' });
    expect(start).toHaveAttribute('aria-haspopup', 'menu');
    expect(start).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(start);
    expect(start).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu', { name: 'taskbar.startMenu' });
    expect(menu).toBeInTheDocument();
    expect(menu).toHaveClass('max-h-[calc(100vh-5.5rem)]', 'overflow-y-auto');
  });

  test('the clock exposes a dialog popup it can open', () => {
    render(React.createElement(Taskbar));

    const clock = screen.getByTestId('clock');
    expect(clock).toHaveAttribute('aria-haspopup', 'dialog');
    expect(clock).toHaveAttribute('aria-expanded', 'false');
  });

  test('the window-groups button has an accessible name', () => {
    render(React.createElement(Taskbar));

    expect(
      screen.getByRole('button', { name: 'taskbar.windowGroupManager' }),
    ).toBeInTheDocument();
  });

  test('an open app button is named after the app and its dot is hidden', () => {
    mockState.openApps = [{ id: 'notes', name: 'Notes', icon: '/x.svg' }];
    mockState.activeApp = 'notes';

    const { container } = render(React.createElement(Taskbar));

    // The taskbar entry is named after the app (convention), and the active
    // app is marked pressed.
    const button = screen.getByRole('button', { name: 'Notes' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    // The coloured status dot is decorative and hidden from assistive tech.
    expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
  });

  test('a minimized app keeps the app name and is not pressed', () => {
    mockState.openApps = [
      { id: 'notes', name: 'Notes', icon: '/x.svg', isMinimized: true },
    ];

    render(React.createElement(Taskbar));

    const button = screen.getByRole('button', { name: 'Notes' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  test('renders a launcher trigger button and dispatches the toggle event', () => {
    const onToggleLauncher = jest.fn();
    window.addEventListener('orbitos:toggle-launcher', onToggleLauncher);

    render(React.createElement(Taskbar));

    const launcherButton = screen.getByRole('button', {
      name: 'taskbar.openLauncher',
    });
    expect(launcherButton).toHaveClass('focus-visible:outline-current');
    fireEvent.click(launcherButton);
    expect(onToggleLauncher).toHaveBeenCalledTimes(1);

    window.removeEventListener('orbitos:toggle-launcher', onToggleLauncher);
  });

  test('exposes an overflow toggle for narrow screens and a scrollable open-apps tray', () => {
    mockState.openApps = [{ id: 'notes', name: 'Notes', icon: '/x.svg' }];
    render(React.createElement(Taskbar));

    const tray = screen.getByLabelText('taskbar.openApps');
    expect(tray).toHaveClass('overflow-x-auto', 'min-w-0');

    const overflowBtn = screen.getByRole('button', {
      name: 'taskbar.moreWidgets',
    });
    expect(overflowBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(overflowBtn);
    expect(overflowBtn).toHaveAttribute('aria-expanded', 'true');
  });
});
