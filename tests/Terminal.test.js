import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import Terminal, {
  getTabCompletion,
  normalizeVirtualPath,
  tokenizeCommand,
} from '@/pages/apps/terminal';

let mockLocale = 'en';
let mockUser = { username: 'testuser' };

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
    user: mockUser,
  }),
}));

const originalFetch = global.fetch;
const originalOnLine = Object.getOwnPropertyDescriptor(
  window.navigator,
  'onLine',
);

const WORKSPACE_FILES = [
  {
    _id: 'file-1',
    name: 'notes.txt',
    mimeType: 'text/plain',
    size: 24,
  },
  {
    _id: 'file-2',
    name: 'my report.md',
    mimeType: 'text/markdown',
    size: 1536,
  },
  {
    _id: 'file-3',
    name: 'cover.png',
    mimeType: 'image/png',
    size: 4096,
  },
];

function setOnLine(value) {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value,
  });
}

describe('Terminal helpers', () => {
  it('tokenizes quoted and unquoted arguments', () => {
    expect(tokenizeCommand('cat "my report.md"')).toEqual([
      'cat',
      'my report.md',
    ]);
    expect(tokenizeCommand("grep 'hello world' notes.txt")).toEqual([
      'grep',
      'hello world',
      'notes.txt',
    ]);
  });

  it('normalizes virtual paths cleanly', () => {
    expect(normalizeVirtualPath('/home', '~')).toBe('/home');
    expect(normalizeVirtualPath('/home', '..')).toBe('/');
    expect(normalizeVirtualPath('/', 'home/')).toBe('/home');
    expect(normalizeVirtualPath('/home', '/home/..')).toBe('/');
  });

  it('completes commands and filenames with Tab', () => {
    const cmds = ['help', 'clear', 'cat', 'cd', 'touch', 'rm', 'search'];
    expect(getTabCompletion('to', '/home', cmds, [])).toEqual({
      nextInput: 'touch ',
      candidates: [],
    });
    expect(getTabCompletion('c', '/home', cmds, [])).toEqual({
      nextInput: 'c',
      candidates: ['clear', 'cat', 'cd'],
    });
    expect(
      getTabCompletion('cat no', '/home', cmds, ['notes.txt', 'my report.md']),
    ).toEqual({
      nextInput: 'cat notes.txt',
      candidates: [],
    });
    expect(
      getTabCompletion('cat my', '/home', cmds, ['notes.txt', 'my report.md']),
    ).toEqual({
      nextInput: 'cat "my report.md"',
      candidates: [],
    });
  });
});

