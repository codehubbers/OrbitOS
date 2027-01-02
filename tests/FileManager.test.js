// #176: File Manager uploads through POST /api/files and downloads through
// GET /api/files/[id] so binary content is not corrupted by a JSON round trip.
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import FileManagerApp, { readFileAsDataUrl } from '@/pages/apps/filemanager';
import { ContextMenuProvider } from '@/context/ContextMenuContext';

const mockConnectToDrive = jest.fn();
const mockSyncFiles = jest.fn();

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: {
        bg: 'bg',
        text: 'text',
        button: 'button',
        button_subtle_hover: 'hover',
        table: 'table',
        dropdown_bg: '',
        dropdown_item_hover: '',
      },
    },
  }),
}));

jest.mock('@/context/I18nContext', () => {
  const messages = jest.requireActual('@/locales/en.json');
  const t = (key, vars) => {
    const value =
      key.split('.').reduce((node, part) => node?.[part], messages) ?? key;
    if (!vars || typeof value !== 'string') return value;
    return value.replace(
      /\{\{(\w+)\}\}/g,
      (match, name) => vars[name] ?? match,
    );
  };
  return { useI18n: () => ({ t }) };
});

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));

const mockDispatch = jest.fn();
jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ state: { openApps: [] }, dispatch: mockDispatch }),
}));

jest.mock('@/context/DriveContext', () => ({
  useDrive: () => ({
    isConnected: false,
    files: [],
    isLoading: false,
    syncFiles: mockSyncFiles,
    connectToDrive: mockConnectToDrive,
  }),
}));

const FILE_ID = 'a'.repeat(24);
const LOCAL_FILE = {
  _id: FILE_ID,
  name: 'notes.txt',
  owner: { _id: 'u1' },
};

let anchorClick;

beforeEach(() => {
  jest.clearAllMocks();
  URL.createObjectURL = jest.fn(() => 'blob:mock');
  URL.revokeObjectURL = jest.fn();
  anchorClick = jest
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {});
});

afterEach(() => {
  anchorClick.mockRestore();
});

const listFilesResponse = () =>
  Promise.resolve({
    ok: true,
    json: async () => ({ files: [LOCAL_FILE] }),
  });

