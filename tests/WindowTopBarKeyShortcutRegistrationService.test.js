import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@/context/ThemeContext';
import EnhancedWindow from '@/components/EnhancedWindow';
import Notes from '@/pages/apps/notes';
import TopBarService from '@/system/services/TopBarService';
import TopBarDropdownService from '@/system/services/TopBarDropdownService';
import TopBarInfoAboutService from '@/system/services/TopBarInfoAboutService';
import WindowTopBarKeyShortcutRegistrationService from '@/system/services/WindowTopBarKeyShortcutRegistrationService';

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

function makeWindow() {
  const el = document.createElement('div');
  const input = document.createElement('input');
  const secondInput = document.createElement('input');
  el.appendChild(input);
  el.appendChild(secondInput);
  document.body.appendChild(el);
  return { el, input, secondInput };
}

describe('WindowTopBarKeyShortcutRegistrationService', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('attaches focus listeners when windowElement is assigned after register()', () => {
    const service = new WindowTopBarKeyShortcutRegistrationService();
    const handler = jest.fn();
    const { el, input } = makeWindow();

    try {
      service.register('Ctrl+s', handler);
      service.windowElement = el;

      input.focus();
      fireEvent.keyDown(input, { key: 's', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);

      fireEvent.focusOut(input, { relatedTarget: document.body });
      fireEvent.keyDown(document.body, { key: 's', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);
    } finally {
      service.cleanup();
    }
  });

  it('syncs focus immediately if windowElement already contains document.activeElement', () => {
    const service = new WindowTopBarKeyShortcutRegistrationService();
    const handler = jest.fn();
    const { el, input } = makeWindow();

    try {
      input.focus();
      service.register('Ctrl+f', handler);
      service.windowElement = el;

      fireEvent.keyDown(input, { key: 'f', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);
    } finally {
      service.cleanup();
    }
  });

  it('keeps focus active when moving between elements inside the same window', () => {
    const service = new WindowTopBarKeyShortcutRegistrationService();
    const handler = jest.fn();
    const { el, input, secondInput } = makeWindow();

    try {
      service.register('Ctrl+f', handler);
      service.windowElement = el;

      input.focus();
      fireEvent.focusOut(input, { relatedTarget: secondInput });
      fireEvent.keyDown(secondInput, { key: 'f', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);
    } finally {
      service.cleanup();
    }
  });

  it('clears focus on focusout with no relatedTarget', () => {
    const service = new WindowTopBarKeyShortcutRegistrationService();
    const handler = jest.fn();
    const { el, input } = makeWindow();

    try {
      service.register('Ctrl+f', handler);
      service.windowElement = el;

      input.focus();
      fireEvent.focusOut(input, { relatedTarget: null });
      fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true });
      expect(handler).not.toHaveBeenCalled();
    } finally {
      service.cleanup();
    }
  });

  it('ignores reassigning the same windowElement without losing listeners or focus', () => {
    const service = new WindowTopBarKeyShortcutRegistrationService();
    const handler = jest.fn();
    const { el, input } = makeWindow();
    const addSpy = jest.spyOn(el, 'addEventListener');
    const removeSpy = jest.spyOn(el, 'removeEventListener');

    try {
      service.register('Ctrl+s', handler);
      service.windowElement = el;
      input.focus();
      addSpy.mockClear();
      removeSpy.mockClear();

      service.windowElement = el;

      expect(addSpy).not.toHaveBeenCalled();
      expect(removeSpy).not.toHaveBeenCalled();
      fireEvent.keyDown(input, { key: 's', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
      service.cleanup();
    }
  });

  it('detaches old element listeners and re-syncs focus when windowElement changes', () => {
    const service = new WindowTopBarKeyShortcutRegistrationService();
    const handler = jest.fn();
    const first = makeWindow();
    const second = makeWindow();

    try {
      service.register('Ctrl+s', handler);
      service.windowElement = first.el;
      first.input.focus();

      service.windowElement = second.el;

      // Focus on the old element (even on a fresh focusin) no longer triggers shortcuts.
      expect(service.isWindowFocused).toBe(false);
      fireEvent.focusIn(first.input);
      expect(service.isWindowFocused).toBe(false);
      fireEvent.keyDown(first.input, { key: 's', ctrlKey: true });
      expect(handler).not.toHaveBeenCalled();

      // Focus on the new element does.
      second.input.focus();
      fireEvent.keyDown(second.input, { key: 's', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);

      // Clearing windowElement detaches listeners and drops focus.
      service.windowElement = null;
      expect(service.isWindowFocused).toBe(false);
      fireEvent.focusIn(second.input);
      expect(service.isWindowFocused).toBe(false);
      fireEvent.keyDown(second.input, { key: 's', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);
    } finally {
      service.cleanup();
    }
  });

  it('does not attach focus listeners when windowElement changes while not listening', () => {
    const service = new WindowTopBarKeyShortcutRegistrationService();
    const { el, input } = makeWindow();
    const addSpy = jest.spyOn(el, 'addEventListener');

    try {
      service.windowElement = el;
      expect(addSpy).not.toHaveBeenCalled();
      expect(service.isWindowFocused).toBe(false);

      const handler = jest.fn();
      service.register('Ctrl+s', handler);
      expect(addSpy).toHaveBeenCalledTimes(2);

      input.focus();
      service.unregister('Ctrl+s');
      expect(service.isListening).toBe(false);
      expect(service.isWindowFocused).toBe(false);

      const next = makeWindow();
      const nextAddSpy = jest.spyOn(next.el, 'addEventListener');
      service.windowElement = next.el;
      expect(nextAddSpy).not.toHaveBeenCalled();
      nextAddSpy.mockRestore();
    } finally {
      addSpy.mockRestore();
      service.cleanup();
    }
  });

  it('keeps windowElement across cleanup() and re-attaches on subsequent register()', () => {
    const { el, input } = makeWindow();
    const service = new WindowTopBarKeyShortcutRegistrationService(el);
    const handler = jest.fn();

    try {
      service.register('Ctrl+s', handler);
      input.focus();
      fireEvent.keyDown(input, { key: 's', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);

      service.cleanup();
      expect(service.windowElement).toBe(el);
      expect(service.isWindowFocused).toBe(false);

      service.register('Ctrl+s', handler);
      expect(service.isWindowFocused).toBe(true);
      fireEvent.keyDown(input, { key: 's', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(2);
    } finally {
      service.cleanup();
    }
  });

  it('does not throw when keydown event.key is missing', () => {
    const { el, input } = makeWindow();
    const service = new WindowTopBarKeyShortcutRegistrationService(el);
    const handler = jest.fn();

    try {
      service.register('Ctrl+s', handler);
      input.focus();
      expect(() =>
        service.handleKeyDown({
          ctrlKey: true,
          altKey: false,
          shiftKey: false,
          key: undefined,
          preventDefault: jest.fn(),
          stopPropagation: jest.fn(),
        }),
      ).not.toThrow();
      expect(handler).not.toHaveBeenCalled();
    } finally {
      service.cleanup();
    }
  });

  it('normalizes shifted single-letter and function keys', () => {
    const service = new WindowTopBarKeyShortcutRegistrationService();
    expect(
      service.getKeyString({
        ctrlKey: true,
        shiftKey: true,
        altKey: false,
        key: 'S',
      }),
    ).toBe('Ctrl+Shift+s');
    expect(
      service.getKeyString({
        ctrlKey: false,
        shiftKey: true,
        altKey: false,
        key: 'F3',
      }),
    ).toBe('Shift+F3');
    expect(
      service.getKeyString({
        ctrlKey: true,
        shiftKey: false,
        altKey: false,
        key: 'F3',
      }),
    ).toBe('Ctrl+F3');
  });

  it('ignores duplicate startListening() calls without detaching listeners', () => {
    const { el, input } = makeWindow();
    const service = new WindowTopBarKeyShortcutRegistrationService(el);
    const docAddSpy = jest.spyOn(document, 'addEventListener');
    const elAddSpy = jest.spyOn(el, 'addEventListener');
    const handler = jest.fn();

    try {
      service.register('Ctrl+s', handler);
      docAddSpy.mockClear();
      elAddSpy.mockClear();

      service.startListening();

      expect(docAddSpy).not.toHaveBeenCalled();
      expect(elAddSpy).not.toHaveBeenCalled();
      input.focus();
      fireEvent.keyDown(input, { key: 's', ctrlKey: true });
      expect(handler).toHaveBeenCalledTimes(1);
    } finally {
      docAddSpy.mockRestore();
      elAddSpy.mockRestore();
      service.cleanup();
    }
  });
});

describe('Notes keyboard shortcuts inside EnhancedWindow (no StrictMode)', () => {
  const app = { id: 'notes', name: 'Notes', zIndex: 1, isMinimized: false };

  function renderNotes() {
    const dropdownService = new TopBarDropdownService();
    const file = dropdownService.createFileDropdown({});
    dropdownService.addDropdown(file.label, file.items);
    const services = {
      topBarService: new TopBarService(app.id, app.name),
      dropdownService,
      infoService: new TopBarInfoAboutService({ onShowAbout: () => {} }),
      // Matches Desktop.js: constructed before EnhancedWindow mounts its DOM ref.
      keyShortcutService: new WindowTopBarKeyShortcutRegistrationService(),
    };
    const utils = render(
      <ThemeProvider>
        <EnhancedWindow app={app} {...services}>
          <Notes {...services} />
        </EnhancedWindow>
      </ThemeProvider>,
    );
    return { ...utils, textarea: utils.container.querySelector('textarea') };
  }

  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    global.fetch = jest.fn((url, options) => {
      if (url === '/api/files' && options?.method === 'POST') {
        const body = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              file: { _id: 'note-1', name: body.name, content: body.content },
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ files: [] }),
      });
    });
  });

  afterEach(() => {
    delete global.fetch;
  });

  it('handles Ctrl+F, Ctrl+H, F3, Shift+F3, and Ctrl+F3', async () => {
    const { textarea } = renderNotes();
    await act(async () => {});

    fireEvent.change(textarea, { target: { value: 'cat dog cat dog cat' } });
    textarea.focus();

    fireEvent.keyDown(textarea, { key: 'f', ctrlKey: true });
    const firstFindBar = screen.getByPlaceholderText('Find').parentElement;
    const closeButtons = firstFindBar.querySelectorAll('button');
    fireEvent.click(closeButtons[closeButtons.length - 1]);
    expect(screen.queryByPlaceholderText('Find')).not.toBeInTheDocument();

    fireEvent.keyDown(textarea, { key: 'h', ctrlKey: true });
    const findInput = screen.getByPlaceholderText('Find');
    expect(findInput).toBeInTheDocument();

    fireEvent.change(findInput, { target: { value: 'cat' } });
    findInput.focus();
    fireEvent.keyDown(findInput, { key: 'F3' });
    expect(textarea.selectionStart).toBe(0);

    fireEvent.keyDown(textarea, { key: 'F3' });
    expect(textarea.selectionStart).toBe(8);

    fireEvent.keyDown(textarea, { key: 'F3', shiftKey: true });
    expect(textarea.selectionStart).toBe(0);

    textarea.setSelectionRange(4, 7); // "dog"
    fireEvent.keyDown(textarea, { key: 'F3', ctrlKey: true });
    expect(textarea.selectionStart).toBe(12);
  });

  it('handles Ctrl+S, Ctrl+Shift+S, Ctrl+N, and Ctrl+Shift+N', async () => {
    const originalPrompt = window.prompt;
    const { createObjectURL, revokeObjectURL } = URL;
    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    try {
      window.prompt = jest.fn(() => 'fresh.txt');
      URL.createObjectURL = jest.fn(() => 'blob:note');
      URL.revokeObjectURL = jest.fn();

      const { textarea } = renderNotes();
      await act(async () => {});

      fireEvent.change(textarea, { target: { value: 'hello shortcut' } });
      textarea.focus();

      await act(async () => {
        fireEvent.keyDown(textarea, { key: 's', ctrlKey: true });
      });
      const saves = global.fetch.mock.calls.filter(
        ([url, options]) => url === '/api/files' && options?.method === 'POST',
      );
      expect(saves).toHaveLength(1);
      expect(JSON.parse(saves[0][1].body).content).toBe('hello shortcut');

      fireEvent.keyDown(textarea, { key: 'S', ctrlKey: true, shiftKey: true });
      expect(clickSpy).toHaveBeenCalledTimes(1);

      fireEvent.keyDown(textarea, { key: 'n', ctrlKey: true });
      expect(textarea.value).toBe('');

      fireEvent.change(textarea, { target: { value: 'discard me' } });
      fireEvent.keyDown(textarea, { key: 'N', ctrlKey: true, shiftKey: true });
      expect(window.prompt).toHaveBeenCalled();
      expect(textarea.value).toBe('');
    } finally {
      clickSpy.mockRestore();
      window.prompt = originalPrompt;
      if (createObjectURL) URL.createObjectURL = createObjectURL;
      else delete URL.createObjectURL;
      if (revokeObjectURL) URL.revokeObjectURL = revokeObjectURL;
      else delete URL.revokeObjectURL;
    }
  });

  it('registers shortcuts once under React.StrictMode without duplicate calls', async () => {
    const dropdownService = new TopBarDropdownService();
    const file = dropdownService.createFileDropdown({});
    dropdownService.addDropdown(file.label, file.items);
    const services = {
      topBarService: new TopBarService(app.id, app.name),
      dropdownService,
      infoService: new TopBarInfoAboutService({ onShowAbout: () => {} }),
      keyShortcutService: new WindowTopBarKeyShortcutRegistrationService(),
    };
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { container } = render(
        <StrictMode>
          <ThemeProvider>
            <EnhancedWindow app={app} {...services}>
              <Notes {...services} />
            </EnhancedWindow>
          </ThemeProvider>
        </StrictMode>,
      );
      await act(async () => {});

      const textarea = container.querySelector('textarea');
      fireEvent.change(textarea, { target: { value: 'strict mode note' } });
      textarea.focus();

      await act(async () => {
        fireEvent.keyDown(textarea, { key: 's', ctrlKey: true });
      });

      const saves = global.fetch.mock.calls.filter(
        ([url, options]) => url === '/api/files' && options?.method === 'POST',
      );
      expect(saves).toHaveLength(1);
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('re-attaches shortcuts to the new window element after minimize and restore', async () => {
    const dropdownService = new TopBarDropdownService();
    const file = dropdownService.createFileDropdown({});
    dropdownService.addDropdown(file.label, file.items);
    const services = {
      topBarService: new TopBarService(app.id, app.name),
      dropdownService,
      infoService: new TopBarInfoAboutService({ onShowAbout: () => {} }),
      keyShortcutService: new WindowTopBarKeyShortcutRegistrationService(),
    };
    const renderWithMinimized = (isMinimized) => (
      <ThemeProvider>
        <EnhancedWindow app={{ ...app, isMinimized }} {...services}>
          <Notes {...services} />
        </EnhancedWindow>
      </ThemeProvider>
    );

    const { container, rerender } = render(renderWithMinimized(false));
    await act(async () => {});

    const firstWindowEl = services.keyShortcutService.windowElement;
    expect(firstWindowEl.isConnected).toBe(true);

    // Minimize unmounts motion.div and Notes (calling cleanup()).
    rerender(renderWithMinimized(true));
    await act(async () => {});
    expect(container.querySelector('textarea')).not.toBeInTheDocument();

    // Restore mounts a new motion.div; EnhancedWindow must re-bind the service.
    rerender(renderWithMinimized(false));
    await act(async () => {});

    const restoredWindowEl = services.keyShortcutService.windowElement;
    expect(restoredWindowEl).not.toBe(firstWindowEl);
    expect(restoredWindowEl.isConnected).toBe(true);

    // The old detached node must no longer flip focus state.
    fireEvent.focusIn(firstWindowEl);
    expect(services.keyShortcutService.isWindowFocused).toBe(false);

    const textarea = container.querySelector('textarea');
    textarea.focus();
    fireEvent.keyDown(textarea, { key: 'f', ctrlKey: true });
    expect(screen.getByPlaceholderText('Find')).toBeInTheDocument();
  });
});
