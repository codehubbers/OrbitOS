import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Terminal from '@/pages/apps/terminal';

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

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      app: {
        bg: 'bg-black',
        text: 'text-white',
        text_subtle: 'text-gray-400',
      },
    },
  }),
}));

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { username: 'testuser' },
  }),
}));

describe('Terminal', () => {
  beforeEach(() => {
    mockLocale = 'en';
  });

  const typeCommand = (command) => {
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: command } });
    fireEvent.submit(input.closest('form'));
  };

  it('renders welcome message', () => {
    render(<Terminal />);
    expect(screen.getByText(/Welcome to OrbitOS Terminal/)).toBeInTheDocument();
    expect(
      screen.getByText(/Type 'help' for available commands/),
    ).toBeInTheDocument();
  });

  it('displays help command output', () => {
    render(<Terminal />);
    typeCommand('help');
    expect(screen.getByText(/Available commands:/)).toBeInTheDocument();
    expect(
      screen.getByText(/help.*Display this help message/),
    ).toBeInTheDocument();
  });

  it('shows error for unknown commands', () => {
    render(<Terminal />);
    typeCommand('unknowncmd');
    expect(
      screen.getByText(/unknowncmd: command not found/),
    ).toBeInTheDocument();
  });

  it('rejects inherited object properties like constructor', () => {
    render(<Terminal />);
    typeCommand('constructor');
    expect(
      screen.getByText(/constructor: command not found/),
    ).toBeInTheDocument();
  });

  it('rejects __proto__ and toString', () => {
    render(<Terminal />);
    typeCommand('__proto__');
    expect(
      screen.getByText(/__proto__: command not found/),
    ).toBeInTheDocument();

    typeCommand('toString');
    expect(screen.getByText(/toString: command not found/)).toBeInTheDocument();
  });

  it('executes echo command', () => {
    render(<Terminal />);
    typeCommand('echo hello world');
    expect(screen.getByText('hello world')).toBeInTheDocument();
  });

  it('shows current directory with pwd', () => {
    render(<Terminal />);
    typeCommand('pwd');
    expect(screen.getByText('/home')).toBeInTheDocument();
  });

  it('lists files in current directory', () => {
    render(<Terminal />);
    typeCommand('ls');
    expect(
      screen.getByText(/documents.*downloads.*pictures/),
    ).toBeInTheDocument();
  });

  it('changes directory with cd', () => {
    render(<Terminal />);
    typeCommand('cd documents');
    typeCommand('pwd');
    expect(screen.getByText('/home/documents')).toBeInTheDocument();
  });

  it('normalizes paths with cd .. and .', () => {
    render(<Terminal />);
    typeCommand('cd documents');
    typeCommand('cd ..');
    typeCommand('pwd');
    expect(screen.getByText('/home')).toBeInTheDocument();
  });

  it('normalizes trailing slashes in cd paths', () => {
    render(<Terminal />);
    typeCommand('cd documents/');
    typeCommand('pwd');
    expect(screen.getByText('/home/documents')).toBeInTheDocument();
  });

  it('normalizes .. in absolute paths', () => {
    render(<Terminal />);
    typeCommand('cd /home/documents/..');
    typeCommand('pwd');
    expect(screen.getByText('/home')).toBeInTheDocument();
  });

  it('normalizes complex relative paths', () => {
    render(<Terminal />);
    typeCommand('cd documents');
    typeCommand('cd ../downloads');
    typeCommand('pwd');
    expect(screen.getByText('/home/downloads')).toBeInTheDocument();
  });

  it('shows error for nonexistent directories', () => {
    render(<Terminal />);
    typeCommand('cd nonexistent');
    expect(
      screen.getByText(/cd: nonexistent: No such file or directory/),
    ).toBeInTheDocument();
  });

  it('shows error when ls is used in invalid directory', () => {
    render(<Terminal />);
    typeCommand('cd /invalid');
    // cd fails, so we're still in /home
    typeCommand('pwd');
    expect(screen.getByText('/home')).toBeInTheDocument();
  });

  it('shows current user with whoami', () => {
    render(<Terminal />);
    typeCommand('whoami');
    expect(screen.getByText('testuser')).toBeInTheDocument();
  });

  it('displays current date', () => {
    render(<Terminal />);
    typeCommand('date');
    expect(screen.getByText(/\d{4}/)).toBeInTheDocument(); // Should show year
  });

  it('shows about information with theme', () => {
    render(<Terminal />);
    typeCommand('about');
    expect(screen.getByText(/Current theme: dark/)).toBeInTheDocument();
    expect(screen.getByText(/demonstration environment/)).toBeInTheDocument();
  });

  it('shows command history including current command', () => {
    render(<Terminal />);
    typeCommand('echo first');
    typeCommand('echo second');
    typeCommand('history');

    // Check that history command output is present
    const historyOutput = screen.getByText((content, element) => {
      return (
        element.tagName === 'PRE' &&
        content.includes('echo first') &&
        content.includes('echo second')
      );
    });
    expect(historyOutput).toBeInTheDocument();
  });

  it('shows history list when commands exist', () => {
    render(<Terminal />);
    typeCommand('echo test');
    typeCommand('history');

    // Check that history includes the commands
    const historyOutput = screen.getByText((content, element) => {
      return (
        element.tagName === 'PRE' &&
        content.includes('echo test') &&
        content.includes('history')
      );
    });
    expect(historyOutput).toBeInTheDocument();
  });

  it('clears screen with clear command', () => {
    render(<Terminal />);
    typeCommand('echo test');
    expect(screen.getByText('test')).toBeInTheDocument();

    typeCommand('clear');
    expect(screen.queryByText('test')).not.toBeInTheDocument();
  });

  it('navigates history with arrow keys', () => {
    render(<Terminal />);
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
    const { container } = render(<Terminal />);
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

  it('renders localized welcome, help, and error output in another locale', () => {
    mockLocale = 'de';
    render(<Terminal />);

    expect(
      screen.getByText(/Willkommen bei OrbitOS Terminal/),
    ).toBeInTheDocument();
    typeCommand('help');
    expect(screen.getByText(/Verfügbare Befehle:/)).toBeInTheDocument();

    typeCommand('unknowncmd');
    expect(
      screen.getByText(/unknowncmd: Befehl nicht gefunden/),
    ).toBeInTheDocument();
  });
});
