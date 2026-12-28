// src/pages/_app.js

import '@/styles/globals.css';
import { AppProvider } from '@/context/AppContext';
import { CollaborationProvider } from '@/context/CollaborationContext';
import { useEffect } from 'react';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { NotificationProvider } from '@/system/services/NotificationRegistry';
import { SettingsProvider } from '@/context/SettingsContext';
import { LockProvider } from '@/context/LockContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { DriveProvider } from '@/context/DriveContext';
import { MusicProvider } from '@/context/MusicContext';
import { I18nProvider } from '@/context/I18nContext';
import { ContextMenuProvider } from '@/context/ContextMenuContext';
import PwaManager from '@/components/PwaManager';

function LockContent({ children }) {
  const { user } = useAuth();

  // Idle timeout from Settings → Security (#139); useLockScreen falls back
  // to 10 minutes when the preference is unset.
  return (
    <LockProvider
      enabled={Boolean(user)}
      idleMinutes={user?.preferences?.security?.lockAfterMinutes}
    >
      {children}
    </LockProvider>
  );
}

function AccountNotifications({ children }) {
  const { user } = useAuth();
  return (
    <NotificationProvider accountId={user?.id}>{children}</NotificationProvider>
  );
}

function ThemeSync() {
  const { user } = useAuth();
  const { applyTheme, registerThemePersister } = useTheme();
  const accountTheme = user?.preferences?.theme;

  // Only override localStorage / prefers-color-scheme when the account has an
  // explicitly chosen theme (schema default was removed).
  useEffect(() => {
    if (accountTheme) {
      applyTheme(accountTheme);
    }
  }, [accountTheme, applyTheme]);

  useEffect(() => {
    if (!user) {
      registerThemePersister(null);
      return;
    }
    registerThemePersister(async (themeId) => {
      try {
        await fetch('/api/users/preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ preferences: { theme: themeId } }),
        });
      } catch {
        /* localStorage already keeps the choice on this device */
      }
    });
    return () => registerThemePersister(null);
  }, [user, registerThemePersister]);

  return null;
}

// We will use one function for our app wrapper
export default function MyApp({ Component, pageProps }) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ThemeSync />
        <I18nProvider>
          <AppProvider>
            <LockContent>
              <AccountNotifications>
                <PwaManager />
                <CollaborationProvider>
                  <SettingsProvider>
                    <DriveProvider>
                      <MusicProvider>
                        <ContextMenuProvider>
                          <Component {...pageProps} />
                        </ContextMenuProvider>
                      </MusicProvider>
                    </DriveProvider>
                  </SettingsProvider>
                </CollaborationProvider>
              </AccountNotifications>
            </LockContent>
          </AppProvider>
        </I18nProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
