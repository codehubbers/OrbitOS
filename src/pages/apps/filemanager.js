// src/pages/apps/filemanager.js

import React, { useState, useEffect, useRef } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { getThemePresentation } from '@/themes/themePresentation';
import { useDrive } from '@/context/DriveContext';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { useContextMenu } from '@/context/ContextMenuContext';
import { useI18n } from '@/context/I18nContext';
import {
  getAssociatedAppId,
  openFileWithAssociatedApp,
} from '@/system/services/FileAssociations';
import {
  formatBytes,
  formatMegabytes,
  isBinaryUploadType,
  maxUploadBytesFor,
} from '@/lib/uploadLimits';

// Reads a File into a base64 data URL so content survives the JSON round trip
// to POST /api/files. Audio and images skip this and stream to GridFS (#128).
export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Sends a picked file. Audio and images stream to GridFS as
 * multipart/form-data (#128); anything else stays a data URL in the File
 * document, where text keeps being editable.
 */
export async function sendFile(file) {
  if (isBinaryUploadType(file.type)) {
    const form = new FormData();
    form.append('file', file, file.name);
    return fetch('/api/files/upload', { method: 'POST', body: form });
  }
  return fetch('/api/files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: file.name,
      content: await readFileAsDataUrl(file),
      ...(file.type ? { mimeType: file.type } : {}),
    }),
  });
}

const FileItem = ({
  item,
  source,
  theme,
  onDownload,
  onShare,
  onDelete,
  onOpen,
  currentUserId,
}) => {
  const { openMenu } = useContextMenu();
  const { t } = useI18n();
  const isGdrive = source === 'gdrive';
  const icon = isGdrive ? (
    <img src={item.iconLink} alt="" className="w-5 h-5" />
  ) : (
    '📄'
  );

  const isDirectory = item.isDirectory;

  // Get the correct file ID - use item.id for Google Drive, item._id for local files
  const fileId = item.id || item._id;

  // Check if current user is the owner (for local files)
  const isOwner = !isGdrive && item.owner && item.owner._id === currentUserId;

  // Local files with an associated app (images -> Photos) open on double-click.
  const canOpen = !isGdrive && !isDirectory && !!getAssociatedAppId(item);

  // Right-click menu (#94): the same actions as the row's buttons.
  const menuItems = isGdrive
    ? [
        {
          label: t('fileManager.open'),
          onClick: () =>
            window.open(item.webViewLink, '_blank', 'noopener,noreferrer'),
        },
      ]
    : isDirectory
      ? [{ label: t('fileManager.noActions'), disabled: true }]
      : [
          ...(canOpen
            ? [
                {
                  label: t('fileManager.open'),
                  onClick: () => onOpen(item),
                },
              ]
            : []),
          {
            label: t('fileManager.download'),
            onClick: () => onDownload(fileId, item.name),
          },
          {
            label: t('fileManager.share'),
            onClick: () => onShare(fileId, item.name),
          },
          {
            label: t(isOwner ? 'fileManager.delete' : 'fileManager.unshare'),
            onClick: () => onDelete(fileId, item.name, isOwner),
          },
        ];

  return (
    <li
      className={`flex justify-between items-center p-2 rounded ${theme.app.button_subtle_hover}`}
      onDoubleClick={canOpen ? () => onOpen(item) : undefined}
      onContextMenu={(e) => openMenu(e, menuItems, { label: item.name })}
    >
      <div className="flex items-center gap-3 flex-1 font-mono truncate">
        {icon}
        <span
          dir="auto"
          title={item.name}
          style={{ color: isDirectory ? '#3b82f6' : undefined }}
        >
          {item.name}
          {isDirectory ? '/' : ''}
          {!isGdrive && !isOwner && (
            <span className="text-xs text-gray-500 ms-2">(Shared)</span>
          )}
        </span>
      </div>
      <div className="flex gap-2">
        {isGdrive ? (
          <a
            href={item.webViewLink}
            target="_blank"
            rel="noopener noreferrer"
            className={`px-3 py-1 text-sm rounded ${theme.app.button}`}
          >
            Open
          </a>
        ) : (
          !isDirectory && (
            <>
              {canOpen && (
                <button
                  onClick={() => onOpen(item)}
                  className={`px-2 py-1 text-sm rounded ${theme.app.button}`}
                  title="Open File"
                  aria-label={`Open ${item.name}`}
                >
                  Open
                </button>
              )}
              <button
                onClick={() => onDownload(fileId, item.name)}
                className={`px-2 py-1 text-sm rounded ${theme.app.button}`}
                title="Download File"
              >
                Download
              </button>
              <button
                onClick={() => onShare(fileId, item.name)} // FIXED: Pass fileId
                className={`px-2 py-1 text-sm rounded ${theme.app.button}`}
                title="Share File"
              >
                Share
              </button>
              <button
                onClick={() => onDelete(fileId, item.name, isOwner)} // Also fixed delete
                className={`px-2 py-1 text-sm rounded ${
                  isOwner
                    ? 'bg-red-500 hover:bg-red-600 text-white'
                    : 'bg-orange-500 hover:bg-orange-600 text-white'
                }`}
                title={isOwner ? 'Delete File' : 'Unshare File'}
              >
                {isOwner ? 'Delete' : 'Unshare'}
              </button>
            </>
          )
        )}
      </div>
    </li>
  );
};

