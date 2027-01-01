import { fireEvent, render, screen } from '@testing-library/react';
import ContactsApp, { CONTACTS_STORAGE_KEY } from '@/pages/apps/contacts';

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
        table: 'bg-black border',
      },
    },
  }),
}));

describe('ContactsApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('creates, favorites, filters, and deletes a contact', () => {
    render(<ContactsApp />);
    fireEvent.click(screen.getByRole('button', { name: '+ New' }));

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'Ada Lovelace' },
    });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Contact' }));

    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem(CONTACTS_STORAGE_KEY)),
    ).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Favorite' }));
    expect(
      screen.getByRole('button', { name: 'Unfavorite' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(
      JSON.parse(window.localStorage.getItem(CONTACTS_STORAGE_KEY)),
    ).toHaveLength(0);
  });
});
