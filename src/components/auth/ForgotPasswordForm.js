import { useId, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import { getThemePresentation } from '@/themes/themePresentation';
import { motion } from 'framer-motion';

// Same bound as the API (src/pages/api/auth/reset-password.js).
const MIN_PASSWORD_LENGTH = 6;

/**
 * Forgot password (#318 follow-up): ask for a reset code by email, then
 * set a new password with it. The login screen's "Forgot password?"
 * button used to do nothing. In development the API hands the code back
 * (there is no mailbox to read), so it is shown here and pre-filled.
 */
export default function ForgotPasswordForm({
  onBack,
  theme,
  initialToken = '',
}) {
  const formId = useId();
  const [step, setStep] = useState(initialToken ? 'reset' : 'request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [devCode, setDevCode] = useState('');
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);

  const { t } = useI18n();
  const { form } = getThemePresentation(theme.id).auth;

  const handleChange = (setter) => (e) => {
    setter(e.target.value);
    const name = e.target.name;
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleRequestCode = async (e) => {
    e.preventDefault();
    const newErrors = {};
    if (!email) {
      newErrors.email = t('auth.common.emailRequired');
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = t('auth.common.emailInvalid');
    }
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t('auth.forgotPassword.requestFailed'));
      }
      // Development only: no mailbox configured, so the API returns the
      // code for the developer to try the flow end to end.
      if (data.devResetToken) {
        setDevCode(data.devResetToken);
        setToken(data.devResetToken);
      }
      setStep('reset');
    } catch (error) {
      setErrors({ submit: error.message });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    const newErrors = {};
    if (!token.trim()) {
      newErrors.token = t('auth.forgotPassword.tokenRequired');
    }
    if (!newPassword) {
      newErrors.newPassword = t('auth.common.passwordRequired');
    } else if (newPassword.length < MIN_PASSWORD_LENGTH) {
      newErrors.newPassword = t('auth.register.passwordTooShort', {
        min: MIN_PASSWORD_LENGTH,
      });
    }
    if (newPassword !== confirmPassword) {
      newErrors.confirmPassword = t('auth.register.passwordsMismatch');
    }
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim(), newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t('auth.forgotPassword.resetFailed'));
      }
      setStep('done');
    } catch (error) {
      setErrors({ submit: error.message });
    } finally {
      setIsLoading(false);
    }
  };

  // Back to the email step with a clean slate, for an expired or
  // mistyped code: the old code is dropped, never retried.
  const handleSendNewCode = () => {
    setStep('request');
    setToken('');
    setNewPassword('');
    setConfirmPassword('');
    setDevCode('');
    setErrors({});
  };

  // One border state per field, so two states can never compete in the
  // compiled stylesheet: 'error' | 'success' | 'neutral'.
  const inputClass = (state = 'neutral') =>
    `w-full rounded-xl border px-4 py-3 backdrop-blur-sm transition-all placeholder:text-[color:var(--auth-placeholder)] focus:border-transparent focus:outline-none focus:ring-2 focus:ring-[color:var(--auth-field-border)] ${
      state === 'success'
        ? 'border-[color:var(--auth-success)]'
        : state === 'error'
          ? 'border-[color:var(--auth-error)]'
          : 'border-[color:var(--auth-field-border)]'
    }`;

  // One place publishes every token the card paints with, so hover, focus and
  // ::placeholder states reach the same values the inline styles do.
  const surface = {
    background: form.cardBackground,
    borderColor: form.cardBorder,
    color: form.fieldText,
    '--auth-card-border': form.cardBorder,
    '--auth-card-surface': form.fieldBackground,
    '--auth-field-border': form.fieldBorder,
    '--auth-heading': form.headingText,
    '--auth-label': form.labelText,
    '--auth-muted': form.mutedText,
    '--auth-placeholder': form.placeholderText,
    '--auth-link': form.linkText,
    '--auth-error': form.errorText,
    '--auth-warning': form.warningText,
    '--auth-success': form.successText,
  };

  const fieldError = (name) =>
    errors[name] ? (
      <motion.p
        role="alert"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-1 text-sm text-[color:var(--auth-error)]"
      >
        {errors[name]}
      </motion.p>
    ) : null;

  const submitError = errors.submit ? (
    <motion.div
      role="alert"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="rounded-xl border border-[color:var(--auth-error)] p-4"
      style={{ background: form.fieldBackground }}
    >
      <p className="text-sm text-[color:var(--auth-error)]">{errors.submit}</p>
    </motion.div>
  ) : null;

  const submitButton = (label, submittingLabel) => (
    <motion.button
      type="submit"
      disabled={isLoading}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="w-full rounded-xl px-4 py-3 font-semibold shadow-lg transition-all duration-300 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
      style={{
        background: form.submitBackground,
        color: form.submitForeground,
      }}
    >
      {isLoading ? submittingLabel : label}
    </motion.button>
  );

  return (
    <motion.div
      initial={{ opacity: 0, x: 100 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -100 }}
      className="w-full max-w-md"
    >
      <div
        className="max-h-[90vh] overflow-y-auto rounded-3xl border p-8 shadow-2xl backdrop-blur-xl scrollbar-hide"
        style={surface}
      >
        <div className="mb-8 text-center">
          <button
            onClick={onBack}
            className="absolute start-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--auth-field-border)] bg-[color:var(--auth-card-surface)] text-[color:var(--auth-heading)] transition hover:brightness-125 rtl:rotate-180"
          >
            ←
          </button>
          <h2 className="mb-2 text-3xl font-bold text-[color:var(--auth-heading)]">
            {t('auth.forgotPassword.title')}
          </h2>
          <p className="text-[color:var(--auth-muted)]">
            {t(
              step === 'request'
                ? 'auth.forgotPassword.requestSubtitle'
                : 'auth.forgotPassword.resetSubtitle',
            )}
          </p>
        </div>

        {step === 'done' ? (
          <div className="space-y-4">
            <motion.div
              role="status"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-xl border border-[color:var(--auth-success)] p-4"
              style={{ background: form.fieldBackground }}
            >
              <p className="text-sm text-[color:var(--auth-success)]">
                {t('auth.forgotPassword.success')}
              </p>
            </motion.div>
            <button
              type="button"
              onClick={onBack}
              className="w-full rounded-xl px-4 py-3 font-semibold shadow-lg transition-all duration-300 hover:brightness-110"
              style={{
                background: form.submitBackground,
                color: form.submitForeground,
              }}
            >
              {t('auth.forgotPassword.backToLogin')}
            </button>
          </div>
        ) : step === 'request' ? (
          <form onSubmit={handleRequestCode} className="space-y-4">
            <div>
              <label
                htmlFor={`${formId}-email`}
                className="mb-2 block text-sm font-medium text-[color:var(--auth-label)]"
              >
                {t('auth.common.emailLabel')}
              </label>
              <input
                id={`${formId}-email`}
                type="email"
                name="email"
                value={email}
                onChange={handleChange(setEmail)}
                style={{
                  background: form.fieldBackground,
                  color: form.fieldText,
                }}
                className={inputClass(errors.email && 'error')}
                placeholder={t('auth.common.emailPlaceholder')}
              />
              {fieldError('email')}
            </div>

            {submitError}

            {submitButton(
              t('auth.forgotPassword.sendCode'),
              t('auth.forgotPassword.sending'),
            )}
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <motion.div
              role="status"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-xl border border-[color:var(--auth-success)] p-4"
              style={{ background: form.fieldBackground }}
            >
              <p className="text-sm text-[color:var(--auth-success)]">
                {t('auth.forgotPassword.sent')}
              </p>
              {devCode && (
                <p className="mt-2 text-sm text-[color:var(--auth-muted)]">
                  {t('auth.forgotPassword.devCode')}{' '}
                  <code className="break-all">{devCode}</code>
                </p>
              )}
            </motion.div>

            <div>
              <label
                htmlFor={`${formId}-token`}
                className="mb-2 block text-sm font-medium text-[color:var(--auth-label)]"
              >
                {t('auth.forgotPassword.tokenLabel')}
              </label>
              <input
                id={`${formId}-token`}
                type="text"
                name="token"
                value={token}
                onChange={handleChange(setToken)}
                style={{
                  background: form.fieldBackground,
                  color: form.fieldText,
                }}
                className={inputClass(errors.token && 'error')}
                placeholder={t('auth.forgotPassword.tokenPlaceholder')}
              />
              {fieldError('token')}
            </div>

            <div>
              <label
                htmlFor={`${formId}-new-password`}
                className="mb-2 block text-sm font-medium text-[color:var(--auth-label)]"
              >
                {t('auth.forgotPassword.newPasswordLabel')}
              </label>
              <input
                id={`${formId}-new-password`}
                type="password"
                name="newPassword"
                value={newPassword}
                onChange={handleChange(setNewPassword)}
                style={{
                  background: form.fieldBackground,
                  color: form.fieldText,
                }}
                className={inputClass(errors.newPassword && 'error')}
                placeholder={t('auth.register.passwordPlaceholder')}
              />
              {fieldError('newPassword')}
            </div>

            <div>
              <label
                htmlFor={`${formId}-confirm-password`}
                className="mb-2 block text-sm font-medium text-[color:var(--auth-label)]"
              >
                {t('auth.register.confirmPasswordLabel')}
              </label>
              <input
                id={`${formId}-confirm-password`}
                type="password"
                name="confirmPassword"
                value={confirmPassword}
                onChange={handleChange(setConfirmPassword)}
                style={{
                  background: form.fieldBackground,
                  color: form.fieldText,
                }}
                className={inputClass(errors.confirmPassword && 'error')}
                placeholder={t('auth.register.confirmPasswordPlaceholder')}
              />
              {fieldError('confirmPassword')}
            </div>

            {submitError}

            {submitButton(
              t('auth.forgotPassword.resetPassword'),
              t('auth.forgotPassword.resetting'),
            )}

            <button
              type="button"
              onClick={handleSendNewCode}
              className="w-full text-sm text-[color:var(--auth-link)] transition-colors hover:text-[color:var(--auth-heading)]"
            >
              {t('auth.forgotPassword.sendNewCode')}
            </button>
          </form>
        )}
      </div>
    </motion.div>
  );
}
