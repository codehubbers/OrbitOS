// src/lib/session.js

let cachedSession = null;
let inFlightPromise = null;
let currentGeneration = 0;
let lastFetch = null;

/**
 * Fetches the current user session from /api/auth/me, deduplicating
 * concurrent requests and caching the result for the page session.
 *
 * @param {Object} [options]
 * @param {boolean} [options.forceRefresh=false] - Force a fresh network request
 * @returns {Promise<{ ok: boolean, status: number, user: Object|null }>}
 */
export async function fetchSession(options = {}) {
  const { forceRefresh = false } = options;

  if (typeof fetch !== 'undefined') {
    if (lastFetch !== null && fetch !== lastFetch) {
      cachedSession = null;
      inFlightPromise = null;
      currentGeneration++;
    }
    lastFetch = fetch;
  }

  if (forceRefresh) {
    cachedSession = null;
  } else if (cachedSession) {
    return cachedSession;
  }

  // Deduplicate in-flight requests (non-forced only)
  if (!forceRefresh && inFlightPromise) {
    return inFlightPromise;
  }

  currentGeneration++;
  const requestGen = currentGeneration;

  inFlightPromise = (async () => {
    try {
      const fetchOptions = {
        credentials: 'include',
      };
      if (forceRefresh) {
        fetchOptions.cache = 'no-cache';
      }

      const response = await fetch('/api/auth/me', fetchOptions);

      let data = null;
      if (response.ok) {
        try {
          data = await response.json();
        } catch {
          data = null;
        }
      }

      const result = {
        ok: response.ok,
        status: response.status,
        user: data?.user || null,
      };

      // Only write cachedSession if generation still matches
      if (requestGen === currentGeneration) {
        if (response.ok || response.status === 401) {
          cachedSession = result;
        }
        return result;
      }

      return cachedSession || result;
    } catch (error) {
      const errorResult = {
        ok: false,
        status: 0,
        user: null,
        error,
      };

      if (requestGen !== currentGeneration && cachedSession) {
        return cachedSession;
      }

      return errorResult;
    } finally {
      if (requestGen === currentGeneration) {
        inFlightPromise = null;
      }
    }
  })();

  return inFlightPromise;
}

/**
 * Manually update the cached session (e.g. after login or profile update).
 * @param {Object|null} user
 */
export function setCachedSession(user) {
  if (typeof fetch !== 'undefined') {
    lastFetch = fetch;
  }
  currentGeneration++;
  cachedSession = user
    ? {
        ok: true,
        status: 200,
        user,
      }
    : null;
  inFlightPromise = null;
}

/**
 * Clear the cached session and any in-flight promise (e.g. on logout).
 */
export function clearSessionCache() {
  if (typeof fetch !== 'undefined') {
    lastFetch = fetch;
  }
  currentGeneration++;
  cachedSession = null;
  inFlightPromise = null;
}
