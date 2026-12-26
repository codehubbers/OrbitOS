import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    global.fetch = jest.fn();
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

    expect(screen.getByRole('button', { name: 'Unsave' })).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem(READER_STORAGE_KEY));
    expect(saved.find((a) => a.title === 'Release Notes').bookmarked).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Unsave' }));
    expect(
      screen.getByRole('button', { name: 'Bookmark' }),
    ).toBeInTheDocument();
  });

  it('loads live headlines from /api/news when selecting CNN', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        source: { id: 'cnn', name: 'CNN Top Stories' },
        articles: [
          {
            id: 'cnn_1',
            sourceId: 'cnn',
            feed: 'CNN Top Stories',
            title: 'Live CNN Headline',
            summary: 'Breaking story summary.',
            url: 'https://edition.cnn.com/story',
            publishedAt: '2026-12-26',
            read: false,
            bookmarked: false,
          },
        ],
      }),
    });

    render(<ReaderApp />);
    fireEvent.click(screen.getByRole('button', { name: 'CNN' }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/news?source=cnn');
      expect(
        screen.getByRole('heading', { name: 'Live CNN Headline' }),
      ).toBeInTheDocument();
    });
  });
});
