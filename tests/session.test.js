import {
  fetchSession,
  setCachedSession,
  clearSessionCache,
} from '@/lib/session';

describe('session deduplication and caching (fetchSession)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    clearSessionCache();
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('produces one network request for two concurrent calls', async () => {
    let resolveNetwork;
    const networkPromise = new Promise((resolve) => {
      resolveNetwork = resolve;
    });

    global.fetch.mockReturnValue(networkPromise);

    const call1 = fetchSession();
    const call2 = fetchSession();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith('/api/auth/me', {
      credentials: 'include',
    });

    const mockUser = { id: 'u1', username: 'testuser' };
    resolveNetwork({
      ok: true,
      status: 200,
      json: async () => ({ user: mockUser }),
    });

    const [res1, res2] = await Promise.all([call1, call2]);

    expect(res1.ok).toBe(true);
    expect(res1.user).toEqual(mockUser);
    expect(res2.ok).toBe(true);
    expect(res2.user).toEqual(mockUser);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('skips the cache on forced refresh', async () => {
    const userA = { id: 'u1', username: 'initial' };
    const userB = { id: 'u1', username: 'refreshed' };

    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ user: userA }),
    });

    const first = await fetchSession();
    expect(first.user).toEqual(userA);
    expect(global.fetch).toHaveBeenCalledTimes(1);

    // Normal subsequent call returns cached session without network request
    const second = await fetchSession();
    expect(second.user).toEqual(userA);
    expect(global.fetch).toHaveBeenCalledTimes(1);

    // Forced refresh makes a second request
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ user: userB }),
    });

    const refreshed = await fetchSession({ forceRefresh: true });
    expect(refreshed.user).toEqual(userB);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch).toHaveBeenLastCalledWith('/api/auth/me', {
      credentials: 'include',
      cache: 'no-cache',
    });

    // Subsequent normal call now returns the refreshed user from cache
    const third = await fetchSession();
    expect(third.user).toEqual(userB);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('produces two network requests for two forced calls in a row (no reuse)', async () => {
    let resolveFirst, resolveSecond;
    const firstPromise = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    const secondPromise = new Promise((resolve) => {
      resolveSecond = resolve;
    });

    global.fetch
      .mockReturnValueOnce(firstPromise)
      .mockReturnValueOnce(secondPromise);

    const forced1 = fetchSession({ forceRefresh: true });
    const forced2 = fetchSession({ forceRefresh: true });

    expect(global.fetch).toHaveBeenCalledTimes(2);

    const user1 = { id: 'u1', username: 'first' };
    const user2 = { id: 'u2', username: 'second' };

    resolveFirst({
      ok: true,
      status: 200,
      json: async () => ({ user: user1 }),
    });
    const res1 = await forced1;

    resolveSecond({
      ok: true,
      status: 200,
      json: async () => ({ user: user2 }),
    });
    const res2 = await forced2;

    expect(res2.user).toEqual(user2);
    expect(global.fetch).toHaveBeenCalledTimes(2);

    const cached = await fetchSession();
    expect(cached.user).toEqual(user2);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('caches a 401 response', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: 'Unauthorized' }),
    });

    const res1 = await fetchSession();
    expect(res1.ok).toBe(false);
    expect(res1.status).toBe(401);
    expect(res1.user).toBeNull();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    const res2 = await fetchSession();
    expect(res2.ok).toBe(false);
    expect(res2.status).toBe(401);
    expect(res2.user).toBeNull();
    // Remains cached: no second fetch
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  describe('stale-overwrite race prevention', () => {
    it('leaves the forced result in the cache when a slow normal request lands after a fast forced one', async () => {
      let resolveSlowNormal;
      const slowNormalPromise = new Promise((resolve) => {
        resolveSlowNormal = resolve;
      });

      let resolveFastForced;
      const fastForcedPromise = new Promise((resolve) => {
        resolveFastForced = resolve;
      });

      global.fetch
        .mockReturnValueOnce(slowNormalPromise)
        .mockReturnValueOnce(fastForcedPromise);

      // Start slow normal request
      const slowNormal = fetchSession();
      expect(global.fetch).toHaveBeenCalledTimes(1);

      // Start fast forced refresh
      const fastForced = fetchSession({ forceRefresh: true });
      expect(global.fetch).toHaveBeenCalledTimes(2);

      // Fast forced refresh finishes first
      const updatedUser = { id: 'u1', username: 'updated' };
      resolveFastForced({
        ok: true,
        status: 200,
        json: async () => ({ user: updatedUser }),
      });
      const forcedResult = await fastForced;
      expect(forcedResult.user).toEqual(updatedUser);

      // Slow normal request finishes second with stale user
      const staleUser = { id: 'u1', username: 'stale' };
      resolveSlowNormal({
        ok: true,
        status: 200,
        json: async () => ({ user: staleUser }),
      });
      const normalResult = await slowNormal;
      expect(normalResult.user).toEqual(updatedUser);

      // Subsequent call must return the forced result from cache, NOT the stale one
      const cached = await fetchSession();
      expect(cached.user).toEqual(updatedUser);
      // No extra fetch should have been made for the cache read
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('returns fresh cached session when forced call is in flight during setCachedSession', async () => {
      let resolveFetch;
      const fetchPromise = new Promise((resolve) => {
        resolveFetch = resolve;
      });
      global.fetch.mockReturnValueOnce(fetchPromise);

      const forcedCall = fetchSession({ forceRefresh: true });
      expect(global.fetch).toHaveBeenCalledTimes(1);

      const loginUser = { id: 'login', username: 'logged-in' };
      setCachedSession(loginUser);

      const normalCall = fetchSession();
      expect(global.fetch).toHaveBeenCalledTimes(1);

      resolveFetch({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'old', username: 'stale' } }),
      });

      const [forcedRes, normalRes] = await Promise.all([
        forcedCall,
        normalCall,
      ]);

      expect(forcedRes.user).toEqual(loginUser);
      expect(normalRes.user).toEqual(loginUser);
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('does not repopulate the cache when a response lands after logout', async () => {
      let resolvePending;
      const pendingPromise = new Promise((resolve) => {
        resolvePending = resolve;
      });

      global.fetch.mockReturnValueOnce(pendingPromise);

      // Start request
      const pendingFetch = fetchSession();
      expect(global.fetch).toHaveBeenCalledTimes(1);

      // User logs out while request is in flight
      clearSessionCache();

      // In-flight response lands afterwards
      const oldUser = { id: 'u1', username: 'loggedout-user' };
      resolvePending({
        ok: true,
        status: 200,
        json: async () => ({ user: oldUser }),
      });
      await pendingFetch;

      // Next session call should NOT find oldUser in cache and must initiate a new fetch
      global.fetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: 'Unauthorized' }),
      });

      const nextCall = await fetchSession();
      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(nextCall.user).toBeNull();
    });
  });

  describe('manual cache management', () => {
    it('updates cache with setCachedSession', async () => {
      const manualUser = { id: 'u2', username: 'manual' };
      setCachedSession(manualUser);

      const session = await fetchSession();
      expect(session.ok).toBe(true);
      expect(session.user).toEqual(manualUser);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('clears cache with clearSessionCache', async () => {
      setCachedSession({ id: 'u3' });
      clearSessionCache();

      global.fetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'u4' } }),
      });

      const session = await fetchSession();
      expect(session.user).toEqual({ id: 'u4' });
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });
  });
});
