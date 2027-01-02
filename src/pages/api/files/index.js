import dbConnect from '../../../lib/mongodb';
import { verifyToken } from '../../../lib/auth';
import { isAuthError } from '../../../lib/authErrors';
import { OBJECT_ID } from '../../../middleware/withValidation';
import File from '../../../models/File'; // You'll need to create this model
import User from '../../../models/User';
import {
  UPLOADS_OFF,
  formatMegabytes,
  maxStorageBytesFor,
  maxUploadBytesFor,
  storedBytes,
} from '../../../lib/uploadLimits';
import {
  existingFileBytes,
  getUserStorageSummary,
  isValidStoredSize,
  quotaExceededPayload,
} from '../../../lib/storageQuota';
import { deleteStoredBytes } from '../../../lib/gridfs';

// Audio is uploaded as a base64 data URL; an 8 MB file is ~10.7 MB encoded.
// Stays below MongoDB's 16 MB document limit.
export const config = {
  api: { bodyParser: { sizeLimit: '12mb' } },
};

const MIME_TYPE = /^[a-z0-9][\w.+-]{0,63}\/[a-z0-9][\w.+-]{0,63}$/i;

export function isValidMimeType(value) {
  return typeof value === 'string' && MIME_TYPE.test(value);
}

export const SEARCH_LIMIT = 20;

/** Makes user text safe to use inside a regular expression. */
export const escapeRegex = (text) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Returns the decoded byte size of stored file content. */
export function getContentByteSize(content) {
  return typeof content === 'string' ? storedBytes(content) : 0;
}

