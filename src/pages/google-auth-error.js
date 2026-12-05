import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';

const messages = {
  'not-configured': {
    title: 'Google Drive is not configured',
    description:
      'This OrbitOS server has not been set up for Google Drive sign-in yet. Please contact the person who runs this server.',
  },
  failed: {
    title: 'Google sign-in could not be completed',
    description:
      'Try connecting again. If the problem continues, contact the person who runs this server.',
  },
};

export default function GoogleAuthError() {
  const { isReady, query } = useRouter();
  const message = isReady
    ? messages[query.reason] || messages.failed
    : messages.failed;

  return (
    <>
      <Head>
        <title>Google Drive sign-in · OrbitOS</title>
      </Head>
      <main className="min-h-screen flex items-center justify-center bg-gray-950 p-6 text-white">
        <section
          className="max-w-lg rounded-2xl border border-white/10 bg-white/5 p-8 text-center shadow-2xl"
          role="alert"
        >
          <h1 className="mb-3 text-2xl font-semibold">{message.title}</h1>
          <p className="mb-6 text-white/75">{message.description}</p>
          <Link
            href="/"
            className="inline-flex rounded-lg bg-blue-600 px-5 py-3 font-medium hover:bg-blue-500"
          >
            Back to OrbitOS
          </Link>
        </section>
      </main>
    </>
  );
}
