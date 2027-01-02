// Shared by the upload routes and the apps that check a file before sending it.
// No server imports here, so the browser bundle can use it too.

/** Largest file anyone can store, whatever their own limit (#128). */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** Default per-user total storage quota (#316): 1 GB. */
export const DEFAULT_STORAGE_BYTES = 1024 * 1024 * 1024;

/** Largest total storage quota any user may hold, whatever their own limit (#316). */
export const MAX_STORAGE_BYTES = DEFAULT_STORAGE_BYTES;

/** The old User.permissions.maxFileSize default, raised by the #128 migration. */
export const OLD_DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Types that go to GridFS through POST /api/files/upload. */
const BINARY_UPLOAD_TYPE = /^(audio|image)\/[\w.+-]+$/i;

/** Base64 data URL pattern shared with GET /api/files/[id] and backfill script. */
export const DATA_URL_BASE64 = /^data:([^;,]+)(;[^,]*)?;base64,(.*)$/s;

export function isBinaryUploadType(mimeType) {
  return typeof mimeType === 'string' && BINARY_UPLOAD_TYPE.test(mimeType);
}

function normalizeByteLimit(raw, fallback, cap) {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
    return fallback;
  }
  if (raw === 0) return 0;
  const floored = Math.floor(raw);
  if (floored <= 0) return fallback;
  return Math.min(floored, cap);
}

/**
 * The largest file this user may store: their `permissions.maxFileSize`,
 * never above MAX_UPLOAD_BYTES. 0 turns storing files off. A missing,
 * non-numeric, fractional (< 1), or negative value falls back to the global
 * cap, so a bad document can't lock someone out of uploading.
 */
export function maxUploadBytesFor(user) {
  return normalizeByteLimit(
    user?.permissions?.maxFileSize,
    MAX_UPLOAD_BYTES,
    MAX_UPLOAD_BYTES,
  );
}

/**
 * Total bytes this user may store across owned files: their
 * `permissions.maxStorageBytes`, never above MAX_STORAGE_BYTES. 0 turns
 * storing files off. A missing, non-numeric, fractional (< 1), or negative
 * value falls back to the default quota so a bad document can't lock someone
 * out.
 */
export function maxStorageBytesFor(user) {
  return normalizeByteLimit(
    user?.permissions?.maxStorageBytes,
    DEFAULT_STORAGE_BYTES,
    MAX_STORAGE_BYTES,
  );
}

/**
 * Size of the file a `content` string stands for: the decoded bytes of a
 * base64 data URL (matching GET /api/files/[id]), or the UTF-8 bytes of plain
 * text. Always returns a non-negative integer.
 */
export function storedBytes(content) {
  if (typeof content !== 'string') return 0;
  const dataUrl = DATA_URL_BASE64.exec(content);
  if (!dataUrl) return utf8Length(content);
  return base64ByteLength(dataUrl[3]);
}

// Matches Node's Buffer.from(payload, 'base64').length without Buffer/TextEncoder
// (so browser bundles and jsdom behave identically to the server and backfill).
function base64ByteLength(input) {
  let chars = 0;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code === 61 /* '=' */) break;
    if (
      (code >= 65 && code <= 90) || // A-Z
      (code >= 97 && code <= 122) || // a-z
      (code >= 48 && code <= 57) || // 0-9
      code === 43 || // +
      code === 47 || // /
      code === 45 || // -
      code === 95 // _
    ) {
      chars += 1;
    }
  }
  return Math.floor((chars * 3) / 4);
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

/** The answer when a user's maxFileSize or maxStorageBytes is 0. */
export const UPLOADS_OFF = 'Storing files is turned off for this account';

/** "10 MB", for messages. */
export function formatMegabytes(bytes) {
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

/**
 * Human-readable byte size ("512 B", "1.5 KB", "12.5 MB", "1 GB"). Floors
 * fractional tenths so reported remaining space never exceeds what fits.
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  if (index === 0) return `${Math.floor(value)} B`;
  const floored = Math.floor(value * 10) / 10;
  return `${Number.isInteger(floored) ? floored : floored.toFixed(1)} ${units[index]}`;
}
