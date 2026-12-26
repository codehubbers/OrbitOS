import { fireEvent, render, screen } from '@testing-library/react';
import StickyNotesApp, {
  STICKY_NOTES_STORAGE_KEY,
} from '@/pages/apps/stickynotes';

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
        input: 'bg-black text-white border',
      },
    },
  }),
}));

describe('StickyNotesApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('creates, edits, pins, filters, and deletes sticky notes', () => {
    render(<StickyNotesApp />);
    expect(screen.getByText(/No sticky notes yet/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '+ New Note' }));
    fireEvent.change(screen.getByLabelText('Note title'), {
      target: { value: 'Sprint ideas' },
    });
    fireEvent.change(screen.getByLabelText('Note body'), {
      target: { value: 'Add keyboard shortcuts' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pin note' }));

    const saved = JSON.parse(
      window.localStorage.getItem(STICKY_NOTES_STORAGE_KEY),
    );
    expect(saved).toHaveLength(1);
    expect(saved[0].title).toBe('Sprint ideas');
    expect(saved[0].pinned).toBe(true);

    fireEvent.change(screen.getByLabelText('Search sticky notes'), {
      target: { value: 'no-match' },
    });
    expect(screen.queryByDisplayValue('Sprint ideas')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search sticky notes'), {
      target: { value: 'Sprint' },
    });
    expect(screen.getByDisplayValue('Sprint ideas')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(
      JSON.parse(window.localStorage.getItem(STICKY_NOTES_STORAGE_KEY)),
    ).toHaveLength(0);
  });
});
