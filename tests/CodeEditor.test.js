import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { TextDecoder, TextEncoder } from 'node:util';
import { AppProvider, useApp } from '@/context/AppContext';
import CodeEditor from '@/components/code-editor/CodeEditor';
import {
  CodeEditorProvider,
  useCodeEditor,
} from '@/components/code-editor/CodeEditorProvider';

let mockUser = { id: 'current-user' };

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));
jest.mock('@/context/LockContext', () => ({
  useLock: () => ({ locked: false }),
}));
jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    currentTheme: 'light',
    theme: { app: {}, window: {} },
  }),
}));
jest.mock('@/context/I18nContext', () => {
  const messages = jest.requireActual('@/locales/en.json');
  return {
    useI18n: () => ({
      t: (key, vars = {}) => {
        const value = key
          .split('.')
          .reduce((node, part) => node?.[part], messages);
        return (value ?? key).replace(
          /\{\{(\w+)\}\}/g,
          (_, name) => vars[name],
        );
      },
    }),
  };
});
jest.mock(
  '@/components/code-editor/MonacoEditor',
  () =>
    function ClientEditor({ file, onChange, readOnly }) {
      return (
        file && (
          <textarea
            aria-label="File contents"
            value={file.text}
            readOnly={readOnly}
            onChange={(event) => onChange(event.target.value)}
          />
        )
      );
    },
);

const FIRST_ID = 'a'.repeat(24);
const SECOND_ID = 'b'.repeat(24);
const SHARED_ID = 'c'.repeat(24);

function file(id, name, mimeType = 'application/octet-stream') {
  return {
    _id: id,
    name,
    mimeType,
    owner: { _id: 'current-user' },
    collaborators: [],
  };
}

const mainFile = file(FIRST_ID, 'demo.js');
const secondFile = file(SECOND_ID, 'Other.JSON');
const sharedFile = {
  ...file(SHARED_ID, 'readme.md', 'text/markdown'),
  owner: { _id: 'author' },
  collaborators: [
    { user: 'current-user', permission: 'comment' },
    { user: 'other-user', permission: 'edit' },
  ],
};

let files;
let content;
let persist;
let fetchFile;

const response = (value) => ({
  ok: true,
  arrayBuffer: async () => new TextEncoder().encode(value).buffer,
});

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function Desktop() {
  const { dispatch, state } = useApp();
  const { openFile } = useCodeEditor();
  return (
    <>
      <button
        onClick={() =>
          dispatch({
            type: 'OPEN_APP',
            payload: { id: 'code-editor', component: 'code-editor' },
          })
        }
      >
        Launch editor
      </button>
      <button onClick={() => openFile(mainFile)}>
        Open file from File Manager
      </button>
      {state.openApps.some((app) => app.id === 'code-editor') && (
        <>
          <button
            onClick={() =>
              dispatch({ type: 'CLOSE_APP', payload: 'code-editor' })
            }
          >
            Close window
          </button>
          <CodeEditor />
        </>
      )}
    </>
  );
}

function renderDesktop() {
  return render(
    <AppProvider>
      <CodeEditorProvider>
        <Desktop />
      </CodeEditorProvider>
    </AppProvider>,
  );
}

const button = (name) => screen.getByRole('button', { name, exact: true });
const select = async (name) => {
  const target = await screen.findByRole('button', { name, exact: true });
  await act(async () => {
    fireEvent.click(target);
  });
};
const input = () => screen.getByRole('textbox', { name: 'File contents' });
const edit = (value) => fireEvent.change(input(), { target: { value } });
const open = async (name = 'demo.js') => {
  fireEvent.click(button('Launch editor'));
  await select(name);
  return screen.findByRole('textbox', { name: 'File contents' });
};

