import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import Monitor, { formatBytes, formatDuration } from '@/pages/apps/monitor';

let mockLocale = 'en';
let mockOpenApps = [];
let mockWindowGroups = [];
let mockSocket = null;
const mockDispatch = jest.fn();

jest.mock('@/context/I18nContext', () => ({
  useI18n: () => {
    const { messagesFor, translate } = jest.requireActual('@/lib/i18n');
    const messages =
      mockLocale === 'ar'
        ? require('./fixtures/ar-monitor.json')
        : messagesFor(mockLocale);
    return {
      locale: mockLocale,
      t: (key, vars) => translate(messages, messagesFor('en'), key, vars),
    };
  },
}));

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'light',
      app: {
        bg: '',
        text: '',
        button: '',
        badge: '',
        table: '',
        tableHeader: '',
        tableCell: '',
      },
    },
  }),
}));

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({
    state: {
      openApps: mockOpenApps,
      windowGroups: mockWindowGroups,
    },
    dispatch: mockDispatch,
  }),
}));

jest.mock('@/context/CollaborationContext', () => ({
  useOptionalCollaboration: () => ({
    socket: mockSocket,
  }),
}));

const originalFetch = global.fetch;
const originalMemory = Object.getOwnPropertyDescriptor(performance, 'memory');

beforeEach(() => {
  mockLocale = 'en';
  mockOpenApps = [];
  mockWindowGroups = [];
  mockSocket = null;
  mockDispatch.mockClear();
  global.fetch = undefined;
  Object.defineProperty(performance, 'memory', {
    configurable: true,
    value: undefined,
  });
});

afterEach(() => {
  jest.useRealTimers();
  global.fetch = originalFetch;
  if (originalMemory) {
    Object.defineProperty(performance, 'memory', originalMemory);
  } else {
    delete performance.memory;
  }
});

describe('Monitor helpers', () => {
  it('formats byte sizes and durations cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
    expect(formatDuration(65)).toBe('00:01:05');
    expect(formatDuration(3661)).toBe('01:01:01');
  });
});

