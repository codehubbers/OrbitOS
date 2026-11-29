// #142: the Change password form in Settings > Account.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ChangePasswordForm, {
  validatePasswordChange,
} from '@/components/settings/ChangePasswordForm';

let mockUser = { username: 'ada' };

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));
jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: { app: { input: '', button: '', text_subtle: '' } },
  }),
}));

const fill = (current, next, confirm = next) => {
  fireEvent.change(screen.getByLabelText('Current password'), {
    target: { value: current },
  });
  fireEvent.change(screen.getByLabelText('New password'), {
    target: { value: next },
  });
  fireEvent.change(screen.getByLabelText('Confirm new password'), {
    target: { value: confirm },
  });
};

const submit = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));

const reply = (status, body) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  mockUser = { username: 'ada' };
  global.fetch = jest.fn();
});

describe('validatePasswordChange', () => {
  it('accepts a valid change', () => {
    expect(
      validatePasswordChange({
        currentPassword: 'old-pass',
        newPassword: 'new-pass',
        confirmPassword: 'new-pass',
      }),
    ).toEqual({});
  });

  it('flags every problem on its own field', () => {
    expect(
      validatePasswordChange({
        currentPassword: '',
        newPassword: '123',
        confirmPassword: '',
      }),
    ).toEqual({
      currentPassword: 'Enter your current password.',
      newPassword: 'Use at least 6 characters.',
    });
    expect(
      validatePasswordChange({
        currentPassword: 'same-pass',
        newPassword: 'same-pass',
        confirmPassword: 'same-pass',
      }).newPassword,
    ).toMatch(/different/);
    expect(
      validatePasswordChange({
        currentPassword: 'old-pass',
        newPassword: 'new-pass',
        confirmPassword: 'new-pas',
      }),
    ).toEqual({ confirmPassword: "Passwords don't match." });
  });
});

describe('ChangePasswordForm', () => {
  it("doesn't send the request when the passwords don't match", () => {
    render(<ChangePasswordForm />);
    fill('old-pass', 'new-pass', 'other-pass');
    submit();

    expect(screen.getByText("Passwords don't match.")).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm new password')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('sends only the current and new password, then clears the form', async () => {
    global.fetch.mockReturnValueOnce(
      reply(200, { message: 'Password changed' }),
    );
    render(<ChangePasswordForm />);
    fill('old-pass', 'new-pass');
    submit();

    expect(
      await screen.findByText(/Password changed\. Any other devices/),
    ).toBeInTheDocument();
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('/api/auth/change-password');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      currentPassword: 'old-pass',
      newPassword: 'new-pass',
    });
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
  });

  it('shows a wrong current password under that field', async () => {
    global.fetch.mockReturnValueOnce(
      reply(400, {
        error: 'Current password is incorrect',
        details: [
          {
            field: 'currentPassword',
            message: 'Current password is incorrect',
          },
        ],
      }),
    );
    render(<ChangePasswordForm />);
    fill('wrong-pass', 'new-pass');
    submit();

    expect(
      await screen.findByText('Current password is incorrect.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    // The typed values stay so the user can fix the one field.
    expect(screen.getByLabelText('New password')).toHaveValue('new-pass');
  });

  it('explains the rate limit', async () => {
    global.fetch.mockReturnValueOnce(reply(429, { error: 'Too many' }));
    render(<ChangePasswordForm />);
    fill('old-pass', 'new-pass');
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Wait a few minutes and try again.',
    );
  });

  it('handles the server being unreachable', async () => {
    global.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(<ChangePasswordForm />);
    fill('old-pass', 'new-pass');
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't reach the server",
    );
  });

  it('disables the button while saving', async () => {
    let finish;
    global.fetch.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<ChangePasswordForm />);
    fill('old-pass', 'new-pass');
    submit();

    expect(
      screen.getByRole('button', { name: 'Changing password...' }),
    ).toBeDisabled();
    finish({ ok: true, status: 200, json: async () => ({}) });
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Change password' }),
      ).toBeEnabled(),
    );
  });

  it('shows a note instead of the form for the local admin', () => {
    mockUser = { username: 'local-admin' };
    render(<ChangePasswordForm />);
    expect(screen.getByText(/local admin, which has no password/)).toBeTruthy();
    expect(screen.queryByLabelText('Current password')).toBeNull();
  });
});
