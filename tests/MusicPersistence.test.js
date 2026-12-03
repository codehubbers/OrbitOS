// Playlist persistence (#127): the playlist, current track, volume,
// shuffle and repeat survive a reload, saved ids that no longer exist are
// dropped quietly, saves are debounced, a failed files request never wipes
// the saved ids, and the whole flow re-runs when the signed-in account
// changes so one user's playlist can never leak into another's.
import { act, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import {
  MusicProvider,
  useMusic,
  MUSIC_SAVE_DEBOUNCE_MS,
} from '@/context/MusicContext';
import { clearSessionCache } from '@/lib/session';

beforeAll(() => {
  window.HTMLMediaElement.prototype.play = jest.fn().mockResolvedValue();
  window.HTMLMediaElement.prototype.pause = jest.fn();
  window.HTMLMediaElement.prototype.load = jest.fn();
});

beforeEach(() => {
  clearSessionCache();
});

function Probe() {
  const music = useMusic();
  return (
    <div>
      <span data-testid="ids">{music.playlist.map((t) => t.id).join(',')}</span>
      <span data-testid="titles">
        {music.playlist.map((t) => t.title).join(',')}
      </span>
      <span data-testid="index">{music.currentIndex}</span>
      <span data-testid="volume">{music.volume}</span>
      <span data-testid="shuffle">{String(music.shuffle)}</span>
      <span data-testid="repeat">{music.repeat}</span>
      <button onClick={() => music.setVolume(0.3)}>volume</button>
      <button onClick={music.toggleShuffle}>shuffle</button>
      <button
        onClick={() =>
          music.addTrack({
            id: 'file-new',
            title: 'New Song',
            src: '/api/files/new',
          })
        }
      >
        add
      </button>
    </div>
  );
}

// Probe that can also sign users in and out, for the account-switch tests.
function SwitchProbe() {
  const music = useMusic();
  const auth = useAuth();
  return (
    <div>
      <span data-testid="ids">{music.playlist.map((t) => t.id).join(',')}</span>
      <button onClick={() => auth.login('a@example.com', 'pw')}>login-a</button>
      <button onClick={() => auth.login('b@example.com', 'pw')}>login-b</button>
      <button onClick={() => auth.logout()}>logout</button>
      <button onClick={music.toggleShuffle}>shuffle</button>
    </div>
  );
}

const FILE_A = { _id: 'aaa', name: 'First Song.mp3', mimeType: 'audio/mpeg' };
const FILE_B = { _id: 'bbb', name: 'Second Song.flac', mimeType: 'audio/flac' };

const savedMusic = (overrides = {}) => ({
  trackIds: ['orbitos-theme', 'file-aaa', 'file-bbb'],
  currentIndex: 2,
  volume: 0.4,
  shuffle: true,
  repeat: 'all',
  ...overrides,
});

// fetch mock: /api/auth/me answers as the given user (or a status),
// /api/files?meta=1 answers the given files (or a status), PUTs recorded.
function mockFetch({
  meStatus = 200,
  preferences = {},
  files = [],
  filesStatus = 200,
} = {}) {
  const puts = [];
  global.fetch = jest.fn(async (url, options) => {
    if (url === '/api/auth/me') {
      return {
        ok: meStatus === 200,
        status: meStatus,
        json: async () => ({ user: { id: 'user-1', preferences } }),
      };
    }
    if (url === '/api/files?meta=1') {
      return {
        ok: filesStatus === 200,
        status: filesStatus,
        json: async () => (filesStatus === 200 ? { files } : {}),
      };
    }
    if (url === '/api/users/preferences' && options?.method === 'PUT') {
      puts.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({}) };
    }
    throw new Error(`unexpected fetch: ${url}`);
  });
  return puts;
}

