import { fireEvent, render, screen } from '@testing-library/react';
import MarkdownApp, { MARKDOWN_STORAGE_KEY } from '@/pages/apps/markdown';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      window: { border: 'border-white' },
      app: {
        bg: 'bg-black',
        text: 'text-white',
        text_subtle: 'text-gray-300',
        toolbar: 'bg-black',
        toolbarButton: 'text-white',
        toolbar_button_active: 'bg-yellow-400 text-black',
        button: 'border text-white',
      },
    },
  }),
}));

describe('MarkdownApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders live markdown preview safely and persists content', () => {
    render(<MarkdownApp />);
    const editor = screen.getByLabelText('Markdown editor');
    fireEvent.change(editor, {
      target: { value: '# Orbit Title\n\nHello **world**' },
    });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Orbit Title' }),
    ).toBeInTheDocument();
    expect(screen.getByText('world').tagName).toBe('STRONG');
    expect(window.localStorage.getItem(MARKDOWN_STORAGE_KEY)).toContain(
      'Orbit Title',
    );
  });

  it('switches between Edit, Split, and Preview modes', () => {
    render(<MarkdownApp />);
    fireEvent.click(screen.getByRole('tab', { name: 'Edit' }));
    expect(screen.queryByLabelText('Markdown preview')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
    expect(screen.queryByLabelText('Markdown editor')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Markdown preview')).toBeInTheDocument();
  });
});
