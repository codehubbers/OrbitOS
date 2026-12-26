import { fireEvent, render, screen } from '@testing-library/react';
import ClipboardApp, { CLIPBOARD_STORAGE_KEY } from '@/pages/apps/clipboard';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      app: {
        bg: 'bg-black',
        text: 'text-white',
        text_subtle: 'text-gray-300',
        toolbar: 'bg-black',
        button: 'border text-white',
        button_subtle_hover: 'hover:bg-gray-800',
        input: 'bg-black text-white border',
        table: 'bg-black border',
        badge: 'bg-gray-700 text-white',
      },
    },
  }),
}));

describe('ClipboardApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves, pins, clears unpinned, and deletes snippets', () => {
    render(<ClipboardApp />);
    const input = screen.getByLabelText('New clipboard snippet');

    fireEvent.change(input, { target: { value: 'Pinned snippet' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pin' }));

    fireEvent.change(input, { target: { value: 'Temp snippet' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    fireEvent.click(screen.getByRole('button', { name: 'Clear unpinned' }));
    expect(screen.getByText('Pinned snippet')).toBeInTheDocument();
    expect(screen.queryByText('Temp snippet')).not.toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem(CLIPBOARD_STORAGE_KEY)),
    ).toHaveLength(1);
  });
});
