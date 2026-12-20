/**
 * @fileoverview Tests for #237: canonical WebP wallpaper defaults, legacy path
 * migration, server hydration, and cache-control headers.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { SettingsProvider, useSettings } from '@/context/SettingsContext';
import {
  CANONICAL_DEFAULT_WALLPAPER,
  DEFAULT_WALLPAPERS,
  isValidWallpaper,
  migrateWallpaperPath,
} from '@/lib/wallpapers';
import { getLocalAdminUser } from '@/lib/auth';
import nextConfig from '../next.config';

jest.mock('@/models/User', () => ({}));

let mockUser = null;
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

function Probe() {
  const { wallpaper, availableWallpapers } = useSettings();
  return (
    <div>
      <span data-testid="wallpaper">{wallpaper}</span>
      <span data-testid="count">{availableWallpapers.length}</span>
    </div>
  );
}

describe('wallpaper migration and canonical defaults (#237)', () => {
  beforeEach(() => {
    mockUser = null;
    localStorage.clear();
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({}) }),
    );
  });

  afterEach(() => {
    delete global.fetch;
  });

  it('maps all three legacy JPG paths to their WebP equivalents idempotently', () => {
    expect(migrateWallpaperPath('/backgrounds/orbit-default.jpg')).toBe(
      '/backgrounds/orbit-default.webp',
    );
    expect(migrateWallpaperPath('/backgrounds/orbitos-default.jpg')).toBe(
      '/backgrounds/orbit-default.webp',
    );
    expect(migrateWallpaperPath('/backgrounds/orbit-default1.jpg')).toBe(
      '/backgrounds/orbit-default1.webp',
    );
    expect(migrateWallpaperPath('/backgrounds/orbit-default.webp')).toBe(
      '/backgrounds/orbit-default.webp',
    );
    expect(isValidWallpaper(CANONICAL_DEFAULT_WALLPAPER)).toBe(true);
    expect(DEFAULT_WALLPAPERS).toEqual([
      '/backgrounds/orbit-default.webp',
      '/backgrounds/orbit-default1.webp',
    ]);
  });

  it('uses the same canonical WebP default in local-admin auth', () => {
    expect(getLocalAdminUser().preferences.wallpaper).toBe(
      CANONICAL_DEFAULT_WALLPAPER,
    );
  });

  it('migrates legacy localStorage wallpaper on mount and persists the WebP path', () => {
    localStorage.setItem(
      'orbitos_wallpaper',
      '/backgrounds/orbitos-default.jpg',
    );
    render(
      <SettingsProvider>
        <Probe />
      </SettingsProvider>,
    );
    expect(screen.getByTestId('wallpaper')).toHaveTextContent(
      '/backgrounds/orbit-default.webp',
    );
    expect(localStorage.getItem('orbitos_wallpaper')).toBe(
      '/backgrounds/orbit-default.webp',
    );
  });

  it('migrates legacy server preference without reintroducing .jpg and persists once', async () => {
    localStorage.setItem(
      'orbitos_wallpaper',
      '/backgrounds/orbit-default.webp',
    );
    mockUser = {
      id: 'u1',
      preferences: { wallpaper: '/backgrounds/orbit-default1.jpg' },
    };

    render(
      <SettingsProvider>
        <Probe />
      </SettingsProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('wallpaper')).toHaveTextContent(
        '/backgrounds/orbit-default1.webp',
      );
    });
    expect(localStorage.getItem('orbitos_wallpaper')).toBe(
      '/backgrounds/orbit-default1.webp',
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/users/preferences',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          preferences: { wallpaper: '/backgrounds/orbit-default1.webp' },
        }),
      }),
    );
  });

  it('sets immutable cache headers for WebP wallpapers and must-revalidate for icons/sounds', async () => {
    const rules = await nextConfig.headers();
    const bySource = Object.fromEntries(
      rules.map((r) => [r.source, r.headers]),
    );

    expect(bySource['/backgrounds/:path*.webp']).toEqual([
      { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
    ]);
    expect(bySource['/backgrounds/:path*']).toEqual([
      { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
    ]);
    expect(bySource['/icons/:path*']).toEqual([
      { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
    ]);
    expect(bySource['/sounds/:path*']).toEqual([
      { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
    ]);
  });
});