export default async function handler(req, res) {
  try {
    await dbConnect();
  } catch (error) {
    console.error('Files API: database unavailable:', error.message);
    return res.status(503).json({ error: 'File storage is unavailable' });
  }

  let user;
  try {
    user = await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Not signed in' });
    }
    console.error('Files API: could not verify session:', error.message);
    return res.status(500).json({ error: 'Failed to verify session' });
  }

  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'private, no-store');
    // ?search= finds files by name for the launcher (#96): metadata only,
    // case-insensitive substring, at most 20 results.
    if (req.query.search !== undefined) {
      const { search } = req.query;
      if (typeof search !== 'string' || search.length > 100) {
        return res.status(400).json({ error: 'Invalid search' });
      }
      const term = search.trim();
      if (!term) return res.json({ files: [] });
      try {
        const files = await File.find({
          $or: [{ owner: user._id }, { 'collaborators.user': user._id }],
          name: { $regex: escapeRegex(term), $options: 'i' },
        })
          .select('name mimeType lastModified owner')
          .sort({ lastModified: -1 })
          .limit(SEARCH_LIMIT)
          .lean();
        return res.json({ files });
      } catch (error) {
        return res.status(500).json({ error: 'Failed to search files' });
      }
    }

    // List files for the File Manager and Document Picker
    try {
      const query = File.find({
        $or: [{ owner: user._id }, { 'collaborators.user': user._id }],
      }).populate('owner', 'username _id'); // Include _id in populate

      // ?meta=1 returns metadata only (no content) — used by apps that
      // scan the library, such as the Music Player. The projection runs in
      // MongoDB, so audio and image blobs (up to ~10 MB each) never leave
      // the database or get hydrated into Mongoose documents (#236).
      if (req.query.meta === '1') {
        const [files, storage] = await Promise.all([
          query.select('-content').lean(),
          getUserStorageSummary(user),
        ]);
        const missingIds = files
          .filter((file) => typeof file.size !== 'number' && file._id)
          .map((file) => file._id);

        if (missingIds.length > 0 && typeof File.aggregate === 'function') {
          // Legacy rows written before `size` was stored fall back to content
          // byte length; base64 data URLs estimate ~4/3 of their decoded size.
          const sizes = await File.aggregate([
            { $match: { _id: { $in: missingIds } } },
            {
              $project: {
                size: { $strLenBytes: { $ifNull: ['$content', ''] } },
              },
            },
          ]);
          const sizeById = new Map(
            sizes.map((entry) => [String(entry._id), entry.size]),
          );
          for (const file of files) {
            if (typeof file.size !== 'number') {
              file.size = sizeById.get(String(file._id)) ?? 0;
            }
          }
        }

        return res.json({ files, storage });
      }

      const [files, storage] = await Promise.all([
        query,
        getUserStorageSummary(user),
      ]);
      res.json({ files, storage });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch files' });
    }
  } else if (req.method === 'POST') {
    // Create or update a file (Save/Save As)
    try {
      if (
        !req.body ||
        typeof req.body !== 'object' ||
        Array.isArray(req.body)
      ) {
        return res.status(400).json({ error: 'Invalid request body' });
      }
      const { id, name, content, mimeType } = req.body;
      if (mimeType !== undefined && !isValidMimeType(mimeType)) {
        return res.status(400).json({ error: 'Invalid mimeType' });
      }
      // An id means "update this file": it must be a real ObjectId string,
      // never an object like {"$ne": null} that would match any file.
      if (id && !(typeof id === 'string' && OBJECT_ID.test(id))) {
        return res.status(400).json({ error: 'Invalid file id' });
      }
      if (typeof name !== 'string' && !id) {
        return res.status(400).json({ error: 'File name is required' });
      }
      if (content !== undefined && typeof content !== 'string') {
        return res.status(400).json({ error: 'File content must be a string' });
      }
      // The same per-user limit as POST /api/files/upload (#128), or a lower
      // permissions.maxFileSize could be bypassed by saving through JSON.
      const replacesContent = typeof content === 'string';
      const newSize = replacesContent ? Math.max(0, storedBytes(content)) : 0;
      const maxBytes = maxUploadBytesFor(user);
      if (maxBytes === 0 && replacesContent) {
        return res.status(403).json({ error: UPLOADS_OFF, maxBytes });
      }

      if (id) {
        if (replacesContent && newSize > maxBytes) {
          return res.status(413).json({
            error: `File is too large: the limit is ${formatMegabytes(maxBytes)}`,
            maxBytes,
          });
        }
        // Update existing file. Saved content replaces bytes kept in GridFS
        // (#128): the document stops pointing at them, or GET would keep
        // streaming the old file (Paint saving over an uploaded PNG).
        const accessFilter = {
          _id: id,
          $or: [
            { owner: user._id },
            // $elemMatch: the user AND the edit permission must be on the
            // same collaborator entry. Without it, a view-only collaborator
            // could save whenever someone else on the file had edit rights.
            {
              collaborators: {
                $elemMatch: { user: user._id, permission: 'edit' },
              },
            },
          ],
        };

        let updateFilter = accessFilter;
        if (replacesContent) {
          // Verify edit permission before reading owner quota (#316) so
          // unauthorized callers can't probe file ids or another user's usage.
          const existing = await File.findOne(accessFilter)
            .select('owner size gridfsId lastModified')
            .lean();
          if (!existing) {
            return res
              .status(404)
              .json({ error: 'File not found or no edit permission' });
          }

          let target = existing;
          const hasStoredSize = isValidStoredSize(existing.size);
          if (!hasStoredSize && !existing.gridfsId) {
            const legacy = await File.findById(existing._id)
              .select('content')
              .lean();
            if (!legacy) {
              return res
                .status(404)
                .json({ error: 'File not found or no edit permission' });
            }
            target = { ...existing, content: legacy.content };
          }
          const oldSize = await existingFileBytes(target);
          const delta = newSize - oldSize;

          // Shrinking or same-size saves always pass, even if the owner is
          // already over quota or has maxStorageBytes set to 0.
          if (delta > 0) {
            const isOwner = String(existing.owner) === String(user._id);
            const ownerDoc = isOwner
              ? user
              : await User.findById(existing.owner)
                  .select('permissions')
                  .lean();
            const ownerQuota = maxStorageBytesFor(ownerDoc);
            if (ownerQuota === 0) {
              return res.status(403).json({
                error: isOwner
                  ? UPLOADS_OFF
                  : "The file owner's account does not allow storing files",
                quotaBytes: 0,
              });
            }
            const summary = await getUserStorageSummary(
              ownerDoc || { _id: existing.owner },
            );
            if (delta > summary.remainingBytes) {
              return res
                .status(413)
                .json(quotaExceededPayload(summary, { isOwner }));
            }
          }

          // Guard against a concurrent overwrite changing oldSize mid-flight,
          // including legacy/corrupt docs missing lastModified or valid size.
          const exactField = (field, value) => {
            if (value === undefined) return { [field]: { $exists: false } };
            if (value === null) return { [field]: { $type: 'null' } };
            return { [field]: { $eq: value } };
          };
          updateFilter = {
            $and: [
              accessFilter,
              exactField('lastModified', existing.lastModified),
              ...(hasStoredSize
                ? [{ size: { $eq: existing.size } }]
                : [
                    exactField('size', existing.size),
                    exactField('gridfsId', existing.gridfsId),
                  ]),
            ],
          };
        }

        const previous = await File.findOneAndUpdate(
          updateFilter,
          {
            $set: {
              content,
              lastModified: new Date(),
              ...(mimeType ? { mimeType } : {}),
              ...(replacesContent ? { size: newSize } : {}),
            },
            ...(replacesContent ? { $unset: { gridfsId: 1 } } : {}),
          },
          // The document as it was, for the bytes to remove once the new
          // content is saved; never before, so a failed save loses nothing.
          { new: false },
        );
        if (!previous) {
          if (updateFilter !== accessFilter) {
            const stillAccessible = await File.findOne(accessFilter)
              .select('_id')
              .lean();
            if (stillAccessible) {
              return res
                .status(409)
                .json({ error: 'File changed while saving; please try again' });
            }
          }
          return res
            .status(404)
            .json({ error: 'File not found or no edit permission' });
        }
        if (replacesContent && previous.gridfsId) {
          try {
            await deleteStoredBytes(previous.gridfsId);
          } catch (error) {
            // The save went through; orphaned bytes only cost space.
            console.error('Files API: old bytes not removed:', error.message);
          }
        }
        const file = await File.findById(previous._id);
        res.json({ message: 'File saved', file });
      } else {
        // Create new file. Match POST /api/files/upload check order:
        // disabled limits (403) before size/quota limits (413).
        if (!replacesContent && maxBytes === 0) {
          return res.status(403).json({ error: UPLOADS_OFF, maxBytes });
        }
        const quotaBytes = maxStorageBytesFor(user);
        if (quotaBytes === 0) {
          return res.status(403).json({ error: UPLOADS_OFF, quotaBytes });
        }
        if (replacesContent && newSize > maxBytes) {
          return res.status(413).json({
            error: `File is too large: the limit is ${formatMegabytes(maxBytes)}`,
            maxBytes,
          });
        }
        const summary = await getUserStorageSummary(user);
        if (summary.remainingBytes === 0 || newSize > summary.remainingBytes) {
          return res.status(413).json(quotaExceededPayload(summary));
        }

        const newFile = new File({
          name,
          content,
          size: newSize,
          owner: user._id,
          ...(mimeType ? { mimeType } : {}),
        });
        await newFile.save();
        res.status(201).json({ message: 'File created', file: newFile });
      }
    } catch (error) {
      res.status(500).json({ error: 'Failed to save file' });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
