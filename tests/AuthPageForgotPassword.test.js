// An expired reset link must not trap the user: Back from the reset
// step clears the code from the URL, and "Forgot password?" afterwards
// opens the email step again — with a way to request a fresh code.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Auth from '@/pages/auth';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';

const mockAuth = {
  login: jest.fn(),
  loginLocalAdmin: jest.fn(),
  register: jest.fn(),
};

let mockRouterQuery = {};

jest.mock('@/context/AuthContext', () => ({ useAuth: () => mockAuth }));

jest.mock('@/context/I18nContext', () =>
  require('./helpers/mockI18n').createI18nMock(),
);

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: { id: 'dark' }, switchTheme: jest.fn() }),
}));

jest.mock('next/router', () => ({
  useRouter: () => ({
    query: mockRouterQuery,
    replace: jest.fn(async () => {}),
    push: jest.fn(),
  }),
}));

const THEME = { id: 'dark' };
const DEAD_CODE = 'e'.repeat(64);

beforeEach(() => {
  mockAuth.login = jest.fn().mockResolvedValue({ ok: true });
  mockAuth.register = jest.fn().mockResolvedValue({ ok: true });
  mockRouterQuery = {};
  global.fetch = jest.fn();
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('/auth with an expired reset link', () => {
  it('Back clears the dead code, and Forgot password? starts over at the email step', async () => {
    mockRouterQuery = { resetToken: DEAD_CODE };
    render(<Auth />);

    // The emailed link lands straight on the reset step, code filled in.
    const tokenInput = await screen.findByLabelText('Reset code');
    expect(tokenInput.value).toBe(DEAD_CODE);

    // Back to sign-in...
    fireEvent.click(screen.getByRole('button', { name: '←' }));
    const forgot = await screen.findByRole('button', {
      name: 'Forgot password?',
    });

    // ...then "Forgot password?" again: the email step, not the dead
    // reset step.
    fireEvent.click(forgot);
    expect(await screen.findByLabelText('Email Address')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByLabelText('Reset code')).toBeNull(),
    );
  });
});

describe('ForgotPasswordForm reset step', () => {
  it('offers a fresh code instead of retrying the dead one', async () => {
    render(
      <ForgotPasswordForm
        onBack={jest.fn()}
        theme={THEME}
        initialToken={DEAD_CODE}
      />,
    );
    expect(screen.getByLabelText('Reset code').value).toBe(DEAD_CODE);

    fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }));

    expect(await screen.findByLabelText('Email Address')).toBeTruthy();
    await waitFor(() =>
      expect(screen.queryByLabelText('Reset code')).toBeNull(),
    );
  });
});
