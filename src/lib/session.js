// src/lib/session.js

let cachedSession = null;
let inFlightPromise = null;
let inFlightIsForced = false;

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

  // On the server, avoid cross-request cache leakage
  if (typeof window === 'undefined') {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'include' });
      const data = response.ok ? await response.json() : null;
      return {
        ok: response.ok,
        status: response.status,
        user: data?.user || null,
        data,
        json: async () => data,
      };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        user: null,
        data: null,
        error,
        json: async () => null,
      };
    }
  }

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

      // Cache known authentication states (success or unauthorized)
      if (response.ok || response.status === 401) {
        cachedSession = result;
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
      inFlightPromise = null;
      inFlightIsForced = false;
    }
  })();

  return inFlightPromise;
}

/**
 * Manually update the cached session (e.g. after login or profile update).
 * @param {Object|null} user
 */
export function setCachedSession(user) {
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
  cachedSession = null;
  inFlightPromise = null;
  inFlightIsForced = false;
}
