import { act, render, screen } from '@testing-library/react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { fetchSession } from '@/lib/session';

jest.mock('@/lib/session', () => ({
  fetchSession: jest.fn(),
  clearSessionCache: jest.fn(),
}));

function Probe() {
  const { user, logout } = useAuth();
  return (
    <>
      <output>{user?.id || 'signed out'}</output>
      <button type="button" onClick={logout}>
        Log out
      </button>
    </>
  );
}

const ownKey = 'orbitos:notification-history:alice';
const otherKey = 'orbitos:notification-history:bob';
const originalFetch = global.fetch;

beforeEach(() => {
  localStorage.clear();
  fetchSession.mockResolvedValue({ ok: true, user: { id: 'alice' } });
  global.fetch = jest.fn().mockResolvedValue({ ok: true });
  localStorage.setItem(ownKey, '[{"message":"Private Alice"}]');
  localStorage.setItem(otherKey, '[{"message":"Private Bob"}]');
});

afterEach(() => {
  localStorage.clear();
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

test.each([true, false])(
  'logout removes only current account history (network succeeds: %s)',
  async (success) => {
    if (!success) {
      global.fetch.mockRejectedValue(new Error('Offline'));
      jest.spyOn(console, 'error').mockImplementation(() => {});
    }

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText('alice');
    await act(async () => {
      screen.getByRole('button', { name: 'Log out' }).click();
    });
    expect(screen.getByText('signed out')).toBeInTheDocument();
    expect(localStorage.getItem(ownKey)).toBeNull();
    expect(localStorage.getItem(otherKey)).toBe('[{"message":"Private Bob"}]');
  },
);
