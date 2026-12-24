// #85: Photos app — gallery of image files, viewer with keyboard navigation,
// "Set as wallpaper", and opening images from the File Manager.
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import PhotosApp, { SLIDESHOW_INTERVAL_MS } from '@/pages/apps/photos';
import FileManagerApp from '@/pages/apps/filemanager';
import {
  getAssociatedAppId,
  isImageFile,
  openFileWithAssociatedApp,
} from '@/system/services/FileAssociations';
import { isValidWallpaper } from '@/context/SettingsContext';

const mockChangeWallpaper = jest.fn(() => Promise.resolve());
const mockDispatch = jest.fn();

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: {
        bg: 'bg',
        text: 'text',
        button: 'button',
        button_subtle_hover: 'hover',
        table: 'table',
        text_subtle: 'subtle',
      },
    },
  }),
}));

jest.mock('@/context/SettingsContext', () => ({
  ...jest.requireActual('@/context/SettingsContext'),
  useSettings: () => ({ changeWallpaper: mockChangeWallpaper }),
}));

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ state: { openApps: [] }, dispatch: mockDispatch }),
}));

// File Manager uses the context menu (#94) and i18n hooks per row; the
// Photos integration tests only care about the Open association.
jest.mock('@/context/ContextMenuContext', () => ({
  useContextMenu: () => ({ openMenu: jest.fn() }),
}));

let mockLocale = 'en';

jest.mock('@/context/I18nContext', () => ({
  useI18n: () => {
    const { messagesFor, translate } = jest.requireActual('@/lib/i18n');
    return {
      locale: mockLocale,
      t: (key, vars) =>
        translate(messagesFor(mockLocale), messagesFor('en'), key, vars),
    };
  },
}));

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));

jest.mock('@/context/DriveContext', () => ({
  useDrive: () => ({
    isConnected: false,
    files: [],
    isLoading: false,
    syncFiles: jest.fn(),
    connectToDrive: jest.fn(),
  }),
}));

const id = (n) => String(n).repeat(24);
const FILES = [
  {
    _id: id(1),
    name: 'beach.jpg',
    mimeType: 'image/jpeg',
    owner: { _id: 'u1' },
  },
  {
    _id: id(2),
    name: 'notes.txt',
    mimeType: 'text/plain',
    owner: { _id: 'u1' },
  },
  // No mime type: matched by extension.
  { _id: id(3), name: 'cat.PNG', owner: { _id: 'u1' } },
  {
    _id: id(4),
    name: 'song.mp3',
    mimeType: 'audio/mpeg',
    owner: { _id: 'u1' },
  },
  // SVG is served as text/plain by the file API, so it isn't a photo.
  {
    _id: id(5),
    name: 'logo.svg',
    mimeType: 'image/svg+xml',
    owner: { _id: 'u1' },
  },
  {
    _id: id(6),
    name: 'sunset.webp',
    mimeType: 'image/webp',
    owner: { _id: 'u1' },
  },
];

beforeEach(() => {
  mockLocale = 'en';
  jest.clearAllMocks();
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: async () => ({ files: FILES }) }),
  );
});

const renderGallery = async () => {
  render(<PhotosApp />);
  await screen.findByRole('button', { name: 'Open beach.jpg' });
};

const viewer = () => screen.getByRole('region', { name: /^Image viewer/ });

describe('file associations', () => {
  it('recognises image files by mime type or extension', () => {
    expect(isImageFile({ name: 'a.bin', mimeType: 'image/png' })).toBe(true);
    expect(isImageFile({ name: 'photo.JPEG' })).toBe(true);
    expect(isImageFile({ name: 'a.svg', mimeType: 'image/svg+xml' })).toBe(
      false,
    );
    expect(isImageFile({ name: 'a.txt', mimeType: 'text/plain' })).toBe(false);
    expect(isImageFile({ name: 'pics.png', isDirectory: true })).toBe(false);
  });

  it('maps images to Photos and nothing else', () => {
    expect(getAssociatedAppId({ name: 'a.gif' })).toBe('photos');
    expect(getAssociatedAppId({ name: 'a.txt' })).toBeNull();
  });

  it('accepts a photo from the user files as a persisted wallpaper', () => {
    expect(isValidWallpaper(`/api/files/${id(1)}`)).toBe(true);
    expect(isValidWallpaper('/backgrounds/orbit-default.webp')).toBe(true);
    expect(isValidWallpaper('/backgrounds/orbit-default1.webp')).toBe(true);
    expect(isValidWallpaper('/backgrounds/orbit-default.jpg')).toBe(false);
    expect(isValidWallpaper('https://evil.example/x.jpg')).toBe(false);
    expect(isValidWallpaper('/api/files/not-an-id')).toBe(false);
  });
});

