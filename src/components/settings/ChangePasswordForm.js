import { useState } from 'react';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';
import { usePalette } from './palette';
import { useAuth } from '@/context/AuthContext';

// Same bounds as the API (src/pages/api/auth/change-password.js).
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 128;

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

// Checks the form before it is sent. Returns { field: message } for every
// problem, so each message can sit under its own field.
export function validatePasswordChange({
  currentPassword,
  newPassword,
  confirmPassword,
}) {
  const errors = {};
  if (!currentPassword) {
    errors.currentPassword = 'Enter your current password.';
  }
  if (newPassword.length < PASSWORD_MIN) {
    errors.newPassword = `Use at least ${PASSWORD_MIN} characters.`;
  } else if (newPassword.length > PASSWORD_MAX) {
    errors.newPassword = `Use at most ${PASSWORD_MAX} characters.`;
  } else if (currentPassword && newPassword === currentPassword) {
    errors.newPassword = 'Choose a password different from the current one.';
  }
  if (!errors.newPassword && confirmPassword !== newPassword) {
    errors.confirmPassword = "Passwords don't match.";
  }
  return errors;
}

function PasswordField({ id, label, value, onChange, error, autoComplete }) {
  const p = usePalette();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          maxLength={PASSWORD_MAX}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full rounded-lg border px-3 py-2 pr-10 outline-none ${p.input} ${
            error ? '!border-red-500' : ''
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-pressed={visible}
          className={`absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 ${p.muted} ${p.focus}`}
        >
          {visible ? (
            <EyeSlashIcon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <EyeIcon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className={`mt-1 text-sm ${p.error}`}>
          {error}
        </p>
      )}
    </div>
  );
}

export default function ChangePasswordForm() {
  const p = usePalette();
  const { user } = useAuth();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ type: 'idle', message: '' });

  if (user?.username === 'local-admin') {
    return (
      <p className={`text-sm ${p.muted}`}>
        You&apos;re signed in as the local admin, which has no password. Sign in
        with a regular account to change its password.
      </p>
    );
  }

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    if (status.type !== 'saving') setStatus({ type: 'idle', message: '' });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = validatePasswordChange(values);
    setErrors(found);
    if (Object.keys(found).length) return;

    setStatus({ type: 'saving', message: '' });
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const fieldErrors = {};
        for (const detail of data.details || []) {
          if (detail.field) fieldErrors[detail.field] = `${detail.message}.`;
        }
        setErrors(fieldErrors);
        let message = '';
        if (res.status === 429) {
          message = 'Too many attempts. Wait a few minutes and try again.';
        } else if (!Object.keys(fieldErrors).length) {
          message = data.error || "Couldn't change your password. Try again.";
        }
        setStatus({ type: 'error', message });
        return;
      }
      setValues(EMPTY);
      setStatus({
        type: 'success',
        message:
          'Password changed. Any other devices signed in to this account have been signed out.',
      });
    } catch (error) {
      setStatus({
        type: 'error',
        message:
          "Couldn't reach the server. Check your connection and try again.",
      });
    }
  };

  const saving = status.type === 'saving';

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-md space-y-3">
      <PasswordField
        id="currentPassword"
        label="Current password"
        value={values.currentPassword}
        onChange={handleChange}
        error={errors.currentPassword}
        autoComplete="current-password"
      />
      <PasswordField
        id="newPassword"
        label="New password"
        value={values.newPassword}
        onChange={handleChange}
        error={errors.newPassword}
        autoComplete="new-password"
      />
      <PasswordField
        id="confirmPassword"
        label="Confirm new password"
        value={values.confirmPassword}
        onChange={handleChange}
        error={errors.confirmPassword}
        autoComplete="new-password"
      />
      <p className={`text-xs ${p.muted}`}>
        {PASSWORD_MIN}-{PASSWORD_MAX} characters. Changing it signs you out on
        your other devices.
      </p>
      {status.message && (
        <p
          role={status.type === 'error' ? 'alert' : 'status'}
          className={`text-sm ${status.type === 'error' ? p.error : p.success}`}
        >
          {status.message}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${p.primary} ${p.focus}`}
      >
        {saving ? 'Changing password...' : 'Change password'}
      </button>
    </form>
  );
}
