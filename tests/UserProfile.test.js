import UserProfile from '@/components/UserProfile';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@/context/ThemeContext';

const mockLogout = jest.fn();
const mockLock = jest.fn();
const mockOnClose = jest.fn();
const mockOnEdit = jest.fn();

// TODO: test edit functionality.

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      username: 'Ada Lovelace',
      email: 'ada@test.com',
      createdAt: new Date(2026, 10, 25),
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
    render(
      <ThemeProvider>
        <UserProfile onClose={mockOnClose} onAvatarEdit={mockOnEdit} />
      </ThemeProvider>,
    );
  });

  it('should render correctly', () => {
    // profile + fields
    expect(screen.getByText('User Profile')).toBeInTheDocument();
    expect(screen.getByText('Username:')).toBeInTheDocument();
    expect(screen.getByText('Member since:')).toBeInTheDocument();
    const elements = screen.getAllByText('Ada Lovelace');
    expect(elements).toHaveLength(2);
    expect(screen.getByText('ada@test.com')).toBeInTheDocument();
    expect(screen.getByText('25/11/2026')).toBeInTheDocument();
    const [label, username] = elements;
    expect(label).toBeInTheDocument();
    expect(username).toBeInTheDocument();

    // buttons
    expect(screen.getByRole('button', { name: '✏️' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '✕' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lock' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Sign Out' }),
    ).toBeInTheDocument();
  });

  it('should disappear after click ✕ button', () => {
    fireEvent.click(screen.getByRole('button', { name: '✕' }));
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
    expect(screen.getByRole('button', { name: 'Cancel' }));
  });

  it('should show confirmation message before locking screen', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Lock' }));
    expect(
      screen.getByText('Are you sure you want to lock screen?'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Yes, Lock Screen' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' }));
  });

  it("doesn't signs out after clicking cancel button", () => {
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
    fireEvent.click(screen.getByRole('button', { name: '✏️' }));
    expect(mockOnEdit).toHaveBeenCalled();
  });
});