// Stateful mock for the account-switch tests: login/logout change who
// /api/auth/me reports.
function mockAuthFlow() {
  const puts = [];
  const USER_A = { id: 'user-a', preferences: { music: savedMusic() } };
  const USER_B = { id: 'user-b', preferences: {} };
  let currentUser = null;

  global.fetch = jest.fn(async (url, options) => {
    if (url === '/api/auth/login') {
      currentUser =
        JSON.parse(options.body).email === 'a@example.com' ? USER_A : USER_B;
      return {
        ok: true,
        status: 200,
        json: async () => ({ user: currentUser }),
      };
    }
    if (url === '/api/auth/logout') {
      currentUser = null;
      return { ok: true, status: 200, json: async () => ({}) };
    }
    if (url === '/api/auth/me') {
      return currentUser
        ? { ok: true, status: 200, json: async () => ({ user: currentUser }) }
        : { ok: false, status: 401, json: async () => ({}) };
    }
    if (url === '/api/files?meta=1') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ files: [FILE_A, FILE_B] }),
      };
    }
    if (url === '/api/users/preferences' && options?.method === 'PUT') {
      puts.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({}) };
    }
    throw new Error(`unexpected fetch: ${url}`);
  });
  return puts;
}

function renderPlayer() {
  return render(
    <AuthProvider>
      <MusicProvider>
        <Probe />
      </MusicProvider>
    </AuthProvider>,
  );
}

afterEach(() => {
  jest.useRealTimers();
  delete global.fetch;
});

