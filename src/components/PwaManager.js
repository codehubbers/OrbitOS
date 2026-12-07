// src/components/PwaManager.js
//
// Renders nothing. Registers the service worker (#112) and turns network and
// update events into desktop notifications:
//   - offline / back online while the desktop is open
//   - "Update available" with a Reload button after a new deploy

import { useEffect, useRef } from 'react';
import { useNotification } from '@/system/services/NotificationRegistry';
import { useI18n } from '@/context/I18nContext';
import { registerServiceWorker, shouldRegister } from '@/lib/pwa';

export default function PwaManager() {
  const { showNotification } = useNotification();
  const { t } = useI18n();

  // Keep the latest helpers in refs so the effects below run once and still
  // show text in the language picked after mount.
  const notifyRef = useRef(showNotification);
  const tRef = useRef(t);
  notifyRef.current = showNotification;
  tRef.current = t;

  useEffect(() => {
    const goOffline = () =>
      notifyRef.current(tRef.current('pwa.offlineToast'), 'warning', 8000);
    const goOnline = () =>
      notifyRef.current(tRef.current('pwa.onlineToast'), 'success', 4000);

    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  useEffect(() => {
    if (!shouldRegister()) return;

    registerServiceWorker({
      buildId: process.env.NEXT_PUBLIC_BUILD_ID,
      onUpdate: (applyUpdate) =>
        notifyRef.current(tRef.current('pwa.updateAvailable'), 'info', 0, {
          persistent: true,
          action: { label: tRef.current('pwa.reload'), onClick: applyUpdate },
        }),
    }).catch((error) => {
      // The app works without the worker; only installability is lost.
      console.warn('Service worker registration failed:', error);
    });
  }, []);

  return null;
}
