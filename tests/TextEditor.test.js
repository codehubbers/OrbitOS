import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TextEditor from '@/pages/apps/texteditor';

// Mock window.confirm and window.alert
global.confirm = jest.fn();
global.alert = jest.fn();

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
    expect(screen.getByText('Words: 4')).toBeInTheDocument(); // "Hello", "world", "Second", "line"
    expect(screen.getByText('Characters: 23')).toBeInTheDocument();
  });

  it('shows modified indicator after editing', () => {
    render(<TextEditor />);
    const textarea = screen.getByPlaceholderText('Start typing...');

    fireEvent.change(textarea, { target: { value: 'Some text' } });

    expect(screen.getByText('untitled.txt •')).toBeInTheDocument();
  });

  it('prompts confirmation when creating new file with unsaved changes', () => {
    global.confirm.mockReturnValue(false);
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Unsaved content' } });

    const newButton = screen.getByRole('button', { name: 'New' });
    fireEvent.click(newButton);

    expect(global.confirm).toHaveBeenCalledWith(
      'You have unsaved changes. Create a new file anyway?',
    );
    expect(textarea.value).toBe('Unsaved content'); // Content not cleared
  });

  it('creates new file when confirmed', () => {
    global.confirm.mockReturnValue(true);
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Some text' } });

    const newButton = screen.getByRole('button', { name: 'New' });
    fireEvent.click(newButton);

    expect(textarea.value).toBe('');
    expect(screen.getByText('untitled.txt')).toBeInTheDocument();
    expect(screen.queryByText('•')).not.toBeInTheDocument();
  });

  it('prompts confirmation when opening file with unsaved changes', () => {
    global.confirm.mockReturnValue(false);
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Unsaved content' } });

    const openButton = screen.getByRole('button', { name: 'Open' });
    fireEvent.click(openButton);

    expect(global.confirm).toHaveBeenCalledWith(
      'You have unsaved changes. Open another file anyway?',
    );
  });

  it('allows opening file without unsaved changes', () => {
    render(<TextEditor />);

    const openButton = screen.getByRole('button', { name: 'Open' });
    fireEvent.click(openButton);

    expect(global.confirm).not.toHaveBeenCalled();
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

  it('handles file read errors', async () => {
    render(<TextEditor />);

    const fileInput = document.querySelector('input[type="file"]');
    const file = new File([''], 'test.txt', { type: 'text/plain' });

    // Mock FileReader to trigger error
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
      expect(global.alert).toHaveBeenCalledWith(
        expect.stringContaining('Failed to read file'),
      );
    });

    global.FileReader = originalFileReader;
  });

  it('saves file and clears modified state', () => {
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Content to save' } });

    expect(screen.getByText('untitled.txt •')).toBeInTheDocument();

    const saveButton = screen.getByRole('button', { name: 'Save' });
    fireEvent.click(saveButton);

    expect(global.URL.createObjectURL).toHaveBeenCalled();
    expect(global.URL.revokeObjectURL).toHaveBeenCalled();
    expect(screen.queryByText('•')).not.toBeInTheDocument();
  });

  it('prompts confirmation before clearing content', () => {
    global.confirm.mockReturnValue(false);
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Some content' } });

    const clearButton = screen.getByRole('button', { name: 'Clear' });
    fireEvent.click(clearButton);

    expect(global.confirm).toHaveBeenCalledWith(
      'Are you sure you want to clear all content?',
    );
    expect(textarea.value).toBe('Some content');
  });

  it('clears content when confirmed', () => {
    global.confirm.mockReturnValue(true);
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Some content' } });

    const clearButton = screen.getByRole('button', { name: 'Clear' });
    fireEvent.click(clearButton);

    expect(textarea.value).toBe('');
    expect(screen.getByText('untitled.txt •')).toBeInTheDocument(); // Still modified
  });

  it('disables clear button when content is empty', () => {
    render(<TextEditor />);

    const clearButton = screen.getByRole('button', { name: 'Clear' });
    expect(clearButton).toBeDisabled();
  });

  it('handles Ctrl+S keyboard shortcut', () => {
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Content' } });

    fireEvent.keyDown(textarea, { key: 's', ctrlKey: true });

    expect(global.URL.createObjectURL).toHaveBeenCalled();
  });

  it('handles Ctrl+N keyboard shortcut in textarea', () => {
    global.confirm.mockReturnValue(true);
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Content' } });

    fireEvent.keyDown(textarea, { key: 'n', ctrlKey: true });

    expect(global.confirm).toHaveBeenCalled();
  });

  it('handles Ctrl+O keyboard shortcut in textarea', () => {
    global.confirm.mockReturnValue(false);
    render(<TextEditor />);

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Content' } });

    fireEvent.keyDown(textarea, { key: 'o', ctrlKey: true });

    expect(global.confirm).toHaveBeenCalled();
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
    expect(
      screen.getByRole('button', { name: 'Speichern' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leeren' })).toBeDisabled();
    expect(screen.getByPlaceholderText('Tippe los...')).toBeInTheDocument();
    expect(screen.getByText('Zeilen: 1')).toBeInTheDocument();
    expect(screen.getByText('Wörter: 0')).toBeInTheDocument();
    expect(screen.getByText('Zeichen: 0')).toBeInTheDocument();
    expect(screen.getByText('Einfacher Texteditor')).toBeInTheDocument();
  });
});
