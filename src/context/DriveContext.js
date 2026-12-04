// src/context/DriveContext.js

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  cacheDriveFiles,
  getCachedDriveFiles,
  clearDriveCache,
} from '@/lib/driveCache';

const DriveContext = createContext();

export function DriveProvider({ children }) {
  const [isConnected, setIsConnected] = useState(false);
  const [isDriveFilesAvailable, setIsDriveFilesAvailable] = useState(false);
  const [files, setFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [userEmail, setUserEmail] = useState(null);

  const loadCachedFiles = async () => {
    const cachedFiles = await getCachedDriveFiles();
    setFiles(cachedFiles);
  };

  const syncFiles = useCallback(async () => {
    setIsLoading(true);
    try {
      // Connection state comes from the OAuth session only.
      const authCheckResponse = await fetch('/api/auth/google/me');
      if (!authCheckResponse.ok) {
        throw new Error('Not authenticated');
      }
      const userData = await authCheckResponse.json();
      setUserEmail(userData.email);
      setIsConnected(true);

      // The Drive file listing route is not available yet, so a failure here
      // must not mark the whole account as disconnected.
      try {
        const filesResponse = await fetch('/api/files/gdrive');
        if (!filesResponse.ok) {
          throw new Error('Drive file listing is unavailable');
        }
        const driveFiles = await filesResponse.json();
        setFiles(driveFiles);
        setIsDriveFilesAvailable(true);
        await cacheDriveFiles(driveFiles);
      } catch (filesError) {
        setIsDriveFilesAvailable(false);
        await loadCachedFiles();
      }
    } catch (error) {
      // Only a missing OAuth session disconnects the account.
      setIsConnected(false);
      setIsDriveFilesAvailable(false);
      setUserEmail(null);
      await loadCachedFiles();
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    syncFiles();
  }, [syncFiles]);

  const connectToDrive = () => {
    window.location.href = '/api/auth/google/login';
  };

  const disconnectFromDrive = async () => {
    await fetch('/api/auth/google/logout');
    await clearDriveCache();
    setIsConnected(false);
    setIsDriveFilesAvailable(false);
    setUserEmail(null);
    setFiles([]);
  };

  const value = {
    isConnected,
    isDriveFilesAvailable,
    files,
    isLoading,
    userEmail,
    connectToDrive,
    disconnectFromDrive,
    syncFiles,
  };

  return (
    <DriveContext.Provider value={value}>{children}</DriveContext.Provider>
  );
}

export function useDrive() {
  return useContext(DriveContext);
}
