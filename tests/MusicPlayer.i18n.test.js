import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import MusicPlayer from '@/pages/apps/musicplayer';
import MusicMiniPlayer from '@/components/MusicMiniPlayer';

jest.mock('@/context/I18nContext', () => {
  const { translate } = jest.requireActual('@/lib/i18n');
  const en = jest.requireActual('@/locales/en.json');
  const es = jest.requireActual('@/locales/es.json');
  const t = (key, vars) => translate(es, en, key, vars);
  return { useI18n: () => ({ t, locale: 'es' }) };
});

jest.mock('@/context/MusicContext', () => {
  const track = { id: 'demo', title: 'Demo', artist: 'Someone' };
  const music = {
    playlist: [],
    currentTrack: track,
    currentIndex: 0,
    isPlaying: false,
    hasStarted: true,
    currentTime: 0,
    duration: 0,
    volume: 0.8,
    isMuted: false,
    shuffle: false,
    repeat: 'off',
    error: null,
    getAnalyser: () => null,
  };
  return {
    useMusic: () => music,
    isAudioFile: () => true,
    MAX_AUDIO_UPLOAD_BYTES: 1024,
  };
});

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));
jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: { app: {} } }),
}));
jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ dispatch: jest.fn() }),
}));

beforeAll(() => {
  window.HTMLCanvasElement.prototype.getContext = () => ({
    clearRect: jest.fn(),
    beginPath: jest.fn(),
    roundRect: jest.fn(),
    fill: jest.fn(),
  });
});

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ files: [] }),
  });
});

describe('Music Player in Spanish', () => {
  it('translates the controls and the empty playlist', () => {
    render(<MusicPlayer />);
    expect(
      screen.getByRole('button', { name: 'Pista anterior' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Modo de repetición: desactivado' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Tu lista está vacía/)).toHaveTextContent(
      'Tu lista está vacía. Abre Mis archivos para subir audio o añadir pistas que ya tengas.',
    );
  });

  it('translates the My Files tab', async () => {
    render(<MusicPlayer />);
    fireEvent.click(screen.getByRole('button', { name: 'Mis archivos' }));
    await waitFor(() =>
      expect(screen.getByText(/No hay archivos de audio/)).toBeInTheDocument(),
    );
    expect(
      screen.getByRole('button', { name: '⬆️ Subir audio' }),
    ).toBeInTheDocument();
  });

  it('translates the taskbar mini player', () => {
    render(<MusicMiniPlayer />);
    expect(
      screen.getByRole('button', { name: 'Pista siguiente' }),
    ).toBeInTheDocument();
    expect(
      screen.getByTitle('Abrir el reproductor de música'),
    ).toBeInTheDocument();
  });
});
