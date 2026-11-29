// src/lib/session.js

let cachedSession = null;
let inFlightPromise = null;
let inFlightIsForced = false;
let currentGeneration = 0;

/**
 * Fetches the current user session from /api/auth/me, deduplicating
 * concurrent requests and caching the result for the page session.
 *
 * @param {Object} [options]
 * @param {boolean} [options.forceRefresh=false] - Force a fresh network request
 * @returns {Promise<{ ok: boolean, status: number, user: Object|null, data: Object|null, json: Function }>}
 */
export async function fetchSession(options = {}) {
  const { forceRefresh = false } = options;

  if (forceRefresh) {
    cachedSession = null;
  } else if (cachedSession) {
    return cachedSession;
  }

  // Deduplicate in-flight requests
  if (inFlightPromise) {
    if (!forceRefresh || inFlightIsForced) {
      return inFlightPromise;
    }
  }

  currentGeneration++;
  const requestGen = currentGeneration;
  inFlightIsForced = forceRefresh;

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
        data,
        json: async () => data,
      };

      // Only write cachedSession if generation still matches
      if (requestGen === currentGeneration) {
        if (response.ok || response.status === 401) {
          cachedSession = result;
        }
      }

      return result;
    } catch (error) {
      return {
        ok: false,
        status: 0,
        user: null,
        data: null,
        error,
        json: async () => null,
      };
    } finally {
      if (requestGen === currentGeneration) {
        inFlightPromise = null;
        inFlightIsForced = false;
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
  currentGeneration++;
  if (user) {
    cachedSession = {
      ok: true,
      status: 200,
      user,
      data: { user },
      json: async () => ({ user }),
    };
  } else {
    cachedSession = null;
  }
}

/**
 * Clear the cached session and any in-flight promise (e.g. on logout).
 */
export function clearSessionCache() {
  currentGeneration++;
  cachedSession = null;
  inFlightPromise = null;
  inFlightIsForced = false;
}
