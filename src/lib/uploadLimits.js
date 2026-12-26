// Shared by the upload routes and the apps that check a file before sending it.
// No server imports here, so the browser bundle can use it too.

/** Largest file anyone can store, whatever their own limit (#128). */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** The old User.permissions.maxFileSize default, raised by the #128 migration. */
export const OLD_DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Types that go to GridFS through POST /api/files/upload. */
const BINARY_UPLOAD_TYPE = /^(audio|image)\/[\w.+-]+$/i;

export function isBinaryUploadType(mimeType) {
  return typeof mimeType === 'string' && BINARY_UPLOAD_TYPE.test(mimeType);
}

/**
 * The largest file this user may store: their `permissions.maxFileSize`,
 * never above MAX_UPLOAD_BYTES. A missing or broken value falls back to the
 * global cap, so a bad document can't lock someone out of uploading.
 */
export function maxUploadBytesFor(user) {
  const own = Number(user?.permissions?.maxFileSize);
  if (!Number.isFinite(own) || own <= 0) return MAX_UPLOAD_BYTES;
  return Math.min(Math.floor(own), MAX_UPLOAD_BYTES);
}

/** "10 MB", for messages. */
export function formatMegabytes(bytes) {
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}
