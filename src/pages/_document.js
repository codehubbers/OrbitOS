// Custom document: site-wide <head> tags that are the same on every page.
// Icons and the web app manifest live here (#154) so browser tabs, bookmarks
// and "add to home screen" all pick up the OrbitOS mark.

import { Html, Head, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        {/* favicon.ico holds 16, 32 and 48px for older browsers and Windows.
            No SVG icon link on purpose: browsers prefer SVG over PNG, and
            the hand-tuned 16/32px PNGs read better in a tab than the full
            mark scaled down. The SVGs in /icons/favicon are the sources. */}
        <link rel="icon" href="/favicon.ico" sizes="48x48" />
        <link
          rel="icon"
          href="/icons/favicon/favicon-32x32.png"
          type="image/png"
          sizes="32x32"
        />
        <link
          rel="icon"
          href="/icons/favicon/favicon-16x16.png"
          type="image/png"
          sizes="16x16"
        />
        <link
          rel="apple-touch-icon"
          href="/apple-touch-icon.png"
          sizes="180x180"
        />
        <link rel="manifest" href="/site.webmanifest" />
        <meta name="theme-color" content="#7c5cc4" />
        <meta name="application-name" content="OrbitOS" />
        <meta name="apple-mobile-web-app-title" content="OrbitOS" />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
