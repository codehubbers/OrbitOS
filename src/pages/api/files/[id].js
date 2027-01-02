// src/pages/api/files/[id].js
import dbConnect from '@/lib/mongodb';
import { verifyToken } from '@/lib/auth';
import { isAuthError } from '@/lib/authErrors';
import { deleteStoredBytes, getBucket } from '@/lib/gridfs';
import File from '@/models/File';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

// Only media types that browsers cannot execute are served inline.
// Anything else (text/html, image/svg+xml, application/javascript...) is
// sent as plain text so a shared file can never run script on our origin.
const INLINE_MIME = /^(audio\/[\w.+-]+|image\/(png|jpe?g|gif|webp|avif))$/i;

export function getSafeMimeType(mimeType) {
  const type = String(mimeType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  return INLINE_MIME.test(type) ? type : 'text/plain; charset=utf-8';
}

/** Parses a single `bytes=start-end` Range header. Returns null if invalid. */
export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header || '');
  if (!match || (match[1] === '' && match[2] === '')) return null;
  let start;
  let end;
  if (match[1] === '') {
    // Suffix range: last N bytes
    start = Math.max(size - Number(match[2]), 0);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start > end || start >= size) return null;
  return { start, end };
}

/** Headers shared by every file response, whatever the storage (#120). */
function setFileHeaders(res, contentType) {
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; media-src 'self'; img-src 'self'; sandbox",
  );
  res.setHeader('Cache-Control', 'private, no-cache');
  res.setHeader('Accept-Ranges', 'bytes');
  if (contentType.startsWith('text/plain')) {
    res.setHeader('Content-Disposition', 'attachment');
  }
}

/**
 * Streams bytes kept in GridFS (#128). A Range request only reads the
 * chunks it covers, so seeking in a 50 MB song reads a few hundred KB.
 */
async function streamFromGridfs(req, res, file) {
  const bucket = getBucket();
  const stored = await bucket.find({ _id: file.gridfsId }).next();
  if (!stored) {
    console.error(`File ${file._id}: GridFS bytes ${file.gridfsId} missing`);
    return res.status(404).json({ error: 'File not found' });
  }
  const size = stored.length;
  setFileHeaders(res, getSafeMimeType(file.mimeType));

  let range = null;
  if (req.headers.range) {
    range = parseRange(req.headers.range, size);
    if (!range) {
      res.setHeader('Content-Range', `bytes */${size}`);
      return res.status(416).end();
    }
    res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
    res.setHeader('Content-Length', range.end - range.start + 1);
    res.status(206);
  } else {
    res.setHeader('Content-Length', size);
    res.status(200);
  }

  // GridFS's `end` is exclusive, HTTP's is inclusive.
  const download = bucket.openDownloadStream(
    file.gridfsId,
    range ? { start: range.start, end: range.end + 1 } : {},
  );
  await new Promise((resolve) => {
    download.once('error', (error) => {
      // Headers are already out: the only honest signal left is to cut the
      // connection, so the client sees a short body instead of a bad file.
      console.error('File stream error:', error.message);
      res.destroy(error);
      resolve();
    });
    res.once('close', () => {
      download.destroy();
      resolve();
    });
    download.pipe(res);
  });
}

/**
 * Streams a stored file's content so it can be used directly as an
 * <audio>/<img> source. Bytes kept in GridFS are streamed from there; older
 * content saved as a base64 data URL is decoded, until it is migrated.
 * Supports HTTP Range requests so the player's seek bar works.
 */
async function handleGet(req, res) {
  let user;
  try {
    user = await verifyToken(req);
  } catch (error) {
    // The caller answers 500 for anything that isn't a missing session.
    if (!isAuthError(error)) throw error;
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const { id } = req.query;

  if (!id || typeof id !== 'string') {
    return res.status(400).json({ error: 'File ID is required' });
  }
  if (!OBJECT_ID.test(id)) {
    return res.status(404).json({ error: 'File not found' });
  }

  const file = await File.findOne({
    _id: id,
    $or: [{ owner: user._id }, { 'collaborators.user': user._id }],
  });
  if (!file) {
    return res.status(404).json({ error: 'File not found' });
  }

  if (file.gridfsId) {
    return streamFromGridfs(req, res, file);
  }

  const content = file.content || '';
  const dataUrlMatch = /^data:([^;,]+)(;[^,]*)?;base64,(.*)$/s.exec(content);
  const buffer = dataUrlMatch
    ? Buffer.from(dataUrlMatch[3], 'base64')
    : Buffer.from(content, 'utf8');
  const contentType = getSafeMimeType(
    dataUrlMatch ? dataUrlMatch[1] : file.mimeType,
  );

  setFileHeaders(res, contentType);

  if (req.headers.range) {
    const range = parseRange(req.headers.range, buffer.length);
    if (!range) {
      res.setHeader('Content-Range', `bytes */${buffer.length}`);
      return res.status(416).end();
    }
    const chunk = buffer.subarray(range.start, range.end + 1);
    res.setHeader(
      'Content-Range',
      `bytes ${range.start}-${range.end}/${buffer.length}`,
    );
    res.setHeader('Content-Length', chunk.length);
    return res.status(206).send(chunk);
  }

  res.setHeader('Content-Length', buffer.length);
  return res.status(200).send(buffer);
}

export default async function handler(req, res) {
  try {
    await dbConnect();
  } catch (error) {
    console.error('File API: database unavailable:', error.message);
    return res.status(503).json({ error: 'File storage is unavailable' });
  }

  if (req.method === 'GET') {
    try {
      return await handleGet(req, res);
    } catch (error) {
      console.error('File stream error:', error);
      return res.status(500).json({ error: 'Failed to load file' });
    }
  }

  if (req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const user = await verifyToken(req);
    const { id } = req.query;

    if (!id || typeof id !== 'string') {
      return res.status(400).json({ error: 'File ID is required' });
    }
    // Same as GET: a malformed id can't name a file. Without this check
    // findById throws a CastError and the client gets a 500.
    if (!OBJECT_ID.test(id)) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Find the file
    const file = await File.findById(id);
    if (!file) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Check if user is the owner
    if (file.owner.toString() === user._id.toString()) {
      // User is owner - delete the file completely, bytes in GridFS too.
      // The document goes first: if removing the bytes fails, they are only
      // orphaned, never pointed at by a file that can't be read.
      await File.findByIdAndDelete(id);
      try {
        await deleteStoredBytes(file.gridfsId);
      } catch (error) {
        console.error(`File ${id}: GridFS bytes not removed:`, error.message);
      }
      return res.status(200).json({
        message: 'File deleted successfully',
        deletedFile: file,
      });
    }

    // Check if user is a collaborator
    const collaboratorIndex = file.collaborators.findIndex(
      (collab) => collab.user.toString() === user._id.toString(),
    );

    if (collaboratorIndex !== -1) {
      // User is collaborator - remove them from collaborators (unshare)
      file.collaborators.splice(collaboratorIndex, 1);
      await file.save();

      return res.status(200).json({
        message: 'File unshared successfully',
        unsharedFile: file,
      });
    }

    // User has no access to the file
    return res.status(403).json({ error: 'Access denied' });
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    console.error('Delete error:', error);
    res.status(500).json({ error: 'Failed to delete file' });
  }
}
