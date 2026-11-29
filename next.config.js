/** @type {import('next').NextConfig} */
const path = require('path');

const nextConfig = {
  reactStrictMode: true,
  // Docker image: emit .next/standalone with a traced, minimal node_modules
  // so the production image stays small. `next dev` is unaffected; a local
  // `next start` still works but prints a harmless warning that standalone
  // output should be served with `node .next/standalone/server.js`.
  // The tracing root is pinned so server.js lands at
  // .next/standalone/server.js no matter what the checkout directory is
  // called (without a lockfile Next otherwise guesses a parent directory
  // and nests the output).
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname),
  // Don't ship these in the Docker image: sharp is only needed by next/image
  // (unused), typescript only by commitlint's config loader (dev-only).
  outputFileTracingExcludes: {
    '*': [
      'node_modules/sharp/**',
      'node_modules/@img/**',
      'node_modules/typescript/**',
    ],
  },
  async rewrites() {
    return [
      {
        source: '/backgrounds/:path*',
        destination: '/backgrounds/:path*',
      },
      {
        source: '/icons/:path*',
        destination: '/icons/:path*',
      },
    ];
  },
};

module.exports = nextConfig;
