// src/pages/_app.js

import '@/styles/globals.css';
import { AppProvider } from '@/context/AppContext';
import { CollaborationProvider } from '@/context/CollaborationContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { NotificationProvider } from '@/system/services/NotificationRegistry';
import { SettingsProvider } from '@/context/SettingsContext';
import { LockProvider } from '@/context/LockContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { DriveProvider } from '@/context/DriveContext';
import { MusicProvider } from '@/context/MusicContext';
import { I18nProvider } from '@/context/I18nContext';
import { ContextMenuProvider } from '@/context/ContextMenuContext';
import PwaManager from '@/components/PwaManager';
import { CodeEditorProvider } from '@/components/code-editor/CodeEditorProvider';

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

// We will use one function for our app wrapper
export default function MyApp({ Component, pageProps }) {
  return (
    <ThemeProvider>
      <AuthProvider>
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
                          <CodeEditorProvider>
                            <Component {...pageProps} />
                          </CodeEditorProvider>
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
