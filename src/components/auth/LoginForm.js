import { useId, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { getThemePresentation } from '@/themes/themePresentation';
import { motion } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';

export default function LoginForm({
  onSuccess,
  onBack,
  onForgotPassword,
  theme,
}) {
  const emailId = useId();
  const passwordId = useId();
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    rememberMe: false,
  });
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { login, loginLocalAdmin } = useAuth();
  const { t } = useI18n();
  const { form } = getThemePresentation(theme.id).auth;

  const validateForm = () => {
    const newErrors = {};

    if (!formData.email) {
      newErrors.email = t('auth.common.emailRequired');
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = t('auth.common.emailInvalid');
    }

    if (!formData.password) {
      newErrors.password = t('auth.common.passwordRequired');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsLoading(true);
    try {
      const result = await login(
        formData.email,
        formData.password,
        formData.rememberMe,
      );
      onSuccess(result);
    } catch (error) {
      setErrors({ submit: error.message });
    } finally {
      setIsLoading(false);
    }
  };

  const handleLocalAdminLogin = async () => {
    setIsLoading(true);
    setErrors({});
    try {
      const result = await loginLocalAdmin();
      onSuccess(result);
    } catch (error) {
      setErrors({ submit: error.message });
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));

    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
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
    '--auth-success': form.successText,
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 100 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -100 }}
      className="w-full max-w-md"
    >
      <div
        className="rounded-3xl border p-8 shadow-2xl backdrop-blur-xl"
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
            {t('auth.login.title')}
          </h2>
          <p className="text-[color:var(--auth-muted)]">
            {t('auth.login.subtitle')}
          </p>
        </div>

        {/** Login Form */}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            {/** Email */}
            <div>
              <label
                htmlFor={emailId}
                className="mb-2 block text-sm font-medium text-[color:var(--auth-label)]"
              >
                {t('auth.common.emailLabel')}
              </label>
              <input
                id={emailId}
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                style={{
                  background: form.fieldBackground,
                  color: form.fieldText,
                }}
                className={inputClass(errors.email && 'error')}
                placeholder={t('auth.common.emailPlaceholder')}
              />
              {errors.email && (
                <motion.p
                  role="alert"
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-2 text-sm text-[color:var(--auth-error)]"
                >
                  {errors.email}
                </motion.p>
              )}
            </div>
            {/** Password */}
            <div className="relative mb-4">
              <label
                htmlFor={passwordId}
                className="mb-2 block text-sm font-medium text-[color:var(--auth-label)]"
              >
                {t('auth.common.passwordLabel')}
              </label>

              {/* Input Wrapper with Icon */}
              <div className="relative">
                <input
                  id={passwordId}
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  style={{
                    background: form.fieldBackground,
                    color: form.fieldText,
                  }}
                  className={`${inputClass(errors.password && 'error')} pe-10`}
                  placeholder={t('auth.login.passwordPlaceholder')}
                />

                {/* Eye Icon */}
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={t(
                    showPassword
                      ? 'auth.common.hidePassword'
                      : 'auth.common.showPassword',
                  )}
                  aria-pressed={showPassword}
                  className="absolute end-4 top-1/2 -translate-y-1/2 cursor-pointer text-[color:var(--auth-muted)] transition-colors hover:text-[color:var(--auth-heading)]"
                >
                  {showPassword ? (
                    <Eye size={18} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <EyeOff size={18} strokeWidth={2} aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Error Message */}
              {errors.password && (
                <motion.p
                  role="alert"
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-2 text-sm text-[color:var(--auth-error)]"
                >
                  {errors.password}
                </motion.p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center">
              <input
                type="checkbox"
                name="rememberMe"
                checked={formData.rememberMe}
                onChange={handleChange}
                className="h-4 w-4 rounded border-[color:var(--auth-field-border)] accent-[color:var(--auth-heading)] focus:ring-2 focus:ring-[color:var(--auth-field-border)]"
                style={{ background: form.fieldBackground }}
              />
              <span className="ms-2 text-sm text-[color:var(--auth-muted)]">
                {t('auth.login.rememberMe')}
              </span>
            </label>
            <button
              type="button"
              onClick={onForgotPassword}
              className="text-sm text-[color:var(--auth-link)] transition-colors hover:text-[color:var(--auth-heading)]"
            >
              {t('auth.login.forgotPassword')}
            </button>
          </div>

          {errors.submit && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-xl border border-[color:var(--auth-error)] p-4"
              style={{ background: form.fieldBackground }}
            >
              <p className="text-sm text-[color:var(--auth-error)]">
                {errors.submit}
              </p>
            </motion.div>
          )}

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
            {isLoading ? (
              <div className="flex items-center justify-center">
                <div className="me-2 h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                {t('auth.login.submitting')}
              </div>
            ) : (
              t('auth.login.submit')
            )}
          </motion.button>
        </form>

        {process.env.NODE_ENV === 'development' &&
          process.env.NEXT_PUBLIC_ENABLE_LOCAL_ADMIN === 'true' && (
            <div className="mt-6 border-t border-[color:var(--auth-card-border)] pt-6 text-center">
              <motion.button
                type="button"
                disabled={isLoading}
                onClick={handleLocalAdminLogin}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full rounded-xl border px-4 py-3 font-semibold transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  background: form.fieldBackground,
                  borderColor: form.successText,
                  color: form.successText,
                }}
              >
                {isLoading
                  ? t('auth.login.submitting')
                  : t('auth.login.localAdmin')}
              </motion.button>
              <p className="mt-2 text-xs text-[color:var(--auth-muted)]">
                {t('auth.login.localAdminNote')}
              </p>
            </div>
          )}
      </div>
    </motion.div>
  );
}
