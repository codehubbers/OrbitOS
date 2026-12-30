// POST /api/files/upload: uploads one binary file (audio or image) as
// multipart/form-data and streams it into GridFS (#128).
//
// This is its own route, not a branch of POST /api/files, because Next.js
// turns the body parser off per route file: /api/files still needs it to read
// the JSON that saves text files, while here the body must stay a raw stream
// so a 50 MB song never sits whole in memory.
import multer from 'multer';
import dbConnect from '@/lib/mongodb';
import { verifyToken } from '@/lib/auth';
import { isAuthError } from '@/lib/authErrors';
import { deleteStoredBytes, gridfsStorage } from '@/lib/gridfs';
import {
  UPLOADS_OFF,
  formatMegabytes,
  isBinaryUploadType,
  maxStorageBytesFor,
  maxUploadBytesFor,
} from '@/lib/uploadLimits';
import {
  getUserStorageSummary,
  quotaExceededPayload,
} from '@/lib/storageQuota';
import File from '@/models/File';
import { isValidMimeType } from './index';

export const config = {
  api: { bodyParser: false },
};

const MAX_NAME_LENGTH = 255;

// Room for the multipart boundaries and part headers around the file.
const MULTIPART_OVERHEAD = 64 * 1024;

const storage = gridfsStorage();

/**
 * Reads the one "file" part into GridFS. The size limit is the user's own
 * (permissions.maxFileSize), so the multer instance is built per request.
 * Text files are refused here: they keep going through POST /api/files,
 * where they stay editable.
 */
function readUpload(req, res, maxBytes) {
  const receive = multer({
    storage,
    limits: { fileSize: maxBytes, files: 1, fields: 0, parts: 1 },
    fileFilter(request, file, accept) {
      accept(
        null,
        isValidMimeType(file.mimetype) && isBinaryUploadType(file.mimetype),
      );
    },
  }).single('file');
  return new Promise((resolve, reject) => {
    receive(req, res, (error) => (error ? reject(error) : resolve(req.file)));
  });
}

function tooLarge(res, maxBytes) {
  return res.status(413).json({
    error: `File is too large: the limit is ${formatMegabytes(maxBytes)}`,
    maxBytes,
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await dbConnect();
  } catch (error) {
    console.error('Upload API: database unavailable:', error.message);
    return res.status(503).json({ error: 'File storage is unavailable' });
  }

  // Check the session before reading a single byte of the body.
  let user;
  try {
    user = await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Not signed in' });
    }
    console.error('Upload API: could not verify session:', error.message);
    return res.status(500).json({ error: 'Failed to verify session' });
  }

  const maxBytes = maxUploadBytesFor(user);
  if (maxBytes === 0) {
    return res.status(403).json({ error: UPLOADS_OFF, maxBytes });
  }

  const quotaBytes = maxStorageBytesFor(user);
  if (quotaBytes === 0) {
    return res.status(403).json({ error: UPLOADS_OFF, quotaBytes });
  }

  let storageSummary;
  try {
    storageSummary = await getUserStorageSummary(user);
  } catch (error) {
    console.error('Upload API: could not check storage quota:', error.message);
    return res.status(500).json({ error: 'Failed to check storage quota' });
  }

  const remainingBytes = Math.floor(Math.max(0, storageSummary.remainingBytes));
  if (remainingBytes === 0) {
    return res.status(413).json(quotaExceededPayload(storageSummary));
  }

  const effectiveLimit = Math.min(maxBytes, remainingBytes);
  const limitedByQuota = remainingBytes < maxBytes;
  const overLimit = () =>
    limitedByQuota
      ? res.status(413).json(quotaExceededPayload(storageSummary))
      : tooLarge(res, maxBytes);

  // A declared size over the limit is refused before anything is stored.
  const declared = Number(req.headers['content-length']);
  if (
    Number.isFinite(declared) &&
    declared > effectiveLimit + MULTIPART_OVERHEAD
  ) {
    return overLimit();
  }

  let file;
  try {
    file = await readUpload(req, res, effectiveLimit);
  } catch (error) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return overLimit();
    }
    if (
      error.name === 'MulterError' ||
      /multipart|boundary/i.test(error.message)
    ) {
      return res.status(400).json({ error: 'Send one file in a "file" field' });
    }
    console.error('Upload API: could not store file:', error.message);
    return res.status(500).json({ error: 'Failed to upload file' });
  }

  if (!file) {
    // Either no "file" part, or fileFilter refused its type.
    return res
      .status(415)
      .json({ error: 'Send one audio or image file in a "file" field' });
  }

  const name = file.originalname.trim();
  if (!name || name.length > MAX_NAME_LENGTH) {
    try {
      await deleteStoredBytes(file.gridfsId);
    } catch (cleanupError) {
      console.error(
        'Upload API: could not remove rejected file:',
        cleanupError.message,
      );
    }
    return res.status(400).json({ error: 'Invalid file name' });
  }

  try {
    const created = await File.create({
      name,
      owner: user._id,
      mimeType: file.mimetype.toLowerCase(),
      gridfsId: file.gridfsId,
      size: file.size,
    });
    return res.status(201).json({ message: 'File created', file: created });
  } catch (error) {
    // No document points at the bytes: remove them rather than orphan them.
    try {
      await deleteStoredBytes(file.gridfsId);
    } catch (cleanupError) {
      console.error(
        'Upload API: could not remove orphaned file:',
        cleanupError.message,
      );
    }
    console.error('Upload API: could not save file:', error.message);
    return res.status(500).json({ error: 'Failed to save file' });
  }
}
