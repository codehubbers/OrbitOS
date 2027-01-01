import { useState, useEffect, useId } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { getThemePresentation } from '@/themes/themePresentation';
import { motion } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';

const MIN_USERNAME_LENGTH = 3;
const MIN_PASSWORD_LENGTH = 6;
const TERMS_LINK_CLASS =
  'text-[color:var(--auth-link)] underline hover:text-[color:var(--auth-heading)]';
// Placeholder name in the translated sentence -> key of the text shown as its
// link. The regex is built from this table so the two can't drift apart.
const TERMS_LINK_LABEL_KEYS = {
  terms: 'auth.register.termsOfService',
  privacy: 'auth.register.privacyPolicy',
};
const TERMS_LINK_PATTERN = new RegExp(
  `\\{\\{(${Object.keys(TERMS_LINK_LABEL_KEYS).join('|')})\\}\\}`,
);

function TermsLink({ children }) {
  return (
    <button type="button" className={TERMS_LINK_CLASS}>
      {children}
    </button>
  );
}

export default function RegisterForm({ onSuccess, onBack, theme }) {
  const formId = useId();
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    displayName: '',
    acceptTerms: false,
  });
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState(null);
  const [passwordStrength, setPasswordStrength] = useState(0);
  const [showPassword, setShowPassword] = useState(false);

  const { register } = useAuth();
  const { t } = useI18n();
  const { form } = getThemePresentation(theme.id).auth;

  const checkPasswordStrength = (password) => {
    let strength = 0;
    if (password.length >= 8) strength++;
    if (/[a-z]/.test(password)) strength++;
    if (/[A-Z]/.test(password)) strength++;
    if (/[0-9]/.test(password)) strength++;
    if (/[^A-Za-z0-9]/.test(password)) strength++;
    return strength;
  };

  const { username } = formData;

  useEffect(() => {
    // The last answer was about another name.
    setUsernameAvailable(null);
    if (username.length < MIN_USERNAME_LENGTH) return undefined;

    let current = true;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/auth/check-username/${encodeURIComponent(username)}`,
        );
        const data = await response.json();
        // Replies can arrive after the name was changed again.
        if (current) setUsernameAvailable(data.available);
      } catch (error) {
        console.error('Error checking username:', error);
      }
    }, 500);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [username]);

  useEffect(() => {
    setPasswordStrength(checkPasswordStrength(formData.password));
  }, [formData.password]);

  const validateForm = () => {
    const newErrors = {};

    if (!formData.username) {
      newErrors.username = t('auth.register.usernameRequired');
    } else if (formData.username.length < MIN_USERNAME_LENGTH) {
      newErrors.username = t('auth.register.usernameTooShort', {
        min: MIN_USERNAME_LENGTH,
      });
    } else if (usernameAvailable === false) {
      newErrors.username = t('auth.register.usernameTaken');
    }

    if (!formData.email) {
      newErrors.email = t('auth.common.emailRequired');
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = t('auth.common.emailInvalid');
    }

    if (!formData.password) {
      newErrors.password = t('auth.common.passwordRequired');
    } else if (formData.password.length < MIN_PASSWORD_LENGTH) {
      newErrors.password = t('auth.register.passwordTooShort', {
        min: MIN_PASSWORD_LENGTH,
      });
    }

    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = t('auth.register.passwordsMismatch');
    }

    if (!formData.acceptTerms) {
      newErrors.acceptTerms = t('auth.register.termsRequired');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsLoading(true);
    try {
      const result = await register({
        username: formData.username,
        email: formData.email,
        password: formData.password,
        displayName: formData.displayName || formData.username,
      });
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

  // Validation wins over availability; an unavailable name keeps the error
  // border, matching main's four-way feedback.
  const usernameState = errors.username
    ? 'error'
    : usernameAvailable === true
      ? 'success'
      : usernameAvailable === false
        ? 'error'
        : 'neutral';

  const strengthVar =
    passwordStrength <= 2
      ? 'var(--auth-error)'
      : passwordStrength <= 3
        ? 'var(--auth-warning)'
        : 'var(--auth-success)';

  const getStrengthText = () => {
    if (passwordStrength <= 2) return t('auth.register.strengthWeak');
    if (passwordStrength <= 3) return t('auth.register.strengthMedium');
    return t('auth.register.strengthStrong');
  };

  // The links live inside the translated sentence so each language can place
  // "terms" and "privacy" where its grammar needs them. translate() leaves
  // {{terms}} and {{privacy}} alone because no vars are passed, and split()
  // with a capture group puts the placeholder names at the odd indexes.
  const renderTermsAgreement = () =>
    t('auth.register.termsAgreement')
      .split(TERMS_LINK_PATTERN)
      .map((part, index) =>
        index % 2 === 1 ? (
          <TermsLink key={index}>{t(TERMS_LINK_LABEL_KEYS[part])}</TermsLink>
        ) : (
          part
        ),
      );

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
            {t('auth.register.title')}
          </h2>
          <p className="text-[color:var(--auth-muted)]">
            {t('auth.register.subtitle')}
          </p>
        </div>

        {/** Registration form */}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor={`${formId}-username`}
              className="mb-2 block text-sm font-medium text-[color:var(--auth-label)]"
            >
              {t('auth.register.usernameLabel')}
            </label>
            <input
              id={`${formId}-username`}
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              style={{
                background: form.fieldBackground,
                color: form.fieldText,
              }}
              className={inputClass(usernameState)}
              placeholder={t('auth.register.usernamePlaceholder')}
            />
            {errors.username && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-1 text-sm text-[color:var(--auth-error)]"
              >
                {errors.username}
              </motion.p>
            )}
            {usernameAvailable === true && (
              <motion.p
                role="status"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-1 text-sm text-[color:var(--auth-success)]"
              >
                {t('auth.register.usernameAvailable')}
              </motion.p>
            )}
          </div>
          {/** Email */}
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
                className="mt-1 text-sm text-[color:var(--auth-error)]"
              >
                {errors.email}
              </motion.p>
            )}
          </div>
          {/** Display Name */}
          <div>
            <label
              htmlFor={`${formId}-display-name`}
              className="mb-2 block text-sm font-medium text-[color:var(--auth-label)]"
            >
              {t('auth.register.displayNameLabel')}
            </label>
            <input
              id={`${formId}-display-name`}
              type="text"
              name="displayName"
              value={formData.displayName}
              onChange={handleChange}
              style={{
                background: form.fieldBackground,
                color: form.fieldText,
              }}
              className={inputClass()}
              placeholder={t('auth.register.displayNamePlaceholder')}
            />
          </div>
          {/** Password */}
          <div>
            <label
              htmlFor={`${formId}-password`}
              className="mb-2 block text-sm font-medium text-[color:var(--auth-label)]"
            >
              {t('auth.common.passwordLabel')}
            </label>

            <div className="relative">
              <input
                id={`${formId}-password`}
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={formData.password}
                onChange={handleChange}
                style={{
                  background: form.fieldBackground,
                  color: form.fieldText,
                }}
                className={`${inputClass(errors.password && 'error')} pe-10`}
                placeholder={t('auth.register.passwordPlaceholder')}
              />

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

            {formData.password && (
              <div className="mt-2">
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="text-[color:var(--auth-muted)]">
                    {t('auth.register.strengthLabel')}
                  </span>
                  <span className="font-medium" style={{ color: strengthVar }}>
                    {getStrengthText()}
                  </span>
                </div>
                <div
                  className="h-2 w-full rounded-full border border-[color:var(--auth-field-border)]"
                  style={{ background: form.fieldBackground }}
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(passwordStrength / 5) * 100}%` }}
                    className="h-2 rounded-full transition-all"
                    style={{ background: strengthVar }}
                  />
                </div>
              </div>
            )}

            {errors.password && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-1 text-sm text-[color:var(--auth-error)]"
              >
                {errors.password}
              </motion.p>
            )}
          </div>
          {/** Confirm Password */}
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
              value={formData.confirmPassword}
              onChange={handleChange}
              style={{
                background: form.fieldBackground,
                color: form.fieldText,
              }}
              className={inputClass(errors.confirmPassword && 'error')}
              placeholder={t('auth.register.confirmPasswordPlaceholder')}
            />
            {errors.confirmPassword && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-1 text-sm text-[color:var(--auth-error)]"
              >
                {errors.confirmPassword}
              </motion.p>
            )}
          </div>
          {/** Checkbox (terms & PP) */}
          <div className="flex items-start">
            <input
              id={`${formId}-accept-terms`}
              type="checkbox"
              name="acceptTerms"
              checked={formData.acceptTerms}
              onChange={handleChange}
              className="mt-1 h-4 w-4 rounded border-[color:var(--auth-field-border)] accent-[color:var(--auth-heading)] focus:ring-2 focus:ring-[color:var(--auth-field-border)]"
              style={{ background: form.fieldBackground }}
            />
            <label
              htmlFor={`${formId}-accept-terms`}
              className="ms-2 text-sm text-[color:var(--auth-muted)]"
            >
              {renderTermsAgreement()}
            </label>
          </div>
          {/** Create Account btn */}
          {errors.acceptTerms && (
            <motion.p
              role="alert"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-sm text-[color:var(--auth-error)]"
            >
              {errors.acceptTerms}
            </motion.p>
          )}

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
                {t('auth.register.submitting')}
              </div>
            ) : (
              t('auth.register.submit')
            )}
          </motion.button>
        </form>
      </div>
    </motion.div>
  );
}