const renderLocalFiles = async () => {
  render(
    <ContextMenuProvider>
      <FileManagerApp />
    </ContextMenuProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Local Files' }));
  await screen.findByText('notes.txt');
};

describe('readFileAsDataUrl', () => {
  it('reads a file into a base64 data URL', async () => {
    const file = new File(['abc'], 'a.txt', { type: 'text/plain' });
    await expect(readFileAsDataUrl(file)).resolves.toMatch(
      /^data:text\/plain;base64,/,
    );
  });
});

describe('File Manager upload and download (#176)', () => {
  it('uploads a picked file to POST /api/files as a data URL', async () => {
    const fetchMock = jest.fn((url, options = {}) => {
      if (url === '/api/files' && options.method === 'POST') {
        return Promise.resolve({ ok: true, json: async () => ({}) });
      }
      if (url === '/api/files?meta=1') return listFilesResponse();
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
    global.fetch = fetchMock;

    await renderLocalFiles();

    const input = document.getElementById('fileUpload');
    const file = new File(['hello world'], 'hello.txt', {
      type: 'text/plain',
    });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, options]) =>
            url === '/api/files' && options?.method === 'POST',
        ),
      ).toBe(true);
    });

    const [, options] = fetchMock.mock.calls.find(
      ([url, o]) => url === '/api/files' && o?.method === 'POST',
    );
    const body = JSON.parse(options.body);
    expect(body.name).toBe('hello.txt');
    expect(body.mimeType).toBe('text/plain');
    expect(body.content).toMatch(/^data:text\/plain;base64,/);
  });

  it('streams audio and images to POST /api/files/upload as multipart (#128)', async () => {
    const fetchMock = jest.fn((url, options = {}) => {
      if (url === '/api/files/upload') {
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({}),
        });
      }
      if (url === '/api/files?meta=1') return listFilesResponse();
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
    global.fetch = fetchMock;

    await renderLocalFiles();

    const input = document.getElementById('fileUpload');
    const song = new File(['ID3'], 'song.mp3', { type: 'audio/mpeg' });
    await act(async () => {
      fireEvent.change(input, { target: { files: [song] } });
    });

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) => url === '/api/files/upload'),
      ).toBe(true);
    });
    const [, options] = fetchMock.mock.calls.find(
      ([url]) => url === '/api/files/upload',
    );
    expect(options.method).toBe('POST');
    expect(options.body).toBeInstanceOf(FormData);
    expect(options.body.get('file').name).toBe('song.mp3');
    expect(
      fetchMock.mock.calls.some(
        ([url, o]) => url === '/api/files' && o?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('refuses a file over the limit without sending it', async () => {
    const fetchMock = jest.fn((url) => {
      if (url === '/api/files?meta=1') return listFilesResponse();
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
    global.fetch = fetchMock;

    await renderLocalFiles();

    const input = document.getElementById('fileUpload');
    const big = new File(['x'], 'big.wav', { type: 'audio/wav' });
    Object.defineProperty(big, 'size', { value: 50 * 1024 * 1024 + 1 });
    await act(async () => {
      fireEvent.change(input, { target: { files: [big] } });
    });

    expect(fetchMock.mock.calls.some(([, o]) => o?.method === 'POST')).toBe(
      false,
    );
  });

  it('downloads a file from GET /api/files/[id] as a blob', async () => {
    const blob = new Blob(['binary'], { type: 'audio/mpeg' });
    const fetchMock = jest.fn((url) => {
      if (url === '/api/files?meta=1') return listFilesResponse();
      if (url === `/api/files/${FILE_ID}`) {
        return Promise.resolve({ ok: true, blob: async () => blob });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
    global.fetch = fetchMock;

    await renderLocalFiles();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Download' }));
    });

    expect(fetchMock).toHaveBeenCalledWith(`/api/files/${FILE_ID}`);
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(anchorClick).toHaveBeenCalled();
  });
});

describe('File Manager context menu (#94)', () => {
  it('offers the row actions on right-click and runs them', async () => {
    const blob = new Blob(['binary']);
    const fetchMock = jest.fn((url) => {
      if (url === '/api/files?meta=1') return listFilesResponse();
      if (url === `/api/files/${FILE_ID}`) {
        return Promise.resolve({ ok: true, blob: async () => blob });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });
    global.fetch = fetchMock;

    await renderLocalFiles();

    const opened = fireEvent.contextMenu(screen.getByText('notes.txt'), {
      clientX: 10,
      clientY: 10,
    });
    expect(opened).toBe(false);
    const menu = screen.getByRole('menu', { name: 'notes.txt' });
    expect(
      [...menu.querySelectorAll('[role="menuitem"]')].map((i) => i.textContent),
    ).toEqual(['Download', 'Share', 'Delete']);

    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Download' }));
    });

    expect(fetchMock).toHaveBeenCalledWith(`/api/files/${FILE_ID}`);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('shows a disabled "No actions" item for folders', async () => {
    global.fetch = jest.fn((url) =>
      url === '/api/files?meta=1'
        ? Promise.resolve({
            ok: true,
            json: async () => ({
              files: [{ ...LOCAL_FILE, name: 'docs', isDirectory: true }],
            }),
          })
        : Promise.resolve({ ok: true, json: async () => ({}) }),
    );

    render(
      <ContextMenuProvider>
        <FileManagerApp />
      </ContextMenuProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Local Files' }));
    fireEvent.contextMenu(await screen.findByText('docs/'), {
      clientX: 10,
      clientY: 10,
    });

    const menu = screen.getByRole('menu', { name: 'docs' });
    const items = menu.querySelectorAll('[role="menuitem"]');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('No actions');
    expect(items[0]).toBeDisabled();
  });
});

describe('File Manager storage quota (#316)', () => {
  it('shows used space and quota from GET /api/files?meta=1 with accessible metadata', async () => {
    global.fetch = jest.fn((url) =>
      url === '/api/files?meta=1'
        ? Promise.resolve({
            ok: true,
            json: async () => ({
              files: [LOCAL_FILE],
              storage: {
                usedBytes: 9995,
                quotaBytes: 10000,
                remainingBytes: 5,
              },
            }),
          })
        : Promise.resolve({ ok: true, json: async () => ({}) }),
    );

    await renderLocalFiles();

    expect(screen.getByText('9.7 KB / 9.7 KB')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Storage' });
    expect(bar).toHaveAttribute('aria-valuenow', '9995');
    expect(bar).toHaveAttribute('aria-valuemax', '10000');
    expect(bar).toHaveAttribute('aria-valuetext', '9.7 KB / 9.7 KB');
    // Floored so 99.95% never renders as a 100%-wide warning bar.
    expect(bar.firstChild).toHaveStyle({ width: '99%' });
  });

  it('shows a disabled message when quotaBytes is 0', async () => {
    global.fetch = jest.fn((url) =>
      url === '/api/files?meta=1'
        ? Promise.resolve({
            ok: true,
            json: async () => ({
              files: [LOCAL_FILE],
              storage: { usedBytes: 2048, quotaBytes: 0, remainingBytes: 0 },
            }),
          })
        : Promise.resolve({ ok: true, json: async () => ({}) }),
    );

    await renderLocalFiles();

    expect(
      screen.getByText('Storage disabled (2 KB used)'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows an alert on 413 and updates the storage bar from the server response', async () => {
    global.fetch = jest.fn((url, options = {}) => {
      if (url === '/api/files' && options.method === 'POST') {
        return Promise.resolve({
          ok: false,
          status: 413,
          json: async () => ({
            error: 'Storage quota exceeded: 5 KB remaining of 1 MB',
            usedBytes: 1024 * 1024 - 5120,
            quotaBytes: 1024 * 1024,
            remainingBytes: 5120,
          }),
        });
      }
      if (url === '/api/files?meta=1') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            files: [LOCAL_FILE],
            storage: {
              usedBytes: 0,
              quotaBytes: 1024 * 1024,
              remainingBytes: 1024 * 1024,
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    await renderLocalFiles();
    expect(screen.getByText('0 B / 1 MB')).toBeInTheDocument();

    const input = document.getElementById('fileUpload');
    const file = new File(['hello world'], 'hello.txt', {
      type: 'text/plain',
    });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Storage quota exceeded: 5 KB remaining of 1 MB',
    );
    expect(screen.getByText('1019 KB / 1 MB')).toBeInTheDocument();
  });

  it('shows disabled state and server message on 403', async () => {
    global.fetch = jest.fn((url, options = {}) => {
      if (url === '/api/files' && options.method === 'POST') {
        return Promise.resolve({
          ok: false,
          status: 403,
          json: async () => ({
            error: 'Storing files is turned off for this account',
            quotaBytes: 0,
          }),
        });
      }
      if (url === '/api/files?meta=1') {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            files: [LOCAL_FILE],
            storage: {
              usedBytes: 2048,
              quotaBytes: 1024 * 1024,
              remainingBytes: 1024 * 1024 - 2048,
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    await renderLocalFiles();

    const input = document.getElementById('fileUpload');
    const file = new File(['hello world'], 'hello.txt', {
      type: 'text/plain',
    });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Storing files is turned off for this account',
    );
    expect(
      screen.getByText('Storage disabled (2 KB used)'),
    ).toBeInTheDocument();
  });
});
