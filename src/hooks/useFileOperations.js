import { useState, useCallback } from 'react';

const DRIVE_API = '/api/files/gdrive';

async function request(url, options, failMessage) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(failMessage);
  return res.json();
}

const jsonBody = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

// Reads and writes files in the user's Google Drive app folder.
export const useFileOperations = () => {
  const [isLoading, setIsLoading] = useState(false);

  const run = useCallback(async (work) => {
    setIsLoading(true);
    try {
      return await work();
    } finally {
      setIsLoading(false);
    }
  }, []);

  const createFile = useCallback(
    (name, content = '') =>
      run(() =>
        request(
          DRIVE_API,
          jsonBody('POST', { name, content }),
          'Failed to create file',
        ),
      ),
    [run],
  );

  const updateFile = useCallback(
    (id, updates) =>
      run(() =>
        request(
          DRIVE_API,
          jsonBody('PUT', { id, ...updates }),
          'Failed to update file',
        ),
      ),
    [run],
  );

  const deleteFile = useCallback(
    (id) =>
      run(() =>
        request(
          `${DRIVE_API}?id=${encodeURIComponent(id)}`,
          { method: 'DELETE' },
          'Failed to delete file',
        ),
      ),
    [run],
  );

  const getFiles = useCallback(
    () => run(() => request(DRIVE_API, undefined, 'Failed to get files')),
    [run],
  );

  const getFile = useCallback(
    (id) =>
      run(() =>
        request(
          `${DRIVE_API}?id=${encodeURIComponent(id)}`,
          undefined,
          'Failed to open file',
        ),
      ),
    [run],
  );

  return {
    createFile,
    updateFile,
    deleteFile,
    getFiles,
    getFile,
    isLoading,
  };
};
