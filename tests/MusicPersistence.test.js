// Playlist persistence (#127): the playlist, current track, volume,
// shuffle and repeat survive a reload, saved ids that no longer exist are
// dropped quietly, and saves are debounced.
import { act, render, screen, waitFor } from '@testing-library/react';
import {
  MusicProvider,
  useMusic,
  MUSIC_SAVE_DEBOUNCE_MS,
} from '@/context/MusicContext';

beforeAll(() => {
  window.HTMLMediaElement.prototype.play = jest.fn().mockResolvedValue();
  window.HTMLMediaElement.prototype.pause = jest.fn();
  window.HTMLMediaElement.prototype.load = jest.fn();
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

// fetch mock: /api/auth/me answers the given preferences (or a status),
// /api/files?meta=1 answers the given files, PUTs are recorded.
function mockFetch({ meStatus = 200, preferences = {}, files = [] } = {}) {
  const puts = [];
  global.fetch = jest.fn(async (url, options) => {
    if (url === '/api/auth/me') {
      return {
        ok: meStatus === 200,
        status: meStatus,
        json: async () => ({ user: { preferences } }),
      };
    }
    if (url === '/api/files?meta=1') {
      return { ok: true, status: 200, json: async () => ({ files }) };
    }
    if (url === '/api/users/preferences' && options?.method === 'PUT') {
      puts.push(JSON.parse(options.body));
      return { ok: true, status: 200, json: async () => ({}) };
    }
    throw new Error(`unexpected fetch: ${url}`);
  });
  return puts;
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
    render(
      <MusicProvider>
        <Probe />
      </MusicProvider>,
    );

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
    render(
      <MusicProvider>
        <Probe />
      </MusicProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe('file-aaa'),
    );
    // The current index is clamped to the rebuilt list.
    expect(screen.getByTestId('index').textContent).toBe('0');
  });

  it('keeps the default playlist when there is nothing saved', async () => {
    mockFetch({ preferences: {}, files: [] });
    render(
      <MusicProvider>
        <Probe />
      </MusicProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('ids').textContent).toBe('orbitos-theme'),
    );
  });

  it('saves changes debounced, sending only the music key', async () => {
    const puts = mockFetch({
      preferences: { theme: 'dark', music: savedMusic() },
      files: [FILE_A, FILE_B],
    });
    render(
      <MusicProvider>
        <Probe />
      </MusicProvider>,
    );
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
    render(
      <MusicProvider>
        <Probe />
      </MusicProvider>,
    );
    await act(async () => {}); // let the failed restore settle

    jest.useFakeTimers();
    act(() => {
      screen.getByText('volume').click();
    });
    await act(async () => {
      jest.advanceTimersByTime(MUSIC_SAVE_DEBOUNCE_MS + 100);
    });
    expect(puts).toHaveLength(0);
  });
});