describe('Photos gallery', () => {
  it('loads file metadata and shows only image files', async () => {
    await renderGallery();

    expect(global.fetch).toHaveBeenCalledWith('/api/files?meta=1');
    const grid = screen.getByRole('list', { name: 'Photos' });
    const items = within(grid).getAllByRole('button');
    expect(items.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Open beach.jpg',
      'Open cat.PNG',
      'Open sunset.webp',
    ]);
    expect(screen.queryByText(/notes\.txt/)).toBeNull();
    expect(screen.queryByText(/logo\.svg/)).toBeNull();
  });

  it('lazy-loads thumbnails from the file API', async () => {
    await renderGallery();
    const img = screen
      .getByRole('button', { name: 'Open beach.jpg' })
      .querySelector('img');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('src', `/api/files/${id(1)}`);
  });

  it('shows a message when there are no photos', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, json: async () => ({ files: [FILES[1]] }) }),
    );
    render(<PhotosApp />);
    expect(await screen.findByText(/No photos yet/)).toBeInTheDocument();
  });

  it('asks the user to sign in on 401', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 401 }));
    render(<PhotosApp />);
    expect(
      await screen.findByText('Sign in to see your photos.'),
    ).toBeInTheDocument();
  });
});

describe('Photos viewer', () => {
  it('opens the clicked photo', async () => {
    await renderGallery();
    fireEvent.click(screen.getByRole('button', { name: 'Open cat.PNG' }));

    expect(viewer()).toHaveAccessibleName('Image viewer: cat.PNG');
    expect(screen.getByRole('img', { name: 'cat.PNG' })).toHaveAttribute(
      'src',
      `/api/files/${id(3)}`,
    );
    expect(screen.getByText(/2 \/ 3/)).toBeInTheDocument();
    expect(viewer()).toHaveFocus();
  });

  it('moves between photos with the arrow keys, wrapping around', async () => {
    await renderGallery();
    fireEvent.click(screen.getByRole('button', { name: 'Open beach.jpg' }));

    fireEvent.keyDown(viewer(), { key: 'ArrowRight' });
    expect(viewer()).toHaveAccessibleName('Image viewer: cat.PNG');
    fireEvent.keyDown(viewer(), { key: 'ArrowRight' });
    expect(viewer()).toHaveAccessibleName('Image viewer: sunset.webp');
    fireEvent.keyDown(viewer(), { key: 'ArrowRight' });
    expect(viewer()).toHaveAccessibleName('Image viewer: beach.jpg');
    fireEvent.keyDown(viewer(), { key: 'ArrowLeft' });
    expect(viewer()).toHaveAccessibleName('Image viewer: sunset.webp');
  });

  it('returns to the gallery on Escape and focuses the last photo', async () => {
    await renderGallery();
    fireEvent.click(screen.getByRole('button', { name: 'Open beach.jpg' }));
    fireEvent.keyDown(viewer(), { key: 'ArrowRight' });
    fireEvent.keyDown(viewer(), { key: 'Escape' });

    expect(screen.queryByRole('region', { name: /^Image viewer/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open cat.PNG' })).toHaveFocus();
  });

  it('zooms, rotates and resets with the toolbar', async () => {
    await renderGallery();
    fireEvent.click(screen.getByRole('button', { name: 'Open beach.jpg' }));
    const img = screen.getByRole('img', { name: 'beach.jpg' });

    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText('125%')).toBeInTheDocument();
    expect(img.style.transform).toContain('scale(1.25)');

    fireEvent.click(screen.getByRole('button', { name: 'Rotate right' }));
    expect(img.style.transform).toContain('rotate(90deg)');

    fireEvent.click(
      screen.getByRole('button', { name: 'Reset zoom and rotation' }),
    );
    expect(img.style.transform).toBe(
      'translate(0px, 0px) scale(1) rotate(0deg)',
    );
  });

  it('runs a slideshow', async () => {
    await renderGallery();
    fireEvent.click(screen.getByRole('button', { name: 'Open beach.jpg' }));

    jest.useFakeTimers();
    try {
      const play = screen.getByRole('button', { name: 'Start slideshow' });
      fireEvent.click(play);
      expect(
        screen.getByRole('button', { name: 'Pause slideshow' }),
      ).toHaveAttribute('aria-pressed', 'true');

      act(() => {
        jest.advanceTimersByTime(SLIDESHOW_INTERVAL_MS);
      });
      expect(viewer()).toHaveAccessibleName('Image viewer: cat.PNG');
    } finally {
      jest.useRealTimers();
    }
  });

  it('sets the current photo as the wallpaper through SettingsContext', async () => {
    await renderGallery();
    fireEvent.click(screen.getByRole('button', { name: 'Open sunset.webp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Set as wallpaper' }));

    expect(mockChangeWallpaper).toHaveBeenCalledWith(`/api/files/${id(6)}`);
    expect(
      await screen.findByText('"sunset.webp" is now your wallpaper.'),
    ).toBeInTheDocument();
  });
});

describe('opening images from the File Manager', () => {
  it('opens Photos on the requested image when Photos was closed', async () => {
    const dispatch = jest.fn();
    const photos = { id: 'photos', component: 'photos' };

    expect(openFileWithAssociatedApp(FILES[5], dispatch, [photos])).toBe(true);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'OPEN_APP',
      payload: photos,
    });

    render(<PhotosApp />);
    await waitFor(() =>
      expect(viewer()).toHaveAccessibleName('Image viewer: sunset.webp'),
    );
  });

  it('switches an already open Photos window to the requested image', async () => {
    await renderGallery();
    act(() => {
      openFileWithAssociatedApp(FILES[2], jest.fn(), [{ id: 'photos' }]);
    });
    await waitFor(() =>
      expect(viewer()).toHaveAccessibleName('Image viewer: cat.PNG'),
    );
  });

  it('does not open non-image files', () => {
    const dispatch = jest.fn();
    expect(
      openFileWithAssociatedApp(FILES[1], dispatch, [{ id: 'photos' }]),
    ).toBe(false);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('double-clicking an image in File Manager opens it in Photos', async () => {
    render(<FileManagerApp />);
    fireEvent.click(screen.getByRole('button', { name: 'Local Files' }));
    const name = await screen.findByText('beach.jpg');

    // Text files have no associated app: double-click does nothing.
    fireEvent.doubleClick(screen.getByText('notes.txt'));
    expect(mockDispatch).not.toHaveBeenCalled();

    fireEvent.doubleClick(name);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'OPEN_APP',
        payload: expect.objectContaining({ id: 'photos' }),
      }),
    );

    // The same action is reachable from the keyboard.
    expect(
      screen.getByRole('button', { name: 'Open beach.jpg' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open notes.txt' })).toBeNull();
  });

  it('renders localized gallery and viewer controls in another locale', async () => {
    mockLocale = 'de';
    render(<PhotosApp />);

    expect(
      await screen.findByRole('heading', { name: /Fotos/ }),
    ).toBeInTheDocument();
    fireEvent.click(
      await screen.findByRole('button', { name: 'beach.jpg öffnen' }),
    );
    expect(
      screen.getByRole('region', { name: 'Bildbetrachter: beach.jpg' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Zurück zur Galerie' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Als Hintergrundbild festlegen' }),
    ).toBeInTheDocument();
  });
});
