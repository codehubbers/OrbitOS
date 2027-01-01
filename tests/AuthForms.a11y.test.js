// #240: the auth forms painted their errors without announcing them, and the
// password toggle was a <span onClick>, so neither was reachable by keyboard.
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import LoginForm from '@/components/auth/LoginForm';
import RegisterForm from '@/components/auth/RegisterForm';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';

const mockAuth = {
  login: jest.fn(),
  loginLocalAdmin: jest.fn(),
  register: jest.fn(),
};

jest.mock('@/context/AuthContext', () => ({ useAuth: () => mockAuth }));

// The forms translate with useI18n; the real provider isn't needed here.
jest.mock('@/context/I18nContext', () =>
  require('./helpers/mockI18n').createI18nMock(),
);

// The forms read their colours from the active theme since #222.
const THEME = { id: 'dark' };

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

const renderLogin = () =>
  render(<LoginForm onSuccess={jest.fn()} onBack={jest.fn()} theme={THEME} />);

const renderRegister = () =>
  render(
    <RegisterForm onSuccess={jest.fn()} onBack={jest.fn()} theme={THEME} />,
  );

const typeIn = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const click = (name) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  mockAuth.login = jest.fn().mockResolvedValue({ ok: true });
  mockAuth.register = jest.fn().mockResolvedValue({ ok: true });
  global.fetch = jest.fn();
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('LoginForm announcements', () => {
  it('announces every validation error as an alert', async () => {
    renderLogin();
    click('Sign In');

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.map((el) => el.textContent)).toEqual(
      expect.arrayContaining(['Email is required', 'Password is required']),
    );
  });

  it('announces a rejected sign-in', async () => {
    mockAuth.login = jest
      .fn()
      .mockRejectedValue(new Error('Invalid email or password'));
    renderLogin();
    typeIn('Email Address', 'ada@example.com');
    typeIn('Password', 'wrong-password');
    click('Sign In');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid email or password',
    );
  });
});

describe('LoginForm password toggle', () => {
  it('is a button in the keyboard path, between the field and the next control', () => {
    const { container } = renderLogin();
    const toggle = screen.getByRole('button', { name: 'Show password' });

    const path = Array.from(container.querySelectorAll(FOCUSABLE));
    expect(path).toContain(toggle);
    expect(path.indexOf(toggle)).toBeGreaterThan(
      path.indexOf(screen.getByLabelText('Password')),
    );
    expect(path.indexOf(toggle)).toBeLessThan(
      path.indexOf(screen.getByLabelText('Remember me')),
    );
  });

  it('exposes its state and reveals the password without submitting', async () => {
    renderLogin();
    typeIn('Email Address', 'ada@example.com');
    typeIn('Password', 'hunter2');

    const toggle = screen.getByRole('button', { name: 'Show password' });
    expect(toggle).toHaveAttribute('type', 'button');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    click('Show password');

    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
    expect(
      screen.getByRole('button', { name: 'Hide password' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(mockAuth.login).not.toHaveBeenCalled();
  });
});

describe('RegisterForm announcements', () => {
  it('announces an available username as status, not as an error', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({ json: async () => ({ available: true }) });
    renderRegister();
    typeIn('Username', 'ada');

    const status = await screen.findByRole('status', {}, { timeout: 2500 });
    expect(status).toHaveTextContent('Username is available');
    expect(status).not.toHaveAttribute('role', 'alert');
  });

  it('announces a taken username as an alert when the form is submitted', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({ json: async () => ({ available: false }) });
    renderRegister();
    typeIn('Username', 'ada');

    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/check-username/ada'),
    );
    await act(async () => {
      await Promise.resolve();
    });

    click('Create Account');
    const taken = screen.getByText('Username is already taken');
    expect(taken).toHaveAttribute('role', 'alert');
  });

  it('announces the submit error and exposes its toggle as a button', async () => {
    mockAuth.register = jest
      .fn()
      .mockRejectedValue(new Error('Username is already taken'));
    renderRegister();
    typeIn('Username', 'ada');
    typeIn('Email Address', 'ada@example.com');
    typeIn('Password', 'hunter22');
    typeIn('Confirm Password', 'hunter22');
    fireEvent.click(screen.getByRole('checkbox'));
    click('Create Account');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Username is already taken',
    );
    expect(
      screen.getByRole('button', { name: 'Show password' }),
    ).toHaveAttribute('type', 'button');
  });
});

