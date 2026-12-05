// src/system/services/FileAssociations.js
//
// Which built-in app opens a file from the File Manager. Keep this list small
// and explicit: one entry per app, matched by mime type or file extension.

import AppRegistry from './AppRegistry';

// Only the image types GET /api/files/[id] serves inline. SVG is left out on
// purpose: the file API sends it as text/plain so it can never run script.
export const IMAGE_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
];
const IMAGE_MIME = /^image\/(png|jpe?g|gif|webp|avif)$/i;

export function isImageFile(file) {
  if (!file || file.isDirectory) return false;
  const mime = String(file.mimeType || '')
    .split(';')[0]
    .trim();
  if (IMAGE_MIME.test(mime)) return true;
  const name = String(file.name || '').toLowerCase();
  return IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext));
}

const ASSOCIATIONS = [{ appId: 'photos', matches: isImageFile }];

/** Returns the id of the app that opens `file`, or null if none does. */
export function getAssociatedAppId(file) {
  const match = ASSOCIATIONS.find((a) => a.matches(file));
  return match ? match.appId : null;
}

// Photos reads the requested file on mount (when it wasn't open yet) and
// listens for PHOTOS_OPEN_EVENT when it already is.
export const PHOTOS_OPEN_EVENT = 'photos-open';
let pendingPhotoId = null;

/** Returns the file id Photos was asked to show, once. */
export function takePendingPhoto() {
  const id = pendingPhotoId;
  pendingPhotoId = null;
  return id;
}

/**
 * Opens `file` in its associated app. Returns false when no app handles it,
 * so the caller can fall back to its default action.
 */
export function openFileWithAssociatedApp(
  file,
  dispatch,
  apps = AppRegistry.getAllApps(),
) {
  const appId = getAssociatedAppId(file);
  const app = appId && apps.find((a) => a.id === appId);
  if (!app || typeof dispatch !== 'function') return false;

  if (appId === 'photos') {
    pendingPhotoId = String(file._id || file.id);
    window.dispatchEvent(
      new CustomEvent(PHOTOS_OPEN_EVENT, {
        detail: { fileId: pendingPhotoId },
      }),
    );
  }
  dispatch({ type: 'OPEN_APP', payload: app });
  dispatch({ type: 'SET_ACTIVE_APP', payload: app.id });
  return true;
}
