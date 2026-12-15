// #176: File Manager uploads through POST /api/files and downloads through
// GET /api/files/[id] so binary content is not corrupted by a JSON round trip.
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import FileManagerApp, { readFileAsDataUrl } from '@/pages/apps/filemanager';
import { ContextMenuProvider } from '@/context/ContextMenuContext';

const mockConnectToDrive = jest.fn();
const mockSyncFiles = jest.fn();
const mockOpenCodeFile = jest.fn();

jest.mock('@/components/code-editor/CodeEditorProvider', () => ({
  useOpenCodeFile: () => mockOpenCodeFile,
}));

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
  const t = (key) =>
    key.split('.').reduce((node, part) => node?.[part], messages) ?? key;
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
      if (url === '/api/files') return listFilesResponse();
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

  it('downloads a file from GET /api/files/[id] as a blob', async () => {
    const blob = new Blob(['binary'], { type: 'audio/mpeg' });
    const fetchMock = jest.fn((url) => {
      if (url === '/api/files') return listFilesResponse();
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

test.each(['button', 'menuitem'])(
  'passes a local text file to Code Editor from the %s',
  async (role) => {
    global.fetch = jest.fn(listFilesResponse);
    await renderLocalFiles();

    if (role === 'menuitem') {
      fireEvent.contextMenu(screen.getByText('notes.txt'));
    }
    fireEvent.click(screen.getByRole(role, { name: 'Open in Code Editor' }));
    expect(mockOpenCodeFile).toHaveBeenCalledWith(LOCAL_FILE);
  },
);

describe('File Manager context menu (#94)', () => {
  it('offers the Photos action for an image with the default text MIME type', async () => {
    const photo = {
      ...LOCAL_FILE,
      _id: 'b'.repeat(24),
      name: 'orbit.png',
      mimeType: 'text/plain',
    };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ files: [LOCAL_FILE, photo] }),
    });
    await renderLocalFiles();

    const imageName = screen.getByText('orbit.png', { exact: true });
    const row = within(imageName.closest('li'));
    expect(row.getByRole('button', { name: 'Open orbit.png' })).toBeVisible();
    expect(
      row.queryByRole('button', { name: 'Open in Code Editor' }),
    ).not.toBeInTheDocument();

    fireEvent.contextMenu(imageName);
    const menu = within(screen.getByRole('menu', { name: 'orbit.png' }));
    expect(
      menu.getByRole('menuitem', { name: 'Open', exact: true }),
    ).toBeVisible();
    expect(
      menu.queryByRole('menuitem', { name: 'Open in Code Editor' }),
    ).not.toBeInTheDocument();
  });

  it('offers the row actions on right-click and runs them', async () => {
    const blob = new Blob(['binary']);
    const fetchMock = jest.fn((url) => {
      if (url === '/api/files') return listFilesResponse();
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
    ).toEqual(['Open in Code Editor', 'Download', 'Share', 'Delete']);

    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Download' }));
    });

    expect(fetchMock).toHaveBeenCalledWith(`/api/files/${FILE_ID}`);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('shows a disabled "No actions" item for folders', async () => {
    global.fetch = jest.fn((url) =>
      url === '/api/files'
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
