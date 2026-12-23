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
import { MAX_UPLOAD_BYTES } from '@/lib/uploadLimits';
import File from '@/models/File';
import { isValidMimeType } from './index';

export const config = {
  api: { bodyParser: false },
};

// Text files keep going through POST /api/files, where they stay editable.
const BINARY_TYPE = /^(audio|image)\//i;

const MAX_NAME_LENGTH = 255;

const receive = multer({
  storage: gridfsStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0, parts: 1 },
  fileFilter(req, file, accept) {
    accept(
      null,
      isValidMimeType(file.mimetype) && BINARY_TYPE.test(file.mimetype),
    );
  },
}).single('file');

function readUpload(req, res) {
  return new Promise((resolve, reject) => {
    receive(req, res, (error) => (error ? reject(error) : resolve(req.file)));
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

  // A declared size over the cap is refused before anything is stored.
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > MAX_UPLOAD_BYTES + 64 * 1024) {
    return res.status(413).json({ error: 'File is too large' });
  }

  let file;
  try {
    file = await readUpload(req, res);
  } catch (error) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File is too large' });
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
    await deleteStoredBytes(file.gridfsId);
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
    await deleteStoredBytes(file.gridfsId);
    console.error('Upload API: could not save file:', error.message);
    return res.status(500).json({ error: 'Failed to save file' });
  }
}
