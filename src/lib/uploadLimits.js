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
 * never above MAX_UPLOAD_BYTES. 0 turns storing files off. A missing or
 * broken value falls back to the global cap, so a bad document can't lock
 * someone out of uploading.
 */
export function maxUploadBytesFor(user) {
  const raw = user?.permissions?.maxFileSize;
  // Checked before Number(): Number(null) and Number('') are 0 too.
  if (raw === 0) return 0;
  const own = Number(raw);
  if (!Number.isFinite(own) || own <= 0) return MAX_UPLOAD_BYTES;
  return Math.min(Math.floor(own), MAX_UPLOAD_BYTES);
}

/**
 * Size of the file a `content` string stands for: the decoded bytes of a
 * base64 data URL, or the UTF-8 bytes of plain text. The meaning of
 * File.size for files saved as JSON.
 */
export function storedBytes(content) {
  const dataUrl = /^data:[^,]*;base64,(.*)$/s.exec(content);
  if (!dataUrl) return utf8Length(content);
  const base64 = dataUrl[1];
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

// Counted by hand: Buffer is Node only and TextEncoder is missing from the
// jsdom test environment. A lone surrogate counts 3 bytes, as Node encodes it.
function utf8Length(text) {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0);
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/** The answer when a user's maxFileSize is 0, for both upload routes. */
export const UPLOADS_OFF = 'Storing files is turned off for this account';

/** "10 MB", for messages. */
export function formatMegabytes(bytes) {
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}
