/**
 * @fileoverview Notes inside EnhancedWindow, rendered the way Desktop does
 * it (#203). Notes hands its markdown toolbar actions up to the window.
 * They used to get new identities on every render, so the hand-off re-ran
 * forever ("Maximum update depth exceeded").
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@/context/ThemeContext';
import EnhancedWindow from '@/components/EnhancedWindow';
import Notes from '@/pages/apps/notes';
import TopBarService from '@/system/services/TopBarService';
import TopBarDropdownService from '@/system/services/TopBarDropdownService';
import TopBarInfoAboutService from '@/system/services/TopBarInfoAboutService';
import WindowTopBarKeyShortcutRegistrationService from '@/system/services/WindowTopBarKeyShortcutRegistrationService';

// Stable context values, as the real providers give between renders.
const mockCollaboration = {
  socket: null,
  activeUsers: [],
  presence: {},
  joinDocument: jest.fn(),
  sendDocumentChange: jest.fn(),
  sendUserActivity: jest.fn(),
};
const mockDrive = { isConnected: false, files: [], isLoading: false };
const mockNotification = { showNotification: jest.fn() };

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ dispatch: jest.fn() }),
}));
jest.mock('@/context/DriveContext', () => ({
  useDrive: () => mockDrive,
}));
jest.mock('@/context/CollaborationContext', () => ({
  useCollaboration: () => mockCollaboration,
}));
jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => mockNotification,
}));

const app = { id: 'notes', name: 'Notes', zIndex: 1, isMinimized: false };

// Built once per window, as Desktop now does (useAppServices).
function createServices() {
  const dropdownService = new TopBarDropdownService();
  const file = dropdownService.createFileDropdown({});
  dropdownService.addDropdown(file.label, file.items);
  return {
    topBarService: new TopBarService(app.id, app.name),
    dropdownService,
    infoService: new TopBarInfoAboutService({ onShowAbout: () => {} }),
    keyShortcutService: new WindowTopBarKeyShortcutRegistrationService(),
  };
}

function renderNotes(services = createServices()) {
  return render(
    <ThemeProvider>
      <EnhancedWindow app={app} {...services}>
        <Notes {...services} />
      </EnhancedWindow>
    </ThemeProvider>,
  );
}

const editor = (container) => container.querySelector('textarea');

let consoleError;

beforeEach(() => {
  localStorage.clear();
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ files: [] }) }),
  );
  // React only warns about an effect loop and keeps going, which would hang
  // the test inside act(). Throwing on the warning stops the loop, so a
  // regression fails fast instead.
  consoleError = jest.spyOn(console, 'error').mockImplementation((...args) => {
    if (args.some((arg) => String(arg).includes('Maximum update depth'))) {
      throw new Error('Notes is stuck in an update loop');
    }
  });
});

afterEach(() => {
  consoleError.mockRestore();
  delete global.fetch;
});

it('opens without an update loop', async () => {
  renderNotes();
  await act(async () => {});

  const loopWarnings = consoleError.mock.calls.filter((args) =>
    args.some((arg) => String(arg).includes('Maximum update depth')),
  );
  expect(loopWarnings).toEqual([]);
  expect(screen.getByTitle('Bold')).toBeInTheDocument();
});

it('formats with the latest text, not the text from the first render', async () => {
  const { container } = renderNotes();
  await act(async () => {});
  const textarea = editor(container);

  fireEvent.change(textarea, { target: { value: 'hello world' } });
  textarea.setSelectionRange(6, 11);
  fireEvent.click(screen.getByTitle('Bold'));

  expect(textarea.value).toBe('hello **world**');
});

it('File › Save sends the latest text, not the text from when the menu was set up', async () => {
  const { container } = renderNotes();
  await act(async () => {});
  const textarea = editor(container);

  // The first edit flips "has changes"; later edits don't re-run the menu
  // setup, so Save must still reach the newest text.
  fireEvent.change(textarea, { target: { value: 'first' } });
  fireEvent.change(textarea, { target: { value: 'first draft, longer' } });
  fireEvent.click(screen.getByRole('button', { name: 'File' }));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  });

  const saves = global.fetch.mock.calls.filter(
    ([url, options]) => url === '/api/files' && options?.method === 'POST',
  );
  expect(saves).toHaveLength(1);
  expect(JSON.parse(saves[0][1].body).content).toBe('first draft, longer');
});

it('File › Save As Local downloads the note with the prompted name', async () => {
  const services = createServices();
  renderNotes(services);
  await act(async () => {});

  const originalPrompt = window.prompt;
  const { createObjectURL, revokeObjectURL } = URL;
  let download;
  const click = jest
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function () {
      download = this.download;
    });
  try {
    window.prompt = jest.fn(() => 'renamed.txt');
    URL.createObjectURL = jest.fn(() => 'blob:note');
    URL.revokeObjectURL = jest.fn();

    const saveAsLocal = services.dropdownService
      .getDropdowns()
      .find((d) => d.label === 'File')
      .items.find((i) => i.label === 'Save As Local');
    act(() => saveAsLocal.action());

    expect(download).toBe('renamed.txt');
  } finally {
    click.mockRestore();
    window.prompt = originalPrompt;
    if (createObjectURL) URL.createObjectURL = createObjectURL;
    else delete URL.createObjectURL;
    if (revokeObjectURL) URL.revokeObjectURL = revokeObjectURL;
    else delete URL.revokeObjectURL;
  }
});

describe('Find Next (#267)', () => {
  const openFindBar = () =>
    act(() => {
      window.dispatchEvent(
        new CustomEvent('toggle-find-replace', {
          detail: { show: true, mode: 'find' },
        }),
      );
    });

  const search = (text) =>
    fireEvent.change(screen.getByPlaceholderText('Find'), {
      target: { value: text },
    });

  const findNext = (textarea) => {
    fireEvent.click(screen.getByTitle('Find Next'));
    return textarea.selectionStart;
  };

  it('starts at the first match', async () => {
    const { container } = renderNotes();
    await act(async () => {});
    const textarea = editor(container);

    fireEvent.change(textarea, { target: { value: 'cat dog cat dog cat' } });
    openFindBar();
    search('cat');

    expect([
      findNext(textarea),
      findNext(textarea),
      findNext(textarea),
    ]).toEqual([0, 8, 16]);
  });

  it('starts again from the first match when the search changes', async () => {
    const { container } = renderNotes();
    await act(async () => {});
    const textarea = editor(container);

    fireEvent.change(textarea, { target: { value: 'cat dog cat dog cat' } });
    openFindBar();
    search('cat');
    findNext(textarea);
    findNext(textarea);

    search('dog');

    expect(findNext(textarea)).toBe(4);
  });
});
