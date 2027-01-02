import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { useTheme } from '@/context/ThemeContext';
import ThemeRegistry from '@/themes/ThemeRegistry';
import { getThemePresentation } from '@/themes/themePresentation';
import LoginForm from '@/components/auth/LoginForm';
import RegisterForm from '@/components/auth/RegisterForm';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';
import { motion, AnimatePresence } from 'framer-motion';

export default function Auth() {
  const [step, setStep] = useState('choose');
  const { theme, switchTheme } = useTheme();
  const router = useRouter();
  // The reset link in the email lands here: /auth?resetToken=<code>.
  const { resetToken } = router.query;
  const [initialResetToken, setInitialResetToken] = useState('');

  useEffect(() => {
    if (typeof resetToken === 'string' && resetToken) {
      setInitialResetToken(resetToken);
      setStep('forgot');
      // Keep the code out of the address bar and browser history.
      router.replace('/auth', undefined, { shallow: true }).catch(() => {});
    }
    // Runs once per landing, when the query first carries a token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);
  const authPresentation = getThemePresentation(theme.id).auth;

  const handleThemeChange = (themeId) => switchTheme(themeId);

  const handleAuthSuccess = () => {
    router.push('/');
  };

  return (
    <div
      className="relative min-h-screen overflow-hidden transition-colors duration-300"
      style={{
        background: authPresentation.background,
        color: authPresentation.foreground,
      }}
    >
      {/* Ambient background accents */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-20 top-20 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl animate-pulse" />
        <div className="absolute bottom-20 right-20 h-96 w-96 rounded-full bg-purple-500/10 blur-3xl animate-pulse delay-1000" />
        <div className="absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-pink-500/10 blur-3xl animate-pulse delay-500" />
      </div>

      {/* Theme switcher */}
      <div className="absolute end-4 top-4 z-50 sm:end-6 sm:top-6">
        <div
          className="flex gap-x-2 rounded-full border p-2 shadow-xl backdrop-blur-lg"
          style={{
            background: authPresentation.switcherBackground,
            borderColor: authPresentation.switcherBorder,
          }}
          role="group"
          aria-label="Choose a color theme"
        >
          {ThemeRegistry.getAllThemes().map((availableTheme) => {
            const isActive = theme.id === availableTheme.id;
            const themeSwatch = getThemePresentation(availableTheme.id).auth;

            return (
              <button
                key={availableTheme.id}
                type="button"
                onClick={() => handleThemeChange(availableTheme.id)}
                aria-label={`Switch to ${availableTheme.name} theme`}
                aria-pressed={isActive}
                title={availableTheme.name}
                className={`h-8 w-8 rounded-full border-2 transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 hover:scale-105 ${
                  isActive
                    ? 'scale-110 shadow-lg'
                    : 'opacity-85 hover:opacity-100'
                }`}
                style={{
                  background: themeSwatch.swatch,
                  borderColor: isActive
                    ? authPresentation.accent
                    : themeSwatch.swatchBorder,
                  '--tw-ring-color': authPresentation.accent,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Main content */}
      <div className="relative z-10 flex min-h-screen items-center justify-center p-6">
        <AnimatePresence mode="wait">
          {step === 'choose' && (
            <motion.div
              key="choose"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="text-center"
            >
              <motion.div
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.2 }}
                className="mb-12"
              >
                <h1 className="mb-4 text-6xl font-bold tracking-tight">
                  Orbit
                  <span style={{ color: authPresentation.accent }}>OS</span>
                </h1>
                <p
                  className="mx-auto max-w-md text-xl"
                  style={{ color: authPresentation.mutedForeground }}
                >
                  Your digital workspace in the cloud
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4 }}
                className="flex flex-wrap justify-center gap-4"
              >
                <motion.button
                  type="button"
                  onClick={() => setStep('login')}
                  whileHover={{ scale: 1.035 }}
                  whileTap={{ scale: 0.97 }}
                  className="w-80 rounded-2xl border px-8 py-4 text-lg font-semibold shadow-xl backdrop-blur-lg transition-all duration-300 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  style={{
                    color: authPresentation.foreground,
                    background: authPresentation.primaryButtonBackground,
                    borderColor: authPresentation.primaryButtonBorder,
                  }}
                >
                  Sign In to OrbitOS
                </motion.button>

                <motion.button
                  type="button"
                  onClick={() => setStep('register')}
                  whileHover={{ scale: 1.035 }}
                  whileTap={{ scale: 0.97 }}
                  className="w-80 rounded-2xl border px-8 py-4 text-lg font-semibold shadow-xl transition-all duration-300 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  style={{
                    color: authPresentation.secondaryButtonForeground,
                    background: authPresentation.secondaryButtonBackground,
                    borderColor: authPresentation.secondaryButtonBorder,
                  }}
                >
                  Create New Account
                </motion.button>
              </motion.div>
            </motion.div>
          )}

          {step === 'login' && (
            <LoginForm
              key="login"
              onSuccess={handleAuthSuccess}
              onBack={() => setStep('choose')}
              onForgotPassword={() => setStep('forgot')}
              theme={theme}
            />
          )}

          {step === 'forgot' && (
            <ForgotPasswordForm
              key="forgot"
              theme={theme}
              initialToken={initialResetToken}
              onBack={() => {
                // Forget any code that arrived in the URL: an expired
                // link must not reopen the reset step with the dead
                // code when the user next taps "Forgot password?".
                setInitialResetToken('');
                setStep('login');
              }}
            />
          )}

          {step === 'register' && (
            <RegisterForm
              key="register"
              onSuccess={handleAuthSuccess}
              onBack={() => setStep('choose')}
              theme={theme}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
