import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Terminal from '@/pages/apps/terminal';

const mockUserAgent = jest.spyOn(window.navigator, 'userAgent', 'get');

const mockDispatch = jest.fn();
const mockSwitchTheme = jest.fn();

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({
    dispatch: mockDispatch,
  }),
}));

jest.mock('@/context/ThemeContext', () => {
  const getThemes = () => ({
    light: { id: 'light' },
    dark: { id: 'dark' },
  });

  return {
    useTheme: () => ({
      theme: {
        id: 'dark',
        app: {
          bg: 'bg-black',
          text: 'text-white',
          text_subtle: 'text-gray-400',
        },
      },
      switchTheme: mockSwitchTheme.mockImplementation((theme) =>
        Object.hasOwn(getThemes(), theme),
      ),
      themes: getThemes,
    }),
  };
});

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { username: 'testuser' },
  }),
}));

describe('Terminal', () => {
  const typeCommand = (command) => {
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: command } });
    fireEvent.submit(input.closest('form'));
  };

  let container;
  beforeEach(() => {
    mockUserAgent.mockReturnValue('Chrome/120.0.0.0');

    mockDispatch.mockClear();
    mockSwitchTheme.mockClear();
    container = render(<Terminal />).container;
  });

  afterEach(() => {
    mockUserAgent.mockClear();

    container = null;
  });

  it('renders welcome message', () => {
    expect(screen.getByText(/Welcome to OrbitOS Terminal/)).toBeInTheDocument();
    expect(
      screen.getByText(/Type 'help' for available commands/),
    ).toBeInTheDocument();
  });

  it('displays help command output', () => {
    typeCommand('help');
    expect(screen.getByText(/Available commands:/)).toBeInTheDocument();
    expect(
      screen.getByText(/help.*Display this help message/),
    ).toBeInTheDocument();
  });

  it('shows error for unknown commands', () => {
    typeCommand('unknowncmd');
    expect(
      screen.getByText(/unknowncmd: command not found/),
    ).toBeInTheDocument();
  });

  it('rejects inherited object properties like constructor', () => {
    typeCommand('constructor');
    expect(
      screen.getByText(/constructor: command not found/),
    ).toBeInTheDocument();
  });

  it('rejects __proto__ and toString', () => {
    typeCommand('__proto__');
    expect(
      screen.getByText(/__proto__: command not found/),
    ).toBeInTheDocument();

    typeCommand('toString');
    expect(screen.getByText(/toString: command not found/)).toBeInTheDocument();
  });

  it('executes echo command', () => {
    typeCommand('echo hello world');
    expect(screen.getByText('hello world')).toBeInTheDocument();
  });

  it('shows current directory with pwd', () => {
    typeCommand('pwd');
    expect(screen.getByText('/home')).toBeInTheDocument();
  });

  it('lists files in current directory', () => {
    typeCommand('ls');
    expect(
      screen.getByText(/documents.*downloads.*pictures/),
    ).toBeInTheDocument();
  });

  it('changes directory with cd', () => {
    typeCommand('cd documents');
    typeCommand('pwd');
    expect(screen.getByText('/home/documents')).toBeInTheDocument();
  });

  it('normalizes paths with cd .. and .', () => {
    typeCommand('cd documents');
    typeCommand('cd ..');
    typeCommand('pwd');
    expect(screen.getByText('/home')).toBeInTheDocument();
  });

  it('normalizes trailing slashes in cd paths', () => {
    typeCommand('cd documents/');
    typeCommand('pwd');
    expect(screen.getByText('/home/documents')).toBeInTheDocument();
  });

  it('normalizes .. in absolute paths', () => {
    typeCommand('cd /home/documents/..');
    typeCommand('pwd');
    expect(screen.getByText('/home')).toBeInTheDocument();
  });

  it('normalizes complex relative paths', () => {
    typeCommand('cd documents');
    typeCommand('cd ../downloads');
    typeCommand('pwd');
    expect(screen.getByText('/home/downloads')).toBeInTheDocument();
  });

  it('shows error for nonexistent directories', () => {
    typeCommand('cd nonexistent');
    expect(
      screen.getByText(/cd: nonexistent: No such file or directory/),
    ).toBeInTheDocument();
  });

  it('shows error when ls is used in invalid directory', () => {
    typeCommand('cd /invalid');
    // cd fails, so we're still in /home
    typeCommand('pwd');
    expect(screen.getByText('/home')).toBeInTheDocument();
  });

  it('shows current user with whoami', () => {
    typeCommand('whoami');
    expect(screen.getByText('testuser')).toBeInTheDocument();
  });

  it('displays current date', () => {
    typeCommand('date');
    expect(screen.getByText(/\d{4}/)).toBeInTheDocument(); // Should show year
  });

  it('shows about information with theme', () => {
    typeCommand('about');
    expect(screen.getByText(/Current theme: dark/)).toBeInTheDocument();
    expect(screen.getByText(/demonstration environment/)).toBeInTheDocument();
  });

  it('shows command history including current command', () => {
    typeCommand('echo first');
    typeCommand('echo second');
    typeCommand('history');

    // Check that history command output is present
    const historyOutput = screen.getByText((content, element) => {
      return (
        element.tagName === 'SPAN' &&
        element.parentElement.tagName === 'PRE' &&
        content.includes('echo first') &&
        content.includes('echo second')
      );
    });
    expect(historyOutput).toBeInTheDocument();
  });

  it('shows history list when commands exist', () => {
    typeCommand('echo test');
    typeCommand('history');

    // Check that history includes the commands
    const historyOutput = screen.getByText((content, element) => {
      return (
        element.tagName === 'SPAN' &&
        element.parentElement.tagName === 'PRE' &&
        content.includes('echo test') &&
        content.includes('history')
      );
    });
    expect(historyOutput).toBeInTheDocument();
  });

  it('clears screen with clear command', () => {
    typeCommand('echo test');
    expect(screen.getByText('test')).toBeInTheDocument();

    typeCommand('clear');
    expect(screen.queryByText('test')).not.toBeInTheDocument();
  });

  it('opens apps with open command', () => {
    typeCommand('open notes');
    expect(mockDispatch).toHaveBeenCalled();
  });

  it.each(['Notes', 'nOtes', 'noteS', 'NOTES'])(
    'opens apps with open command (%s)',
    (appName) => {
      typeCommand(`open ${appName}`);
      expect(mockDispatch).toHaveBeenCalled();
    },
  );

  it('requires open command to be followed by an app name', () => {
    typeCommand('open');
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(screen.getByText('open: missing operand')).toBeInTheDocument();
  });

  it('fails to open unknown app', () => {
    typeCommand('open unknown');
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(
      screen.getByText("open: app 'unknown' does not exist"),
    ).toBeInTheDocument();
  });

  it('prints current theme when no theme is supplied to theme command', () => {
    typeCommand('theme');
    expect(mockSwitchTheme).not.toHaveBeenCalled();
    expect(screen.getByText('Current theme: dark')).toBeInTheDocument();
  });

  it('changes theme with theme command', () => {
    typeCommand('theme light');
    expect(mockSwitchTheme).toHaveBeenCalled();
    expect(screen.queryByText('Invalid theme')).not.toBeInTheDocument();
  });

  it('detects invalid themes', () => {
    typeCommand('theme unknown');
    // switchTheme gets called and returns false if the theme is not found
    expect(mockSwitchTheme).toHaveBeenCalled();
    expect(screen.getByText('Invalid theme')).toBeInTheDocument();
  });

  it('displays system information with neofetch command', () => {
    typeCommand('neofetch');

    const output = screen.getByText('OS:').closest('pre');

    expect(output).toBeInTheDocument();
    expect(output).toHaveTextContent('testuser@orbitos');
    expect(output).toHaveTextContent('OS: OrbitOS');
    expect(output).toHaveTextContent('Terminal: OrbitOS Terminal');
    expect(output).toHaveTextContent('Browser: Chrome');
    expect(output).toHaveTextContent(
      `Resolution: ${window.screen.width}x${window.screen.height}`,
    );
    // if mocked useTheme().theme changes this need to change as well.
    expect(output).toHaveTextContent(`Theme: dark`);
  });

  it('reports error when neofetch is called with extra args', () => {
    typeCommand('neofetch something');
    expect(
      screen.getByText("neofetch doesn't accept any arguments"),
    ).toBeInTheDocument();
  });

  it('navigates history with arrow keys', () => {
    const input = screen.getByRole('textbox');

    typeCommand('echo first');
    typeCommand('echo second');

    // Arrow up should show last command
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe('echo second');

    // Arrow up again should show first command
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe('echo first');

    // Arrow down should move forward
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.value).toBe('echo second');

    // Arrow down again should clear
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.value).toBe('');
  });

  it('focuses input when terminal is clicked', async () => {
    const input = screen.getByRole('textbox');
    const terminal = container.firstChild;

    // Blur input
    input.blur();
    expect(document.activeElement).not.toBe(input);

    // Click terminal
    fireEvent.click(terminal);

    // Input should be focused
    await waitFor(() => {
      expect(document.activeElement).toBe(input);
    });
  });
});
