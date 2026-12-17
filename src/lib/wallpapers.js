// src/lib/wallpapers.js

export const CANONICAL_DEFAULT_WALLPAPER = '/backgrounds/orbit-default.webp';

export const DEFAULT_WALLPAPERS = [
  CANONICAL_DEFAULT_WALLPAPER,
  '/backgrounds/orbit-default1.webp',
];

export const LEGACY_WALLPAPER_MAP = {
  '/backgrounds/orbit-default.jpg': CANONICAL_DEFAULT_WALLPAPER,
  '/backgrounds/orbitos-default.jpg': CANONICAL_DEFAULT_WALLPAPER,
  '/backgrounds/orbit-default1.jpg': '/backgrounds/orbit-default1.webp',
};

// A photo from the user's files (set from the Photos app) is also a valid
// wallpaper: it is served by GET /api/files/[id].
const USER_PHOTO_WALLPAPER = /^\/api\/files\/[a-f0-9]{24}$/i;

export function migrateWallpaperPath(value) {
  if (typeof value !== 'string') return value;
  return LEGACY_WALLPAPER_MAP[value] || value;
}

export function isValidWallpaper(value) {
  return (
    typeof value === 'string' &&
    (DEFAULT_WALLPAPERS.includes(value) || USER_PHOTO_WALLPAPER.test(value))
  );
}