describe('Monitor', () => {
  it('renders real workspace fallback states in English when fetch and memory are unavailable', () => {
    render(<Monitor />);

    expect(screen.getByText('Storage Used')).toBeInTheDocument();
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(screen.getByText('JS Heap Memory')).toBeInTheDocument();
    expect(screen.getAllByText('N/A')).toHaveLength(2);
    expect(
      screen.getAllByText('Browser does not expose JS heap metrics'),
    ).toHaveLength(2);
    expect(screen.getByText('Workspace Activity')).toBeInTheDocument();
    expect(screen.getByText('0 window groups')).toBeInTheDocument();
    expect(screen.getByText('Collaboration')).toBeInTheDocument();
    expect(screen.getByText('Disconnected')).toBeInTheDocument();
    expect(screen.getByText(/Session uptime:/)).toBeInTheDocument();
    expect(screen.getByText('Live History')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Open apps count history' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Running Processes')).toBeInTheDocument();
    expect(screen.getAllByText('0 processes')).toHaveLength(2);
    expect(
      screen.getByText('No apps are currently running.'),
    ).toBeInTheDocument();
  });

  it('computes total storage from /api/files?meta=1 and refreshes on demand', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          files: [
            { _id: '1', name: 'notes.txt', size: 1024 },
            { _id: '2', name: 'song.mp3', size: 2048 },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          files: [{ _id: '1', name: 'notes.txt', size: 512 }],
        }),
      });

    render(<Monitor />);

    await waitFor(() => {
      expect(screen.getByText('3.0 KB')).toBeInTheDocument();
    });
    expect(screen.getByText('2 workspace files')).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/files?meta=1',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Refresh workspace storage' }),
    );

    await waitFor(() => {
      expect(screen.getByText('512 B')).toBeInTheDocument();
    });
    expect(screen.getByText('1 workspace file')).toBeInTheDocument();
  });

  it('totals stored decoded GridFS size and aggregated legacy inline size from /api/files?meta=1', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        files: [
          {
            _id: '1',
            name: 'migrated-track.mp3',
            gridfsId: '6b0682d5ed108c432cf4685d',
            size: 3072,
          },
          { _id: '2', name: 'legacy-note.txt', size: 1024 },
        ],
      }),
    });

    render(<Monitor />);

    await waitFor(() => {
      expect(screen.getByText('4.0 KB')).toBeInTheDocument();
    });
    expect(screen.getByText('2 workspace files')).toBeInTheDocument();
  });

  it('shows sign-in message when /api/files?meta=1 returns 401', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
    });

    render(<Monitor />);

    await waitFor(() => {
      expect(screen.getByText('Sign in to view')).toBeInTheDocument();
    });
  });

  it('reads performance.memory, socket status, and window groups, and samples live history', () => {
    jest.useFakeTimers();
    mockSocket = { connected: true };
    mockWindowGroups = [{ id: 'g1', windows: ['browser', 'notes'] }];
    mockOpenApps = [
      { id: 'browser', name: 'Browser', processId: 101 },
      { id: 'notes', name: 'Notes', processId: 102 },
    ];
    Object.defineProperty(performance, 'memory', {
      configurable: true,
      value: {
        usedJSHeapSize: 50 * 1024 * 1024,
        totalJSHeapSize: 80 * 1024 * 1024,
        jsHeapSizeLimit: 200 * 1024 * 1024,
      },
    });

    render(<Monitor />);

    expect(screen.getByText('50.0 MB')).toBeInTheDocument();
    expect(screen.getByText('Limit 200.0 MB · 25.0%')).toBeInTheDocument();
    expect(screen.getByText('25.0%')).toBeInTheDocument();
    expect(screen.getByText('1 window group')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'JS heap utilization history' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Current JS heap utilization' }),
    ).toHaveAttribute('aria-valuenow', '25');

    Object.defineProperty(performance, 'memory', {
      configurable: true,
      value: {
        usedJSHeapSize: 100 * 1024 * 1024,
        totalJSHeapSize: 120 * 1024 * 1024,
        jsHeapSizeLimit: 200 * 1024 * 1024,
      },
    });

    act(() => {
      jest.advanceTimersByTime(1500);
    });

    expect(screen.getByText('100.0 MB')).toBeInTheDocument();
    expect(screen.getByText('50.0%')).toBeInTheDocument();
  });

  it('uses singular count, translates built-in app names, and closes apps', () => {
    mockOpenApps = [{ id: 'browser', name: 'Browser', processId: 101 }];
    render(<Monitor />);

    expect(screen.getAllByText('1 process')).toHaveLength(2);
    expect(screen.getByText('Browser')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close Browser' }));
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'CLOSE_APP',
      payload: 'browser',
    });
  });

  it('renders Arabic dual, few and zero forms together', async () => {
    mockLocale = 'ar';
    mockWindowGroups = [{}, {}, {}];
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ files: [{ size: 1 }, { size: 2 }] }),
    });

    render(<Monitor />);
    expect(await screen.findByText('ملفان في مساحة العمل')).toBeInTheDocument();
    expect(
      screen.getByText(
        `${new Intl.NumberFormat('ar').format(3)} مجموعات نوافذ`,
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText('لا عمليات')).toHaveLength(2);
  });

  it('renders localized UI, plural counts, and app names in another locale', () => {
    mockLocale = 'de';
    mockOpenApps = [
      { id: 'monitor', name: 'System Monitor', processId: 101 },
      { id: 'custom-widget', name: 'Custom Widget', processId: 102 },
    ];
    render(<Monitor />);

    expect(screen.getByText('Belegter Speicher')).toBeInTheDocument();
    expect(screen.getByText('JS-Heap-Speicher')).toBeInTheDocument();
    expect(screen.getByText('Laufende Prozesse')).toBeInTheDocument();
    expect(screen.getAllByText('2 Prozesse')).toHaveLength(2);
    expect(screen.getByText('Systemmonitor')).toBeInTheDocument();
    expect(screen.getByText('Custom Widget')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Systemmonitor schließen' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Custom Widget schließen' }),
    ).toBeInTheDocument();
  });
});
