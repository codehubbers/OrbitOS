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

describe('which file Save writes to', () => {
  const SAVED = { _id: 'a'.repeat(24), name: 'old.txt', content: 'old text' };

  const menuItem = (services, label) =>
    services.dropdownService
      .getDropdowns()
      .find((d) => d.label === 'File')
      .items.find((i) => i.label === label);

  const saves = () =>
    global.fetch.mock.calls
      .filter(([url, o]) => url === '/api/files' && o?.method === 'POST')
      .map(([, o]) => JSON.parse(o.body));

  const openSaved = async () => {
    localStorage.setItem('orbitos-notes', '[]');
    localStorage.setItem('orbitos-current-note', JSON.stringify(SAVED));
    const services = createServices();
    const view = renderNotes(services);
    await act(async () => {});
    return { services, ...view };
  };

  it('updates the open file', async () => {
    const { services, container } = await openSaved();
    expect(editor(container).value).toBe('old text');
    expect(menuItem(services, 'Save').disabled).toBe(true);

    fireEvent.change(editor(container), { target: { value: 'edited' } });
    await act(async () => menuItem(services, 'Save').action());
    expect(saves()).toEqual([
      { id: SAVED._id, name: 'old.txt', content: 'edited' },
    ]);
  });

  it('creates a new file after File > New instead of overwriting the old one', async () => {
    const { services, container } = await openSaved();
    act(() => menuItem(services, 'New').action());
    fireEvent.change(editor(container), { target: { value: 'brand new' } });
    await act(async () => menuItem(services, 'Save').action());

    expect(saves()).toHaveLength(1);
    expect(saves()[0]).toEqual({ name: 'new.txt', content: 'brand new' });
  });

  it('ignores a note another browser tab opened meanwhile', async () => {
    const { services, container } = await openSaved();
    localStorage.setItem(
      'orbitos-current-note',
      JSON.stringify({ _id: 'b'.repeat(24), name: 'other.txt' }),
    );
    fireEvent.change(editor(container), { target: { value: 'edited' } });
    await act(async () => menuItem(services, 'Save').action());
    expect(saves()[0].id).toBe(SAVED._id);
  });

  it('keeps a new note separate from a save that finishes late', async () => {
    const { services, container } = await openSaved();
    fireEvent.change(editor(container), { target: { value: 'edited' } });
    let finish;
    global.fetch.mockImplementationOnce(
      () => new Promise((resolve) => (finish = resolve)),
    );
    await act(async () => {
      menuItem(services, 'Save').action();
    });
    act(() => menuItem(services, 'New').action());
    await act(async () =>
      finish({ ok: true, json: () => Promise.resolve({ file: SAVED }) }),
    );
    fireEvent.change(editor(container), { target: { value: 'second' } });
    await act(async () => menuItem(services, 'Save').action());
    expect(saves()[1].id).toBeUndefined();
  });

  it('updates a file the launcher opened while Notes was running', async () => {
    const { services, container } = await openSaved();
    const note = { _id: 'c'.repeat(24), name: 'found.txt', content: 'found' };
    act(() => {
      window.dispatchEvent(new CustomEvent('notes-load', { detail: { note } }));
    });
    fireEvent.change(editor(container), { target: { value: 'found it' } });
    await act(async () => menuItem(services, 'Save').action());
    expect(saves()).toEqual([
      { id: note._id, name: 'found.txt', content: 'found it' },
    ]);
  });

  it('shows the file the launcher picked on the very first start', async () => {
    localStorage.setItem('orbitos-current-note', JSON.stringify(SAVED));
    const { container } = renderNotes();
    await act(async () => {});
    expect(editor(container).value).toBe('old text');
  });

  it.each(['{not json', '[]', 'null'])(
    'opens when the stored notes are %s',
    async (stored) => {
      localStorage.setItem('orbitos-notes', stored);
      const { container } = renderNotes();
      await act(async () => {});
      expect(editor(container)).toBeInTheDocument();
    },
  );
});

describe('Replace All', () => {
  const open = async (text) => {
    const services = createServices();
    const { container } = renderNotes(services);
    await act(async () => {});
    fireEvent.change(editor(container), { target: { value: text } });
    act(() => {
      window.dispatchEvent(
        new CustomEvent('toggle-find-replace', { detail: { show: true } }),
      );
    });
    return container;
  };
  const find = (text) =>
    fireEvent.change(screen.getByPlaceholderText('Find'), {
      target: { value: text },
    });
  it('inserts $ signs in the replacement as they are', async () => {
    const textarea = editor(await open('price price'));
    find('price');
    fireEvent.change(screen.getByPlaceholderText('Replace with'), {
      target: { value: '$& $$5' },
    });
    fireEvent.click(screen.getByText('Replace All'));
    expect(textarea.value).toBe('$& $$5 $& $$5');
  });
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