describe('RegisterForm username check', () => {
  const TAKEN = 'Username is already taken';
  const reply = (available) => ({
    ok: true,
    json: async () => ({ available }),
  });
  const wait = () => act(async () => jest.advanceTimersByTimeAsync(500));

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('forgets the answer as soon as the name changes', async () => {
    global.fetch.mockResolvedValue(reply(false));
    renderRegister();
    typeIn('Username', 'taken');
    await wait();
    click('Create Account');
    expect(screen.getByText(TAKEN)).toBeInTheDocument();

    typeIn('Username', 'free-name');
    click('Create Account');
    expect(screen.queryByText(TAKEN)).toBeNull();
  });

  it('ignores a late reply about the previous name', async () => {
    let answerFirst;
    global.fetch
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValue(reply(true));
    renderRegister();
    typeIn('Username', 'taken');
    await wait();
    typeIn('Username', 'free-name');
    await wait();
    await act(async () => answerFirst(reply(false)));
    click('Create Account');
    expect(screen.queryByText(TAKEN)).toBeNull();
  });

  it('sends the name as one path segment', async () => {
    global.fetch.mockResolvedValue({ ok: false, json: async () => ({}) });
    renderRegister();
    typeIn('Username', 'a/b?c');
    await wait();
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/check-username/a%2Fb%3Fc',
    );
  });
});

describe('Forgot password', () => {
  const renderForgot = (props = {}) =>
    render(<ForgotPasswordForm onBack={jest.fn()} theme={THEME} {...props} />);

  const okJson = (data = {}) => ({ ok: true, json: async () => data });

  it('wires the login button to the forgot-password step', () => {
    const onForgotPassword = jest.fn();
    render(
      <LoginForm
        onSuccess={jest.fn()}
        onBack={jest.fn()}
        onForgotPassword={onForgotPassword}
        theme={THEME}
      />,
    );
    click('Forgot password?');
    expect(onForgotPassword).toHaveBeenCalledTimes(1);
  });

  it('asks for the registered email and announces what happens next', async () => {
    global.fetch.mockResolvedValue(okJson({ message: 'ok' }));
    renderForgot();
    typeIn('Email Address', 'ada@example.com');
    click('Send reset code');

    expect(await screen.findByLabelText('Reset code')).toBeTruthy();
    expect(screen.getByRole('status')).toHaveTextContent('code has been sent');
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/forgot-password',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('requires an email before asking for a code', async () => {
    global.fetch.mockResolvedValue(okJson());
    renderForgot();
    click('Send reset code');

    expect(await screen.findByText('Email is required')).toBeTruthy();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('shows and pre-fills the development code when the API returns one', async () => {
    const devCode = 'd'.repeat(64);
    global.fetch.mockResolvedValue(okJson({ devResetToken: devCode }));
    renderForgot();
    typeIn('Email Address', 'ada@example.com');
    click('Send reset code');

    const tokenInput = await screen.findByLabelText('Reset code');
    expect(tokenInput.value).toBe(devCode);
    expect(screen.getByRole('status')).toHaveTextContent(devCode);
  });

  it('starts on the reset step when the emailed link carried a code', () => {
    renderForgot({ initialToken: 'e'.repeat(64) });
    expect(screen.getByLabelText('Reset code').value).toBe('e'.repeat(64));
    expect(screen.getByLabelText('New password')).toBeTruthy();
  });

  it('announces mismatched new passwords without calling the API', async () => {
    renderForgot({ initialToken: 'e'.repeat(64) });
    typeIn('New password', 'brand-new-pass');
    typeIn('Confirm Password', 'different-pass');
    click('Reset password');

    expect(await screen.findByText('Passwords do not match')).toBeTruthy();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('resets the password and points back to sign in', async () => {
    global.fetch.mockResolvedValue(okJson({ message: 'reset' }));
    renderForgot({ initialToken: 'e'.repeat(64) });
    typeIn('New password', 'brand-new-pass');
    typeIn('Confirm Password', 'brand-new-pass');
    click('Reset password');

    expect(
      await screen.findByText(/Your password has been reset/),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Back to sign in' }),
    ).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/reset-password',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('announces a rejected reset code', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      json: async () => ({
        error: 'This reset link is invalid or has expired',
      }),
    });
    renderForgot({ initialToken: 'e'.repeat(64) });
    typeIn('New password', 'brand-new-pass');
    typeIn('Confirm Password', 'brand-new-pass');
    click('Reset password');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'invalid or has expired',
    );
  });
});
