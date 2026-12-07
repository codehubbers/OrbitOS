// Secrets anyone can read in this repository: the old built-in fallback and
// the .env.example placeholder. A token signed with either can be forged.
const PUBLIC_SECRETS = new Set([
  'orbitos-secret-key',
  'your-secure-jwt-secret-key',
]);
const DEV_FALLBACK_SECRET = 'orbitos-secret-key';
const DEV_ENVIRONMENTS = new Set(['development', 'test']);
let warnedAboutDevSecret = false;

// Read on every call, not at import: `next build` runs with
// NODE_ENV=production and loads this module without runtime env vars.
export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && !PUBLIC_SECRETS.has(secret)) return secret;

  if (!DEV_ENVIRONMENTS.has(process.env.NODE_ENV)) {
    // A plain Error, not an AuthError: this is a server misconfiguration
    // and must surface as a 500, not as a signed-out user.
    throw new Error(
      secret
        ? 'JWT_SECRET is set to a publicly known value. Set it to a long random string, e.g. `openssl rand -hex 48`.'
        : 'JWT_SECRET is not set. Set it to a long random string, e.g. `openssl rand -hex 48`.',
    );
  }

  if (!warnedAboutDevSecret && process.env.NODE_ENV === 'development') {
    warnedAboutDevSecret = true;
    console.warn(
      '[auth] JWT_SECRET is unset or a public default; using an insecure development secret. Never deploy like this.',
    );
  }
  return secret || DEV_FALLBACK_SECRET;
};
