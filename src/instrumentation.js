// Runs once when the Next.js server starts (not during `next build`).
// Refuse to serve with a missing or public JWT secret: every session token
// signed with it could be forged.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { getJwtSecret } = await import('./lib/jwtSecret');
  try {
    getJwtSecret();
  } catch (error) {
    console.error(`[startup] ${error.message}`);
    process.exit(1);
  }
}
