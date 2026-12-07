import { useEffect } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { useAuth } from '@/context/AuthContext';
import Desktop from '@/components/Desktop';
import OfflineScreen from '@/components/OfflineScreen';

export default function Home() {
  const { isAuthenticated, isLoading, isOffline, retryAuth } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated && !isOffline) {
      router.push('/auth');
    }
  }, [isAuthenticated, isLoading, isOffline, router]);

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-gray-900">
        <div className="text-white text-xl">Loading OrbitOS...</div>
      </div>
    );
  }

  if (!isAuthenticated && isOffline) {
    return <OfflineScreen onRetry={retryAuth} />;
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <>
      <Head>
        <title>OrbitOS - Your Digital Workspace</title>
        <meta name="description" content="A Web OS for group collaboration" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Desktop />
    </>
  );
}