beforeEach(() => {
  mockUser = { id: 'current-user' };
  global.TextDecoder = TextDecoder;
  sessionStorage.clear();
  files = [
    mainFile,
    secondFile,
    sharedFile,
    file('d'.repeat(24), 'audio.mp3', 'audio/mpeg'),
  ];
  content = {
    [FIRST_ID]: 'const orbit = 1;',
    [SECOND_ID]: '{}',
    [SHARED_ID]: '# read me',
  };
  persist = jest.fn(async () => ({ ok: true }));
  fetchFile = jest.fn(async (id) => response(content[id]));
  global.fetch = jest.fn((url, options) => {
    if (url === '/api/files?meta=1') {
      return Promise.resolve({ ok: true, json: async () => ({ files }) });
    }
    if (url === '/api/files' && options?.method === 'POST') {
      return persist(JSON.parse(options.body));
    }
    if (url.startsWith('/api/files/')) {
      return fetchFile(url.split('/').pop());
    }
    throw new Error('Unexpected request ' + url);
  });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

test('lists text files and opens a shared comment-only file in read-only mode', async () => {
  renderDesktop();
  const editor = await open('readme.md');
  expect(
    screen.queryByRole('button', { name: 'audio.mp3' }),
  ).not.toBeInTheDocument();
  expect(editor).toHaveValue('# read me');
  expect(editor).toHaveAttribute('readonly');
  expect(button('Save')).toBeDisabled();
  fireEvent.keyDown(editor, { key: 's', ctrlKey: true });
  expect(persist).not.toHaveBeenCalled();
});

test('reopening the same file from File Manager leaves the edited text intact', async () => {
  renderDesktop();
  await select('Open file from File Manager');
  expect(
    await screen.findByRole('textbox', { name: 'File contents' }),
  ).toHaveValue(content[FIRST_ID]);
  edit('local changes');

  await act(async () => fireEvent.click(button('Open file from File Manager')));

  expect(input()).toHaveValue('local changes');
  expect(fetchFile).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('keeps new edits dirty while a previous version is being saved', async () => {
  const saving = deferred();
  persist.mockReturnValueOnce(saving.promise);
  const desktop = renderDesktop();
  await open();
  edit('version sent');
  fireEvent.keyDown(input(), { key: 's', metaKey: true });
  edit('newer draft');
  fireEvent.keyDown(input(), { key: 's', ctrlKey: true });

  expect(persist).toHaveBeenCalledTimes(1);
  expect(persist).toHaveBeenCalledWith({
    id: FIRST_ID,
    name: 'demo.js',
    content: 'version sent',
  });
  content[FIRST_ID] = 'version sent';
  await act(async () => saving.resolve({ ok: true }));
  expect(input()).toHaveValue('newer draft');
  expect(screen.getByText('Unsaved changes')).toBeVisible();

  desktop.unmount();
  renderDesktop();
  fireEvent.click(button('Launch editor'));
  expect(
    await screen.findByRole('textbox', { name: 'File contents' }),
  ).toHaveValue('newer draft');
  expect(screen.getByText('Unsaved changes')).toBeVisible();
  expect(
    screen.queryByText('The file has changed on the server.', { exact: false }),
  ).not.toBeInTheDocument();
});

test('leaves a dirty file open after cancellation or a failed save', async () => {
  persist.mockResolvedValueOnce({ ok: false, status: 404 });
  renderDesktop();
  await open();
  edit('keep this draft');
  fireEvent.click(button('Close window'));
  fireEvent.click(button('Cancel'));
  expect(input()).toHaveValue('keep this draft');

  fireEvent.click(button('Close window'));
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }),
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('permission');
  expect(input()).toHaveValue('keep this draft');

  fireEvent.click(button('Don’t save'));
  expect(
    screen.queryByRole('textbox', { name: 'File contents' }),
  ).not.toBeInTheDocument();
});

test('switches files only after saving the current draft successfully', async () => {
  renderDesktop();
  await open();
  edit('save before switching');
  await select('Other.JSON');
  expect(input()).toHaveValue('save before switching');
  const dialog = within(await screen.findByRole('dialog'));
  fireEvent.click(dialog.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(input()).toHaveValue('{}'));
  expect(persist).toHaveBeenCalledWith({
    id: FIRST_ID,
    name: 'demo.js',
    content: 'save before switching',
  });
});

test('ignores a late response for a file the user has passed over', async () => {
  const waiting = deferred();
  fetchFile.mockImplementationOnce(() => waiting.promise);
  renderDesktop();
  fireEvent.click(button('Launch editor'));
  await select('demo.js');
  await waitFor(() => expect(fetchFile).toHaveBeenCalledWith(FIRST_ID));
  await select('Other.JSON');
  expect(
    await screen.findByRole('textbox', { name: 'File contents' }),
  ).toHaveValue('{}');

  await act(async () => waiting.resolve(response('obsolete result')));
  expect(input()).toHaveValue('{}');
});

test('requires confirmation before overwriting a file changed since the draft', async () => {
  const desktop = renderDesktop();
  await open();
  edit('my draft');
  desktop.unmount();

  content[FIRST_ID] = 'new server text';
  renderDesktop();
  fireEvent.click(button('Launch editor'));
  expect(
    await screen.findByRole('textbox', { name: 'File contents' }),
  ).toHaveValue('my draft');
  fireEvent.click(button('Save'));
  expect(persist).not.toHaveBeenCalled();
  fireEvent.click(button('Overwrite'));
  await waitFor(() =>
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument(),
  );
  expect(persist).toHaveBeenCalledWith({
    id: FIRST_ID,
    name: 'demo.js',
    content: 'my draft',
  });
});

test('keeps an existing draft available to copy after editing access is revoked', async () => {
  const desktop = renderDesktop();
  await open();
  edit('my draft');
  desktop.unmount();

  files = [
    {
      ...mainFile,
      owner: { _id: 'author' },
      collaborators: [{ user: 'current-user', permission: 'view' }],
    },
  ];
  renderDesktop();
  fireEvent.click(button('Launch editor'));
  const editor = await screen.findByRole('textbox', { name: 'File contents' });
  expect(editor).toHaveValue('my draft');
  expect(editor).toHaveAttribute('readonly');
  expect(button('Copy draft')).toBeEnabled();
  expect(button('Save')).toBeDisabled();
});

test('retries recovery before replacing a draft after a transient file error', async () => {
  const desktop = renderDesktop();
  await open();
  edit('keep my draft');
  desktop.unmount();

  fetchFile.mockResolvedValueOnce({ ok: false, status: 503 });
  renderDesktop();
  fireEvent.click(button('Launch editor'));
  await screen.findByRole('alert');
  await select('Other.JSON');

  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText('Save changes to demo.js?')).toBeVisible();
  fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
  expect(input()).toHaveValue('keep my draft');
  expect(fetchFile).not.toHaveBeenCalledWith(SECOND_ID);
});

test('preserves an undo to the old baseline when a save has not answered yet', async () => {
  const saving = deferred();
  persist.mockReturnValueOnce(saving.promise);
  const desktop = renderDesktop();
  await open();
  edit('sent to the server');
  fireEvent.keyDown(input(), { key: 's', ctrlKey: true });
  const undoneText = content[FIRST_ID];
  edit(undoneText);

  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  desktop.unmount();
  content[FIRST_ID] = 'sent to the server';
  await act(async () => saving.resolve({ ok: true }));

  renderDesktop();
  fireEvent.click(button('Launch editor'));
  expect(
    await screen.findByRole('textbox', { name: 'File contents' }),
  ).toHaveValue(undoneText);
  expect(screen.getByText('Unsaved changes')).toBeVisible();
});

test('updates write access when refreshing the My Files list', async () => {
  renderDesktop();
  await open();
  edit('keep this edit');

  files = [
    {
      ...mainFile,
      owner: { _id: 'author' },
      collaborators: [{ user: 'current-user', permission: 'view' }],
    },
  ];
  await select('Refresh files');
  expect(input()).toHaveAttribute('readonly');
  expect(input()).toHaveValue('keep this edit');
  expect(button('Copy draft')).toBeEnabled();
  expect(button('Save')).toBeDisabled();
});

test('refuses to open text that could only be decoded with replacement characters', async () => {
  fetchFile.mockResolvedValueOnce({
    ok: true,
    text: async () => 'caf\uFFFD',
    arrayBuffer: async () => Uint8Array.of(0x63, 0x61, 0x66, 0xe9).buffer,
  });
  renderDesktop();
  fireEvent.click(button('Launch editor'));
  await select('demo.js');

  expect(await screen.findByRole('alert')).toHaveTextContent('UTF-8');
  expect(
    screen.queryByRole('textbox', { name: 'File contents' }),
  ).not.toBeInTheDocument();
  expect(button('Save')).toBeDisabled();
});