describe('Terminal', () => {
  beforeEach(() => {
    mockLocale = 'en';
    mockUser = { username: 'testuser' };
    setOnLine(true);
    global.fetch = jest.fn(async (url, options = {}) => {
      if (url === '/api/files?meta=1') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ files: WORKSPACE_FILES }),
        };
      }
      if (
        url === '/api/files/file-1' &&
        (!options.method || options.method === 'GET')
      ) {
        return {
          ok: true,
          status: 200,
          text: async () => 'First line\nSecond target line\nThird line',
        };
      }
      if (
        url === '/api/files/file-2' &&
        (!options.method || options.method === 'GET')
      ) {
        return {
          ok: true,
          status: 200,
          text: async () => '# Report\nNo match here',
        };
      }
      if (url === '/api/files' && options.method === 'POST') {
        const body = JSON.parse(options.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({
            file: {
              _id: 'file-new',
              name: body.name,
              mimeType: body.mimeType,
              size: 0,
            },
          }),
        };
      }
      if (url === '/api/files/file-1' && options.method === 'DELETE') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ message: 'File deleted successfully' }),
        };
      }
      if (url.startsWith('/api/files?search=')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            files: [WORKSPACE_FILES[0]],
          }),
        };
      }
      return {
        ok: false,
        status: 404,
        json: async () => ({ error: 'Not found' }),
      };
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalOnLine) {
      Object.defineProperty(window.navigator, 'onLine', originalOnLine);
    }
  });

  const typeCommand = (command) => {
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: command } });
    fireEvent.submit(input.closest('form'));
  };

  it('renders welcome message', async () => {
    render(<Terminal />);
    expect(screen.getByText(/Welcome to OrbitOS Terminal/)).toBeInTheDocument();
    expect(
      screen.getByText(/Type 'help' for available commands/),
    ).toBeInTheDocument();
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  });

  it('displays help command output including new file commands and shortcuts', () => {
    render(<Terminal />);
    typeCommand('help');
    expect(screen.getByText(/Available commands:/)).toBeInTheDocument();
    expect(
      screen.getByText(/cat\s+- Display file contents/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Ctrl\+L/)).toBeInTheDocument();
  });

  it('shows error for unknown commands and rejects prototype properties', () => {
    render(<Terminal />);
    typeCommand('unknowncmd');
    expect(
      screen.getByText(/unknowncmd: command not found/),
    ).toBeInTheDocument();

    typeCommand('constructor');
    expect(
      screen.getByText(/constructor: command not found/),
    ).toBeInTheDocument();

    typeCommand('__proto__');
    expect(
      screen.getByText(/__proto__: command not found/),
    ).toBeInTheDocument();
  });

  it('preserves utility commands (echo, pwd, cd, whoami, date, about, history, clear)', () => {
    render(<Terminal />);
    typeCommand('echo hello world');
    expect(screen.getByText('hello world')).toBeInTheDocument();

    typeCommand('pwd');
    expect(screen.getByText('/home')).toBeInTheDocument();

    typeCommand('cd ..');
    typeCommand('pwd');
    expect(screen.getByText('/')).toBeInTheDocument();

    typeCommand('cd ~');
    typeCommand('pwd');
    expect(screen.getAllByText('/home')).toHaveLength(2);

    typeCommand('cd nonexistent');
    expect(
      screen.getByText(/cd: nonexistent: No such file or directory/),
    ).toBeInTheDocument();

    typeCommand('whoami');
    expect(screen.getByText('testuser')).toBeInTheDocument();

    typeCommand('date');
    expect(screen.getByText(/\d{4}/)).toBeInTheDocument();

    typeCommand('about');
    expect(screen.getByText(/Current theme: dark/)).toBeInTheDocument();

    typeCommand('history');
    expect(
      screen.getByText((content, element) => {
        return (
          element.tagName === 'PRE' &&
          content.includes('echo hello world') &&
          content.includes('history')
        );
      }),
    ).toBeInTheDocument();

    typeCommand('clear');
    expect(screen.queryByText('hello world')).not.toBeInTheDocument();
  });

  it('lists real workspace files with ls and ls -l', async () => {
    render(<Terminal />);
    typeCommand('ls');
    await waitFor(() => {
      expect(
        screen.getByText(/notes\.txt\s+my report\.md\s+cover\.png/),
      ).toBeInTheDocument();
    });

    typeCommand('ls -l');
    await waitFor(() => {
      expect(screen.getByText(/24 B\s+notes\.txt/)).toBeInTheDocument();
      expect(screen.getByText(/1\.5 KB\s+my report\.md/)).toBeInTheDocument();
    });
  });

  it('reads file contents with cat and guards binary files', async () => {
    render(<Terminal />);
    typeCommand('cat notes.txt');
    await waitFor(() => {
      expect(screen.getByText(/Second target line/)).toBeInTheDocument();
    });

    typeCommand('cat cover.png');
    await waitFor(() => {
      expect(
        screen.getByText(/cat: cover\.png: binary file \(image\/png\)/),
      ).toBeInTheDocument();
    });

    typeCommand('cat missing.txt');
    await waitFor(() => {
      expect(
        screen.getByText(/cat: missing\.txt: No such file or directory/),
      ).toBeInTheDocument();
    });
  });

  it('creates new files with touch and avoids clobbering existing files', async () => {
    render(<Terminal />);
    typeCommand('touch todo.txt');
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/files',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            name: 'todo.txt',
            content: '',
            mimeType: 'text/plain',
          }),
        }),
      );
      expect(screen.getByText("Created 'todo.txt'.")).toBeInTheDocument();
    });

    typeCommand('touch notes.txt');
    await waitFor(() => {
      expect(
        screen.getByText("'notes.txt' already exists."),
      ).toBeInTheDocument();
    });
  });

  it('deletes workspace files with rm', async () => {
    render(<Terminal />);
    typeCommand('rm notes.txt');
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/files/file-1', {
        method: 'DELETE',
      });
      expect(screen.getByText("Removed 'notes.txt'.")).toBeInTheDocument();
    });

    typeCommand('rm missing.txt');
    await waitFor(() => {
      expect(
        screen.getByText(
          /rm: cannot remove 'missing\.txt': No such file or directory/,
        ),
      ).toBeInTheDocument();
    });
  });

  it('searches by filename with search and inside text files with grep', async () => {
    render(<Terminal />);
    typeCommand('search notes');
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/files?search=notes',
        undefined,
      );
      expect(screen.getByText('notes.txt')).toBeInTheDocument();
    });

    typeCommand('grep target');
    await waitFor(() => {
      expect(
        screen.getByText('notes.txt:2: Second target line'),
      ).toBeInTheDocument();
    });
  });

  it('reports clear messages when offline, unauthenticated, or on 401/503', async () => {
    render(<Terminal />);

    setOnLine(false);
    typeCommand('ls');
    await waitFor(() => {
      expect(
        screen.getByText(
          /You are offline\. Reconnect to access OrbitOS files\./,
        ),
      ).toBeInTheDocument();
    });

    setOnLine(true);
    global.fetch.mockResolvedValueOnce({ ok: false, status: 503 });
    typeCommand('ls');
    await waitFor(() => {
      expect(
        screen.getByText(/File storage is unavailable right now\./),
      ).toBeInTheDocument();
    });

    mockUser = null;
    typeCommand('cat notes.txt');
    await waitFor(() => {
      expect(
        screen.getByText(/Sign in to access OrbitOS files\./),
      ).toBeInTheDocument();
    });
  });

  it('supports Ctrl+L to clear output and Tab to autocomplete commands and filenames', async () => {
    render(<Terminal />);
    const input = screen.getByRole('textbox');

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith('/api/files?meta=1'),
    );

    fireEvent.change(input, { target: { value: 'to' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(input.value).toBe('touch ');

    fireEvent.change(input, { target: { value: 'cat no' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(input.value).toBe('cat notes.txt');

    typeCommand('echo before clear');
    expect(screen.getByText('before clear')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'l', ctrlKey: true });
    expect(screen.queryByText('before clear')).not.toBeInTheDocument();
  });

  it('navigates history with arrow keys and focuses on click', async () => {
    const { container } = render(<Terminal />);
    const input = screen.getByRole('textbox');

    typeCommand('echo first');
    typeCommand('echo second');

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe('echo second');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input.value).toBe('echo first');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.value).toBe('echo second');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.value).toBe('');

    input.blur();
    fireEvent.click(container.firstChild);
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
