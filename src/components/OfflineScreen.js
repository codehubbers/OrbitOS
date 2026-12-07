// src/components/OfflineScreen.js
//
// Full-screen state shown when OrbitOS starts without a network (#112):
// either on /offline (served by the service worker) or on the desktop page
// when the session check could not reach the server. Same surface as the
// "Loading OrbitOS..." screen so the two read as one boot sequence.

import { useEffect } from 'react';
import { useI18n } from '@/context/I18nContext';

export default function OfflineScreen({ onRetry }) {
  const { t } = useI18n();

  const retry = () => {
    if (onRetry) onRetry();
    else window.location.reload();
  };

  // On /offline nothing else is listening for the network: reload the page
  // the user asked for once the server answers again. The 'online' event
  // can fire before the service worker has a working connection, and a
  // reload at that moment would only bring this screen back, so the
  // server is pinged first. (The desktop page passes onRetry and lets
  // AuthContext do this.)
  useEffect(() => {
    if (onRetry) return undefined;
    let timer;
    let cancelled = false;
    const reloadWhenReachable = () => {
      fetch('/api/health', { cache: 'no-store' })
        .then((response) => {
          if (!cancelled && response.ok) window.location.reload();
          else if (!cancelled) timer = setTimeout(reloadWhenReachable, 2000);
        })
        .catch(() => {
          if (!cancelled) timer = setTimeout(reloadWhenReachable, 2000);
        });
    };
    window.addEventListener('online', reloadWhenReachable);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('online', reloadWhenReachable);
    };
  }, [onRetry]);

  return (
    <main
      className="h-screen w-screen flex items-center justify-center bg-gray-900 text-white px-6"
      role="alert"
      aria-live="polite"
    >
      <div className="max-w-sm text-center">
        <img
          src="/icons/favicon/orbitos-logo.svg"
          alt=""
          width={64}
          height={64}
          className="mx-auto mb-6 opacity-80"
        />
        <h1 className="text-xl font-semibold mb-2">{t('pwa.offlineTitle')}</h1>
        <p className="text-sm text-gray-300 mb-6">{t('pwa.offlineBody')}</p>
        <button
          type="button"
          onClick={retry}
          className="min-h-[44px] px-5 rounded-md bg-blue-600 hover:bg-blue-700 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
        >
          {t('pwa.retry')}
        </button>
      </div>
    </main>
  );
}