const StatusMessage = ({ children }) => (
  <div className="flex flex-col items-center justify-center h-full text-center">
    <p className="text-gray-500 italic">{children}</p>
  </div>
);

export default function FileManagerApp() {
  const { theme } = useTheme();
  const { user: currentUser } = useAuth(); // Get current user from auth context
  const { dispatch } = useApp();
  const { t } = useI18n();
  const [activeSource, setActiveSource] = useState('gdrive');
  const [localItems, setLocalItems] = useState([]);
  const [storage, setStorage] = useState(null);
  const [isLoadingLocal, setIsLoadingLocal] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const notificationTimerRef = useRef(null);
  const { storageBar } = getThemePresentation(theme?.id);

  // --- THIS IS THE FIX ---
  // We get syncFiles from the context, so it's defined and can be used.
  const {
    isConnected: isDriveConnected,
    isDriveFilesAvailable,
    files: driveFiles,
    isLoading: isDriveLoading,
    syncFiles,
    connectToDrive,
  } = useDrive();

  useEffect(() => {
    return () => {
      if (notificationTimerRef.current) {
        clearTimeout(notificationTimerRef.current);
      }
    };
  }, []);

  const showNotification = (message, type) => {
    if (notificationTimerRef.current) {
      clearTimeout(notificationTimerRef.current);
    }
    if (type === 'success') {
      setError(null);
      setSuccess(message);
      notificationTimerRef.current = setTimeout(() => setSuccess(null), 3000);
    } else {
      setSuccess(null);
      setError(message);
      notificationTimerRef.current = setTimeout(() => setError(null), 6000);
    }
  };

  const fetchLocalItems = async () => {
    setIsLoadingLocal(true);
    setError(null);
    try {
      const res = await fetch('/api/files?meta=1');
      if (!res.ok) {
        // Expected states (signed out, no database in local dev): show a
        // message instead of throwing, which Next.js dev turns into an overlay.
        setError(
          res.status === 401
            ? 'Sign in to see your files.'
            : res.status === 503
              ? "File storage isn't available right now. If you're running OrbitOS locally, check MONGODB_URI."
              : `Couldn't load your files (error ${res.status}).`,
        );
        setLocalItems([]);
        setStorage(null);
        return;
      }
      const data = await res.json();
      setLocalItems(data.files || []);
      setStorage(data.storage ?? null);
    } catch (error) {
      console.warn('Failed to load files:', error);
      setError("Couldn't reach the server to load your files.");
      setLocalItems([]);
      setStorage(null);
    } finally {
      setIsLoadingLocal(false);
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const maxBytes = maxUploadBytesFor(currentUser);
    if (file.size > maxBytes) {
      showNotification(
        `"${file.name}" is too large. The limit is ${formatMegabytes(maxBytes)}.`,
        'error',
      );
      event.target.value = '';
      return;
    }

    setIsUploading(true);
    try {
      const res = await sendFile(file);
      if (res.status === 413 || res.status === 403) {
        // The server's limit or storage quota, including remaining space.
        const body = await res.json().catch(() => ({}));
        if (typeof body.quotaBytes === 'number') {
          setStorage((prev) => ({
            usedBytes:
              typeof body.usedBytes === 'number'
                ? body.usedBytes
                : (prev?.usedBytes ?? 0),
            quotaBytes: body.quotaBytes,
            remainingBytes:
              typeof body.remainingBytes === 'number' ? body.remainingBytes : 0,
          }));
        }
        showNotification(
          body.error ||
            (res.status === 413
              ? `"${file.name}" is too large.`
              : 'File upload failed'),
          'error',
        );
        return;
      }
      if (!res.ok) {
        throw new Error('Upload failed');
      }
      await fetchLocalItems();
      showNotification('File uploaded successfully', 'success');
    } catch (error) {
      console.error('Upload failed:', error);
      showNotification('File upload failed', 'error');
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  };

  const handleDownload = async (fileId, filename) => {
    try {
      // Stream the raw bytes from the file API so binary content (audio,
      // images, PDFs) is not corrupted by a JSON round trip.
      const response = await fetch(`/api/files/${fileId}`);

      if (!response.ok) {
        throw new Error(`Download failed: ${response.status}`);
      }

      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      showNotification(`Downloaded "${filename}" successfully`, 'success');
    } catch (error) {
      console.error('Download failed:', error);
      showNotification(`Download failed: ${error.message}`, 'error');
    }
  };

  const handleShareFile = async (fileId, userEmail, permission) => {
    try {
      const response = await fetch('/api/files/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: fileId, // This is the missing field
          userEmail,
          permission,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        showNotification(data.message, 'success');
      } else {
        throw new Error(data.error || 'Share failed');
      }
    } catch (error) {
      showNotification(error.message, 'error');
    }
  };

  const handleDelete = async (fileId, filename, isOwner) => {
    if (
      !confirm(
        `Are you sure you want to ${isOwner ? 'delete' : 'unshare'} "${filename}"?`,
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/files/${fileId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error || `Failed to ${isOwner ? 'delete' : 'unshare'} file`,
        );
      }

      const result = await response.json();

      setLocalItems((prev) =>
        prev.filter((item) => item.id !== fileId && item._id !== fileId),
      );

      showNotification(result.message, 'success');
      await fetchLocalItems();
    } catch (error) {
      console.error('Delete file failed:', error);
      showNotification(error.message, 'error');
    }
  };

  const handleOpen = (item) => {
    openFileWithAssociatedApp(item, dispatch);
  };

  // Simple share handler that prompts for email
  const handleShareClick = async (fileId, filename) => {
    const userEmail = prompt(`Enter email to share "${filename}" with:`);
    if (!userEmail) return;

    const permission = prompt('Enter permission (view/comment/edit):', 'view');
    if (!permission) return;

    await handleShareFile(fileId, userEmail, permission);
  };

  useEffect(() => {
    if (activeSource === 'local') {
      fetchLocalItems();
    }
  }, [activeSource]);

  // Auto-sync while the Drive listing route is available. Polling a route
  // that is not there yet only produces 404s, so wait for it.
  useEffect(() => {
    if (
      activeSource === 'gdrive' &&
      isDriveConnected &&
      isDriveFilesAvailable
    ) {
      const interval = setInterval(() => {
        syncFiles(false);
      }, 10000);
      return () => clearInterval(interval);
    }
  }, [activeSource, isDriveConnected, isDriveFilesAvailable, syncFiles]);

  const itemsToDisplay = activeSource === 'local' ? localItems : driveFiles;
  const currentLoadingState =
    activeSource === 'local' ? isLoadingLocal : isDriveLoading;

  const renderContent = () => {
    if (currentLoadingState) {
      return <StatusMessage>Loading items...</StatusMessage>;
    }
    if (activeSource === 'gdrive' && !isDriveConnected) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-center p-8">
          <img
            src="/icons/gdrive.png"
            alt="Google Drive"
            className="w-16 h-16 mb-4"
          />
          <h3 className="text-lg font-semibold mb-2">
            Connect to Google Drive
          </h3>
          <p className="text-gray-500 mb-4">
            File Manager uses Google Drive as the default storage. Please
            connect your account to continue.
          </p>
          <button
            onClick={connectToDrive}
            className={`px-6 py-2 ${theme.app.button}`}
          >
            Connect Google Drive
          </button>
        </div>
      );
    }
    if (
      activeSource === 'gdrive' &&
      isDriveConnected &&
      !isDriveFilesAvailable &&
      itemsToDisplay.length === 0
    ) {
      return (
        <StatusMessage>
          Google Drive is connected, but file browsing is not available yet.
        </StatusMessage>
      );
    }
    if (itemsToDisplay.length === 0) {
      return <StatusMessage>This location is empty.</StatusMessage>;
    }
    return (
      <ul className="space-y-1">
        {itemsToDisplay.map((item) => (
          <FileItem
            key={item.id || item._id}
            item={item}
            source={activeSource}
            theme={theme}
            onDownload={handleDownload}
            onShare={handleShareClick}
            onDelete={handleDelete}
            onOpen={handleOpen}
            currentUserId={currentUser?.id}
          />
        ))}
      </ul>
    );
  };

  return (
    <div
      className={`h-full flex flex-col p-4 ${theme.app.bg} ${theme.app.text}`}
    >
      {error && (
        <div role="alert" className="mb-4 p-2 bg-red-600 text-white rounded-lg">
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="mb-4 p-2 bg-green-600 text-white rounded-lg"
        >
          {success}
        </div>
      )}

      <div className="flex justify-between items-center mb-4">
        <h2 className="text-2xl font-semibold">File Manager</h2>
        <div className="flex gap-2">
          {activeSource === 'local' && (
            <>
              <input
                type="file"
                id="fileUpload"
                onChange={handleFileUpload}
                className="hidden"
              />
              <label
                htmlFor="fileUpload"
                className={`px-3 py-2 text-sm cursor-pointer rounded ${theme.app.button} ${isUploading ? 'opacity-50' : ''}`}
                title="Upload"
              >
                {isUploading ? '⏳' : '📤'}
              </label>
            </>
          )}
          {(activeSource === 'local' ||
            (activeSource === 'gdrive' && isDriveConnected)) && (
            <button
              onClick={() =>
                activeSource === 'gdrive' ? syncFiles(true) : fetchLocalItems()
              }
              className={`p-2 rounded ${theme.app.button}`}
              title="Refresh"
            >
              🔄
            </button>
          )}
        </div>
      </div>
      <div className="flex-grow flex gap-4 overflow-hidden">
        {/* Sidebar */}
        <div
          className={`w-48 flex-shrink-0 p-2 border rounded ${theme.app.table}`}
        >
          <h3 className="font-bold mb-2">Locations</h3>
          <ul className="space-y-1">
            <li>
              <button
                onClick={() => setActiveSource('local')}
                className={`w-full text-start px-2 py-1 rounded ${activeSource === 'local' ? 'bg-blue-500 text-white' : theme.app.button_subtle_hover}`}
              >
                Local Files
              </button>
            </li>
            <li>
              <button
                onClick={() => setActiveSource('gdrive')}
                className={`w-full text-start px-2 py-1 rounded ${activeSource === 'gdrive' ? 'bg-blue-500 text-white' : theme.app.button_subtle_hover}`}
              >
                Google Drive {!isDriveConnected && '(Not Connected)'}
              </button>
            </li>
          </ul>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-grow border rounded p-2 shadow-inner overflow-y-auto">
            {renderContent()}
          </div>
          {activeSource === 'local' && storage && (
            <div
              className={`mt-2 px-3 py-2 border rounded text-xs ${theme.app.table}`}
            >
              <div className="flex justify-between items-center gap-2 mb-1">
                <span>{t('fileManager.storageLabel')}</span>
                <span dir="auto" className={theme.app.text}>
                  {storage.quotaBytes === 0
                    ? t('fileManager.storageDisabled', {
                        used: formatBytes(storage.usedBytes),
                      })
                    : t('fileManager.storageUsage', {
                        used: formatBytes(storage.usedBytes),
                        quota: formatBytes(storage.quotaBytes),
                      })}
                </span>
              </div>
              {storage.quotaBytes > 0 && (
                <div
                  role="progressbar"
                  aria-label={t('fileManager.storageLabel')}
                  aria-valuemin={0}
                  aria-valuemax={storage.quotaBytes}
                  aria-valuenow={Math.min(
                    storage.usedBytes,
                    storage.quotaBytes,
                  )}
                  aria-valuetext={t('fileManager.storageUsage', {
                    used: formatBytes(storage.usedBytes),
                    quota: formatBytes(storage.quotaBytes),
                  })}
                  className="w-full h-2 rounded border overflow-hidden"
                  style={{
                    backgroundColor: storageBar.trackBackground,
                    borderColor: storageBar.trackBorder,
                  }}
                >
                  <div
                    className="h-full transition-all"
                    style={{
                      backgroundColor:
                        storage.usedBytes >= storage.quotaBytes
                          ? storageBar.fillDanger
                          : storage.usedBytes / storage.quotaBytes >= 0.8
                            ? storageBar.fillWarning
                            : storageBar.fillNormal,
                      width: `${Math.min(
                        100,
                        Math.floor(
                          (storage.usedBytes / storage.quotaBytes) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
