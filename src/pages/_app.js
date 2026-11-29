// src/pages/_app.js

import '@/styles/globals.css';
import { AppProvider } from '@/context/AppContext';
import { CollaborationProvider } from '@/context/CollaborationContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { NotificationProvider } from '@/system/services/NotificationRegistry';
import { SettingsProvider } from '@/context/SettingsContext';
import { AuthProvider } from '@/context/AuthContext';
import { DriveProvider } from '@/context/DriveContext';
import { MusicProvider } from '@/context/MusicContext';
import { I18nProvider } from '@/context/I18nContext';

// We will use one function for our app wrapper
export default function MyApp({ Component, pageProps }) {
  return (
    <ThemeProvider>
      <AuthProvider>
        <I18nProvider>
          <AppProvider>
            <NotificationProvider>
              <CollaborationProvider>
                <SettingsProvider>
                  <DriveProvider>
                    <MusicProvider>
                      <Component {...pageProps} />
                    </MusicProvider>
                  </DriveProvider>
                </SettingsProvider>
              </CollaborationProvider>
            </NotificationProvider>
          </AppProvider>
        </I18nProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
