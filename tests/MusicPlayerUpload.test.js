import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MusicPlayer from '@/pages/apps/musicplayer';
import { MusicProvider, MAX_AUDIO_UPLOAD_BYTES } from '@/context/MusicContext';

// The upload from "My Files" streams the file to POST /api/files/upload as
// multipart/form-data (#128), instead of a base64 data URL inside JSON.

beforeAll(() => {
  window.HTMLMediaElement.prototype.play = jest.fn().mockResolvedValue();
  window.HTMLMediaElement.prototype.pause = jest.fn();
  window.HTMLMediaElement.prototype.load = jest.fn();
  // jsdom has no 2D canvas; the visualiser only needs these calls.
  window.HTMLCanvasElement.prototype.getContext = () => ({
    beginPath: jest.fn(),
    clearRect: jest.fn(),
    fill: jest.fn(),
    roundRect: jest.fn(),
  });
});

let mockUser = null;
jest.mock('@/context/I18nContext', () => {
  const { translate } = jest.requireActual('@/lib/i18n');
  const en = jest.requireActual('@/locales/en.json');
  const t = (key, vars) => translate(en, en, key, vars);
  return { useI18n: () => ({ t, locale: 'en' }) };
});

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, isLoading: false }),
}));

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: { app: {} } }),
}));

const uploaded = {
  _id: '6b0682d5ed108c432cf4685d',
  name: 'song.flac',
  mimeType: 'audio/mpeg',
};

beforeEach(() => {
  mockUser = null;
  global.fetch = jest.fn((url) => {
    if (url === '/api/files/upload') {
      return Promise.resolve({
        ok: true,
        status: 201,
        json: () => Promise.resolve({ file: uploaded }),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ files: [] }),
    });
  });
});

async function openMyFiles() {
  render(
    <MusicProvider>
      <MusicPlayer />
    </MusicProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'My Files' }));
  return screen.findByLabelText('Upload audio file');
}

it('allows files up to 50 MB', () => {
  expect(MAX_AUDIO_UPLOAD_BYTES).toBe(50 * 1024 * 1024);
});

it('sends the file as multipart/form-data, typed audio/mpeg when the browser gives no type', async () => {
  const input = await openMyFiles();
  const file = new File(['fLaC'], 'song.flac', { type: '' });

  fireEvent.change(input, { target: { files: [file] } });

  await waitFor(() =>
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/files/upload',
      expect.objectContaining({ method: 'POST' }),
    ),
  );
  const [, options] = global.fetch.mock.calls.find(
    ([url]) => url === '/api/files/upload',
  );
  expect(options.body).toBeInstanceOf(FormData);
  expect(options.headers).toBeUndefined();
  const sent = options.body.get('file');
  expect(sent.name).toBe('song.flac');
  expect(sent.type).toBe('audio/mpeg');
});

it('refuses a file over 50 MB without sending it', async () => {
  const input = await openMyFiles();
  const big = new File(['x'], 'big.mp3', { type: 'audio/mpeg' });
  Object.defineProperty(big, 'size', { value: MAX_AUDIO_UPLOAD_BYTES + 1 });

  fireEvent.change(input, { target: { files: [big] } });

  expect(await screen.findByText(/too large/)).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalledWith(
    '/api/files/upload',
    expect.anything(),
  );
});

it("follows the user's own lower limit", async () => {
  mockUser = { permissions: { maxFileSize: 1024 * 1024 } };
  const input = await openMyFiles();
  const song = new File(['x'], 'song.mp3', { type: 'audio/mpeg' });
  Object.defineProperty(song, 'size', { value: 1024 * 1024 + 1 });

  fireEvent.change(input, { target: { files: [song] } });

  expect(
    await screen.findByText(/The maximum upload size is 1 MB/),
  ).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalledWith(
    '/api/files/upload',
    expect.anything(),
  );
});

it('shows the localized quota message when a 413 response reports remaining space and quota', async () => {
  global.fetch = jest.fn((url) => {
    if (url === '/api/files/upload') {
      return Promise.resolve({
        ok: false,
        status: 413,
        json: () =>
          Promise.resolve({
            error: 'Server-side English message',
            remainingBytes: 2048,
            quotaBytes: 1024 * 1024,
          }),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ files: [] }),
    });
  });

  const input = await openMyFiles();
  const file = new File(['fLaC'], 'song.flac', { type: 'audio/flac' });
  fireEvent.change(input, { target: { files: [file] } });

  expect(
    await screen.findByText('Storage quota exceeded: 2 KB remaining of 1 MB'),
  ).toBeInTheDocument();
});

it('shows the localized disabled message when a 403 response is returned', async () => {
  global.fetch = jest.fn((url) => {
    if (url === '/api/files/upload') {
      return Promise.resolve({
        ok: false,
        status: 403,
        json: () => Promise.resolve({ error: 'Uploads off', quotaBytes: 0 }),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ files: [] }),
    });
  });

  const input = await openMyFiles();
  const file = new File(['fLaC'], 'song.flac', { type: 'audio/flac' });
  fireEvent.change(input, { target: { files: [file] } });

  expect(
    await screen.findByText('Uploads are disabled for this account'),
  ).toBeInTheDocument();
});