describe('Music Player playlist persistence (#127)', () => {
  it('restores the playlist and settings from preferences', async () => {
    mockFetch({
      preferences: { theme: 'dark', music: savedMusic() },
      files: [FILE_A, FILE_B],
    });
    renderPlayer();

    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe(
        'orbitos-theme,file-aaa,file-bbb',
      ),
    );
    expect(screen.getByTestId('titles').textContent).toBe(
      'OrbitOS Theme,First Song,Second Song',
    );
    expect(screen.getByTestId('index').textContent).toBe('2');
    expect(screen.getByTestId('volume').textContent).toBe('0.4');
    expect(screen.getByTestId('shuffle').textContent).toBe('true');
    expect(screen.getByTestId('repeat').textContent).toBe('all');
  });

  it('drops saved ids whose files were deleted, quietly', async () => {
    mockFetch({
      preferences: {
        music: savedMusic({ trackIds: ['file-aaa', 'file-gone'] }),
      },
      files: [FILE_A],
    });
    renderPlayer();

    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe('file-aaa'),
    );
    // The current index is clamped to the rebuilt list.
    expect(screen.getByTestId('index').textContent).toBe('0');
  });

  it('keeps the default playlist when there is nothing saved', async () => {
    mockFetch({ preferences: {}, files: [] });
    renderPlayer();

    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe('orbitos-theme'),
    );
  });

  it('saves changes debounced, sending only the music key', async () => {
    const puts = mockFetch({
      preferences: { theme: 'dark', music: savedMusic() },
      files: [FILE_A, FILE_B],
    });
    renderPlayer();
    await waitFor(() =>
      expect(screen.getByTestId('volume').textContent).toBe('0.4'),
    );

    jest.useFakeTimers();
    act(() => {
      screen.getByText('volume').click();
      screen.getByText('shuffle').click();
    });
    expect(puts).toHaveLength(0); // debounce window has not elapsed

    await act(async () => {
      jest.advanceTimersByTime(MUSIC_SAVE_DEBOUNCE_MS + 100);
    });

    expect(puts).toHaveLength(1);
    // Only the music key is sent; the API merges per key so untouched
    // preferences (theme, weather, ...) are preserved server-side.
    expect(Object.keys(puts[0].preferences)).toEqual(['music']);
    expect(puts[0].preferences.music).toEqual({
      trackIds: ['orbitos-theme', 'file-aaa', 'file-bbb'],
      currentIndex: 2,
      volume: 0.3,
      shuffle: false,
      repeat: 'all',
    });
  });

  it('does not save when there is no signed-in user', async () => {
    const puts = mockFetch({ meStatus: 401 });
    renderPlayer();
    await act(async () => {}); // let the failed auth check settle

    jest.useFakeTimers();
    act(() => {
      screen.getByText('volume').click();
    });
    await act(async () => {
      jest.advanceTimersByTime(MUSIC_SAVE_DEBOUNCE_MS + 100);
    });
    expect(puts).toHaveLength(0);
  });

  it('does not save anything right after a restore that changed nothing', async () => {
    const puts = mockFetch({
      preferences: { music: savedMusic() },
      files: [FILE_A, FILE_B],
    });
    renderPlayer();
    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe(
        'orbitos-theme,file-aaa,file-bbb',
      ),
    );

    jest.useFakeTimers();
    await act(async () => {
      jest.advanceTimersByTime(MUSIC_SAVE_DEBOUNCE_MS + 100);
    });
    // The restore itself must not count as a change worth persisting.
    expect(puts).toHaveLength(0);
  });

  it('blocks all saves when the files request fails, so the saved ids survive', async () => {
    const puts = mockFetch({
      preferences: {
        music: savedMusic({ trackIds: ['file-aaa', 'file-bbb'] }),
      },
      filesStatus: 503,
    });
    renderPlayer();

    // The files fetch fails: nothing can be restored, the default shows.
    await waitFor(() =>
      expect(global.fetch).toHaveBeenCalledWith('/api/files?meta=1'),
    );
    await act(async () => {});
    await act(async () => {});
    expect(screen.getByTestId('ids').textContent).toBe('orbitos-theme');

    // Even a real user change must not be persisted this session: a PUT
    // would overwrite the saved file ids with the wiped list.
    jest.useFakeTimers();
    act(() => {
      screen.getByText('volume').click();
    });
    await act(async () => {
      jest.advanceTimersByTime(MUSIC_SAVE_DEBOUNCE_MS + 100);
    });
    expect(puts).toHaveLength(0);
  });

  it('keeps tracks that were added while the restore was still in flight', async () => {
    let resolveFiles;
    global.fetch = jest.fn(async (url, options) => {
      if (url === '/api/auth/me') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            user: { id: 'user-1', preferences: { music: savedMusic() } },
          }),
        };
      }
      if (url === '/api/files?meta=1') {
        return new Promise((resolve) => {
          resolveFiles = () =>
            resolve({
              ok: true,
              status: 200,
              json: async () => ({ files: [FILE_A, FILE_B] }),
            });
        });
      }
      if (url === '/api/users/preferences' && options?.method === 'PUT') {
        return { ok: true, status: 200, json: async () => ({}) };
      }
      throw new Error(`unexpected fetch: ${url}`);
    });
    renderPlayer();

    // The add lands before the restore completes.
    await waitFor(() => expect(resolveFiles).toBeDefined());
    act(() => {
      screen.getByText('add').click();
    });
    await act(async () => {
      resolveFiles();
    });

    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe(
        'orbitos-theme,file-aaa,file-bbb,file-new',
      ),
    );
  });

  it('re-restores when the account changes and never saves the previous user’s ids', async () => {
    const puts = mockAuthFlow();
    render(
      <AuthProvider>
        <MusicProvider>
          <SwitchProbe />
        </MusicProvider>
      </AuthProvider>,
    );

    // Signed out: default playlist.
    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe('orbitos-theme'),
    );

    // Sign in as A (in-app navigation, no reload): A's playlist restores.
    await act(async () => {
      screen.getByText('login-a').click();
    });
    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe(
        'orbitos-theme,file-aaa,file-bbb',
      ),
    );

    // Sign out, then sign in as B (who has nothing saved).
    await act(async () => {
      screen.getByText('logout').click();
    });
    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe('orbitos-theme'),
    );
    await act(async () => {
      screen.getByText('login-b').click();
    });
    await act(async () => {});

    // B changes something: the save must contain B's playlist only.
    jest.useFakeTimers();
    act(() => {
      screen.getByText('shuffle').click();
    });
    await act(async () => {
      jest.advanceTimersByTime(MUSIC_SAVE_DEBOUNCE_MS + 100);
    });

    expect(puts.length).toBeGreaterThan(0);
    const lastPut = puts[puts.length - 1];
    expect(lastPut.preferences.music.trackIds).toEqual(['orbitos-theme']);
  });

  it('also supports legacy _id user payloads as a fallback', async () => {
    global.fetch = jest.fn(async (url) => {
      if (url === '/api/auth/me') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            user: { _id: 'legacy-user', preferences: { music: savedMusic() } },
          }),
        };
      }
      if (url === '/api/files?meta=1') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ files: [FILE_A, FILE_B] }),
        };
      }
      throw new Error(`unexpected fetch: ${url}`);
    });
    renderPlayer();

    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe(
        'orbitos-theme,file-aaa,file-bbb',
      ),
    );
  });
});
