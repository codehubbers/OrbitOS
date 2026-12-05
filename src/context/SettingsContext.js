// src/context/SettingsContext.js

import { createContext, useContext, useState, useEffect } from 'react';

// A list of your default wallpapers located in /public/backgrounds
const defaultWallpapers = [
  '/backgrounds/orbit-default.jpg',
  '/backgrounds/orbit-default1.jpg',
];

// A photo from the user's files (set from the Photos app) is also a valid
// wallpaper: it is served by GET /api/files/[id].
const USER_PHOTO_WALLPAPER = /^\/api\/files\/[a-f0-9]{24}$/i;

export function isValidWallpaper(value) {
  return (
    typeof value === 'string' &&
    (defaultWallpapers.includes(value) || USER_PHOTO_WALLPAPER.test(value))
  );
}

// Ensure the context is created
const SettingsContext = createContext();

export function SettingsProvider({ children }) {
  const [wallpaper, setWallpaper] = useState(defaultWallpapers[0]);

  useEffect(() => {
    const savedWallpaper = localStorage.getItem('orbitos_wallpaper');
    if (isValidWallpaper(savedWallpaper)) {
      setWallpaper(savedWallpaper);
    }
  }, []);

  const changeWallpaper = async (newWallpaper) => {
    // Save locally first
    localStorage.setItem('orbitos_wallpaper', newWallpaper);
    setWallpaper(newWallpaper);

    // Save to server
    try {
      await fetch('/api/users/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ preferences: { wallpaper: newWallpaper } }),
      });
    } catch (error) {
      console.error('Failed to save preferences to server:', error);
    }
  };

  // --- CRITICAL PART ---
  // Ensure you are creating this 'value' object and passing it to the provider.
  const value = {
    wallpaper,
    changeWallpaper,
    availableWallpapers: defaultWallpapers,
  };

  return (
    // And that the 'value' object is passed here.
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

// Ensure the custom hook is exported and uses the correct context.
export function useSettings() {
  return useContext(SettingsContext);
}
