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

const REDUCE_MOTION_STORAGE_KEY = 'orbitos_reduce_motion';

// Ensure the context is created
const SettingsContext = createContext();

export function SettingsProvider({ children }) {
  const { user } = useAuth();
  const [wallpaper, setWallpaper] = useState(CANONICAL_DEFAULT_WALLPAPER);
  const [reduceMotion, setReduceMotion] = useState(false);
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

    const savedReduceMotion = localStorage.getItem(REDUCE_MOTION_STORAGE_KEY);
    if (savedReduceMotion === 'true' || savedReduceMotion === 'false') {
      setReduceMotion(savedReduceMotion === 'true');
    }
  }, []);

  useEffect(() => {
    if (typeof user?.preferences?.reduceMotion !== 'boolean') return;
    localStorage.setItem(
      REDUCE_MOTION_STORAGE_KEY,
      String(user.preferences.reduceMotion),
    );
    setReduceMotion(user.preferences.reduceMotion);
  }, [user?.preferences?.reduceMotion]);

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

  const changeReduceMotion = async (enabled) => {
    const next = Boolean(enabled);
    localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, String(next));
    setReduceMotion(next);

    if (!user) return;
    try {
      await fetch('/api/users/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ preferences: { reduceMotion: next } }),
      });
    } catch (error) {
      console.error('Failed to save reduceMotion preference to server:', error);
    }
  };

  const value = {
    wallpaper,
    changeWallpaper,
    reduceMotion,
    changeReduceMotion,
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
