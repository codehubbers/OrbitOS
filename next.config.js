/** @type {import('next').NextConfig} */
const path = require('path');
const { execSync } = require('child_process');

// Changes on every deploy so the browser installs the new service worker
// (public/sw.js is registered as /sw.js?v=<id>, #112). Docker builds have no
// .git, so they fall back to the build time.
function resolveBuildId() {
  const fromEnv =
    process.env.ORBIT_BUILD_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA;
  if (fromEnv) return fromEnv.slice(0, 12);
  try {
    return execSync('git rev-parse --short=12 HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return String(Date.now());
  }
}

const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_BUILD_ID: resolveBuildId(),
  },
  // The lazy Monaco ESM modules import their own styles in the Pages Router.
  transpilePackages: ['monaco-editor'],
  webpack(config, { webpack }) {
    const monacoBrowser = path.join(
      path.dirname(require.resolve('monaco-editor/editor')),
      'base',
      'browser',
    );
    // Monaco 0.58 vendors DOMPurify 3.4.17. Bundle the patched npm dependency
    // instead, since overriding the dependency alone leaves the vendored code.
    config.plugins.push(
      new webpack.NormalModuleReplacementPlugin(
        /^\.\/dompurify\/dompurify\.js$/,
        (resource) => {
          if (resource.context === monacoBrowser)
            resource.request = 'dompurify';
        },
      ),
    );
    return config;
  },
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
  async headers() {
    return [
      {
        source: '/icons/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
        ],
      },
      {
        source: '/sounds/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
        ],
      },
      {
        source: '/backgrounds/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
        ],
      },
      {
        source: '/backgrounds/:path*.webp',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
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
