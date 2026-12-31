import UserProfile from '@/components/UserProfile';
import { fireEvent, render, screen } from '@testing-library/react';

const mockDate = new Date(2026, 10, 25);
const mockLogout = jest.fn();
const mockLock = jest.fn();
const mockOnClose = jest.fn();
const mockOnEdit = jest.fn();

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

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      username: 'Ada Lovelace',
      email: 'ada@test.com',
      createdAt: mockDate,
    },
    logout: mockLogout,
  }),
}));
jest.mock('@/context/LockContext', () => ({
  useLock: () => ({
    locked: false,
    lock: mockLock,
  }),
}));

describe('UserProfile', () => {
  beforeEach(() => {
    render(<UserProfile onClose={mockOnClose} onAvatarEdit={mockOnEdit} />);
  });

  it('should render correctly', () => {
    // profile + fields
    expect(screen.getByText('User Profile')).toBeInTheDocument();
    expect(screen.getByText('Username:')).toBeInTheDocument();
    expect(screen.getByText('Member since:')).toBeInTheDocument();
    const elements = screen.getAllByText('Ada Lovelace');
    expect(elements).toHaveLength(2);
    expect(screen.getByText('ada@test.com')).toBeInTheDocument();
    expect(
      screen.getByText(mockDate.toLocaleDateString('en')),
    ).toBeInTheDocument();
    const [label, username] = elements;
    expect(label).toBeInTheDocument();
    expect(username).toBeInTheDocument();

    // buttons
    expect(
      screen.getByRole('button', { name: 'Edit avatar' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lock' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Sign Out' }),
    ).toBeInTheDocument();
  });

  it('should disappear after click ✕ button', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(mockOnClose).toHaveBeenCalled();
  });

  it('should show confirmation message before signing out', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));
    expect(
      screen.getByText('Are you sure you want to sign out?'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Yes, Sign Out' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('should show confirmation message before locking screen', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Lock' }));
    expect(
      screen.getByText('Are you sure you want to lock the screen?'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Yes, Lock Screen' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it("doesn't sign out after clicking cancel button", () => {
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it("doesn't lock screen after clicking cancel button", () => {
    fireEvent.click(screen.getByRole('button', { name: 'Lock' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockLock).not.toHaveBeenCalled();
  });

  it('signs out after clicking confirmation button', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Sign Out' }));
    expect(mockLogout).toHaveBeenCalled();
  });

  it('locks screen after clicking confirmation button', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Lock' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Lock Screen' }));
    expect(mockLock).toHaveBeenCalled();
  });

  it('lets user edit his/her avatar', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Edit avatar' }));
    expect(mockOnEdit).toHaveBeenCalled();
  });
});

describe('UserProfile dialog accessibility', () => {
  beforeEach(() => mockOnClose.mockClear());

  it('is a labelled modal dialog that takes focus when it opens', () => {
    render(<UserProfile onClose={mockOnClose} />);
    const dialog = screen.getByRole('dialog', { name: 'User Profile' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape, also from the confirmation step', () => {
    render(<UserProfile onClose={mockOnClose} />);
    const signOut = screen.getByRole('button', { name: 'Sign Out' });
    signOut.focus();
    fireEvent.click(signOut);
    // The clicked button is gone, so focus has to be back on the dialog.
    expect(screen.getByRole('dialog')).toHaveFocus();
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the panel', () => {
    render(<UserProfile onClose={mockOnClose} />);
    const first = screen.getByRole('button', { name: 'Close' });
    const last = screen.getByRole('button', { name: 'Sign Out' });

    // Shift+Tab goes to the end, from the panel itself and the first button.
    fireEvent.keyDown(screen.getByRole('dialog'), {
      key: 'Tab',
      shiftKey: true,
    });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();

    // Anywhere else the browser moves focus by itself.
    last.previousElementSibling.focus();
    expect(fireEvent.keyDown(document.activeElement, { key: 'Tab' })).toBe(
      true,
    );
  });

  it('returns focus to the element that opened it', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const { unmount } = render(<UserProfile onClose={mockOnClose} />);
    expect(opener).not.toHaveFocus();
    unmount();
    expect(opener).toHaveFocus();
    opener.remove();
  });
});

describe('UserProfile translations', () => {
  afterEach(() => {
    mockLocale = 'en';
  });

  it('follows the selected language, including the date', () => {
    mockLocale = 'de';
    render(<UserProfile onClose={mockOnClose} />);
    expect(
      screen.getByRole('dialog', { name: 'Benutzerprofil' }),
    ).toBeInTheDocument();
    expect(screen.getByText('25.11.2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }));
    expect(
      screen.getByText('Möchtest du dich wirklich abmelden?'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Abbrechen' }),
    ).toBeInTheDocument();
  });
});
