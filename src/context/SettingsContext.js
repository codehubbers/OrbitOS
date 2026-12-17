// src/context/SettingsContext.js

import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  CANONICAL_DEFAULT_WALLPAPER,
  DEFAULT_WALLPAPERS,
  isValidWallpaper,
  migrateWallpaperPath,
} from '@/lib/wallpapers';

export { isValidWallpaper };

// Ensure the context is created
const SettingsContext = createContext();

export function SettingsProvider({ children }) {
  const { user } = useAuth();
  const [wallpaper, setWallpaper] = useState(CANONICAL_DEFAULT_WALLPAPER);
  const migratedKeyRef = useRef(null);

  useEffect(() => {
    const rawSaved = localStorage.getItem('orbitos_wallpaper');
    const migrated = migrateWallpaperPath(rawSaved);
    if (isValidWallpaper(migrated)) {
      if (migrated !== rawSaved) {
        localStorage.setItem('orbitos_wallpaper', migrated);
      }
      setWallpaper(migrated);
    }
  }, []);

  useEffect(() => {
    const serverRaw = user?.preferences?.wallpaper;
    if (!serverRaw) return;

    const migratedServer = migrateWallpaperPath(serverRaw);
    if (!isValidWallpaper(migratedServer)) return;

    const localRaw = localStorage.getItem('orbitos_wallpaper');
    const migratedLocal = migrateWallpaperPath(localRaw);

    if (!isValidWallpaper(migratedLocal) || migratedServer !== serverRaw) {
      localStorage.setItem('orbitos_wallpaper', migratedServer);
      setWallpaper(migratedServer);
    }

    const migrationKey = `${user?.id || user?._id || ''}:${serverRaw}`;
    if (
      migratedServer !== serverRaw &&
      migratedKeyRef.current !== migrationKey
    ) {
      migratedKeyRef.current = migrationKey;
      fetch('/api/users/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences: { wallpaper: migratedServer } }),
      })
        .then((res) => {
          if (!res.ok) {
            migratedKeyRef.current = null;
          }
        })
        .catch((error) => {
          migratedKeyRef.current = null;
          console.error('Failed to persist migrated wallpaper:', error);
        });
    }
  }, [user?.id, user?._id, user?.preferences?.wallpaper]);

  const changeWallpaper = async (newWallpaper) => {
    const normalized = migrateWallpaperPath(newWallpaper);
    // Save locally first
    localStorage.setItem('orbitos_wallpaper', normalized);
    setWallpaper(normalized);

    // Save to server
    try {
      await fetch('/api/users/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ preferences: { wallpaper: normalized } }),
      });
    } catch (error) {
      console.error('Failed to save preferences to server:', error);
    }
  };

  const value = {
    wallpaper,
    changeWallpaper,
    availableWallpapers: DEFAULT_WALLPAPERS,
  };

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

// Ensure the custom hook is exported and uses the correct context.
export function useSettings() {
  return useContext(SettingsContext);
}
