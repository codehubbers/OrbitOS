import { fireEvent, render, screen } from '@testing-library/react';
import ReaderApp, { READER_STORAGE_KEY } from '@/pages/apps/reader';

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
        toolbar_button_active: 'bg-yellow-400 text-black',
        button: 'border text-white',
        button_subtle_hover: 'hover:bg-gray-800',
        input: 'bg-black text-white border',
      },
    },
  }),
}));

describe('ReaderApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('adds an article, rejects non-https URLs, and toggles bookmark', () => {
    render(<ReaderApp />);
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));

    fireEvent.change(screen.getByLabelText('Article title'), {
      target: { value: 'Release Notes' },
    });
    fireEvent.change(screen.getByLabelText('Article URL'), {
      target: { value: 'javascript:alert(1)' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Article' }));
    expect(screen.getByRole('alert')).toHaveTextContent('https://');

    fireEvent.change(screen.getByLabelText('Article URL'), {
      target: { value: 'https://example.com/release' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Article' }));
    expect(
      screen.getByRole('heading', { name: 'Release Notes' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Bookmark' }));
    const saved = JSON.parse(window.localStorage.getItem(READER_STORAGE_KEY));
    expect(saved.find((a) => a.title === 'Release Notes').bookmarked).toBe(
      true,
    );
  });
});
