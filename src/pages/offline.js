// src/pages/offline.js
//
// Precached by the service worker (#112) and served for any page that
// cannot be reached while offline.

import Head from 'next/head';
import OfflineScreen from '@/components/OfflineScreen';

export default function OfflinePage() {
  return (
    <>
      <Head>
        <title>OrbitOS - Offline</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <OfflineScreen />
    </>
  );
}
