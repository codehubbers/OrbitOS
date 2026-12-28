import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TextEditor from '@/pages/apps/texteditor';

// Mock URL.createObjectURL and revokeObjectURL
global.URL.createObjectURL = jest.fn(() => 'blob:mock-url');
global.URL.revokeObjectURL = jest.fn();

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
        toolbar: 'bg-gray-900',
        toolbarButton: 'hover:bg-gray-700',
      },
      window: {
        border: 'border-white',
      },
    },
  }),
}));

describe('TextEditor', () => {
  beforeEach(() => {
    mockLocale = 'en';
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  it('renders with initial state', () => {
    render(<TextEditor />);
    expect(screen.getByPlaceholderText('Start typing...')).toBeInTheDocument();
    expect(screen.getByText('Lines: 1')).toBeInTheDocument();
    expect(screen.getByText('Words: 0')).toBeInTheDocument();
    expect(screen.getByText('Characters: 0')).toBeInTheDocument();
    expect(screen.getByText('untitled.txt')).toBeInTheDocument();
  });

  it('updates counts when typing', () => {
    render(<TextEditor />);
    const textarea = screen.getByPlaceholderText('Start typing...');

    fireEvent.change(textarea, {
      target: { value: 'Hello world\nSecond line' },
    });

    expect(screen.getByText('Lines: 2')).toBeInTheDocument();
    expect(screen.getByText('Words: 4')).toBeInTheDocument();
    expect(screen.getByText('Characters: 23')).toBeInTheDocument();
  });

  it('shows modified indicator after editing', () => {
    render(<TextEditor />);
    const textarea = screen.getByPlaceholderText('Start typing...');

    fireEvent.change(textarea, { target: { value: 'Some text' } });

    expect(screen.getByText('untitled.txt •')).toBeInTheDocument();
  });

  it('shows in-app confirmation when creating new file with unsaved changes', () => {
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Unsaved content' } });

    fireEvent.click(screen.getByRole('button', { name: 'New' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByText('You have unsaved changes. Create a new file anyway?'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(textarea.value).toBe('Unsaved content');
  });

  it('creates new file when in-app confirmation is confirmed', () => {
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Some text' } });

    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(textarea.value).toBe('');
    expect(screen.getByText('untitled.txt')).toBeInTheDocument();
    expect(screen.queryByText('•')).not.toBeInTheDocument();
  });

  it('shows in-app confirmation when opening file with unsaved changes', () => {
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Unsaved content' } });

    fireEvent.click(screen.getByRole('button', { name: 'Open' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByText('You have unsaved changes. Open another file anyway?'),
    ).toBeInTheDocument();
  });

  it('allows opening file without unsaved changes', () => {
    render(<TextEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('handles file selection and reading', async () => {
    render(<TextEditor />);

    const fileInput = document.querySelector('input[type="file"]');
    const file = new File(['File content here'], 'test.txt', {
      type: 'text/plain',
    });

    Object.defineProperty(fileInput, 'files', {
      value: [file],
      writable: false,
    });

    fireEvent.change(fileInput);

    await waitFor(() => {
      expect(screen.getByText('test.txt')).toBeInTheDocument();
      expect(screen.getByDisplayValue('File content here')).toBeInTheDocument();
    });
  });

  it('resets file input value after selection to allow reopening same file', async () => {
    render(<TextEditor />);

    const fileInput = document.querySelector('input[type="file"]');
    const file = new File(['Content'], 'test.txt', { type: 'text/plain' });

    Object.defineProperty(fileInput, 'files', {
      value: [file],
      writable: false,
    });

    fireEvent.change(fileInput);

    await waitFor(() => {
      expect(fileInput.value).toBe('');
    });
  });

  it('shows inline alert banner on file read errors', async () => {
    render(<TextEditor />);

    const fileInput = document.querySelector('input[type="file"]');
    const file = new File([''], 'test.txt', { type: 'text/plain' });

    const originalFileReader = global.FileReader;
    global.FileReader = jest.fn().mockImplementation(() => ({
      readAsText: function () {
        setTimeout(() => {
          this.onerror?.();
        }, 0);
      },
      error: new Error('Read failed'),
    }));

    Object.defineProperty(fileInput, 'files', {
      value: [file],
      writable: false,
    });

    fireEvent.change(fileInput);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Failed to read file',
      );
    });

    global.FileReader = originalFileReader;
  });

  it('lists metadata with ?meta=1, loads via /api/files/[id], and preserves mimeType on save', async () => {
    global.fetch
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          files: [
            {
              _id: 'file-1',
              name: 'notes.md',
              mimeType: 'text/markdown',
            },
            {
              _id: 'file-2',
              name: 'photo.png',
              mimeType: 'image/png',
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => '# Hello OrbitOS',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          file: {
            _id: 'file-1',
            name: 'notes.md',
            mimeType: 'text/markdown',
          },
        }),
      });

    render(<TextEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Files' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/files?meta=1');
      expect(screen.getByText('notes.md')).toBeInTheDocument();
      expect(screen.queryByText('photo.png')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'notes.md' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/files/file-1');
      expect(screen.getByDisplayValue('# Hello OrbitOS')).toBeInTheDocument();
      expect(screen.getByText('notes.md')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save to Files' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'notes.md',
          content: '# Hello OrbitOS',
          mimeType: 'text/markdown',
          id: 'file-1',
        }),
      });
    });
  });

  it('saves content to OrbitOS Files API', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({
        file: { _id: 'new-file-1', name: 'untitled.txt' },
      }),
    });

    render(<TextEditor />);
    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Saved to workspace' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save to Files' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'untitled.txt',
          content: 'Saved to workspace',
          mimeType: 'text/plain',
        }),
      });
      expect(screen.getByRole('status')).toHaveTextContent(
        'Saved untitled.txt to OrbitOS Files',
      );
    });
  });

  it('saves file locally and clears modified state', () => {
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Content to save' } });

    expect(screen.getByText('untitled.txt •')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(global.URL.createObjectURL).toHaveBeenCalled();
    expect(global.URL.revokeObjectURL).toHaveBeenCalled();
    expect(screen.queryByText('•')).not.toBeInTheDocument();
  });

  it('shows in-app confirmation before clearing content', () => {
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Some content' } });

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(
      screen.getByText('Are you sure you want to clear all content?'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(textarea.value).toBe('Some content');

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(textarea.value).toBe('');
    expect(screen.getByText('untitled.txt •')).toBeInTheDocument();
  });

  it('disables clear button when content is empty', () => {
    render(<TextEditor />);
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  });

  it('handles Ctrl+S keyboard shortcut', () => {
    render(<TextEditor />);
    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Content' } });

    fireEvent.keyDown(textarea, { key: 's', ctrlKey: true });
    expect(global.URL.createObjectURL).toHaveBeenCalled();
  });

  it('handles Ctrl+N keyboard shortcut in textarea', () => {
    render(<TextEditor />);
    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Content' } });

    fireEvent.keyDown(textarea, { key: 'n', ctrlKey: true });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('handles Ctrl+O keyboard shortcut in textarea', () => {
    render(<TextEditor />);
    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Content' } });

    fireEvent.keyDown(textarea, { key: 'o', ctrlKey: true });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('counts words correctly with multiple spaces', () => {
    render(<TextEditor />);
    const textarea = screen.getByPlaceholderText('Start typing...');

    fireEvent.change(textarea, { target: { value: 'word1   word2  word3' } });

    expect(screen.getByText('Words: 3')).toBeInTheDocument();
  });

  it('counts words as zero for whitespace-only content', () => {
    render(<TextEditor />);
    const textarea = screen.getByPlaceholderText('Start typing...');

    fireEvent.change(textarea, { target: { value: '   \n\n  ' } });

    expect(screen.getByText('Words: 0')).toBeInTheDocument();
  });

  it('renders localized toolbar, placeholder, and counts in another locale', () => {
    mockLocale = 'de';
    render(<TextEditor />);

    expect(screen.getByRole('button', { name: 'Neu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Öffnen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dateien' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Speichern' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'In Dateien speichern' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leeren' })).toBeDisabled();
    expect(screen.getByPlaceholderText('Tippe los...')).toBeInTheDocument();
    expect(screen.getByText('Zeilen: 1')).toBeInTheDocument();
    expect(screen.getByText('Wörter: 0')).toBeInTheDocument();
    expect(screen.getByText('Zeichen: 0')).toBeInTheDocument();
    expect(screen.getByText('Einfacher Texteditor')).toBeInTheDocument();
  });
});
