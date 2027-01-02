// Per-user storage quota helpers (#316).
// Usage is aggregated directly from owned File documents (backed by the
// { owner: 1, size: 1 } index) so it never drifts after crashes, deletes, or
// migrations, and works for the synthetic local-admin user (no User doc).
import mongoose from 'mongoose';
import File from '@/models/File';
import { getBucket } from '@/lib/gridfs';
import {
  formatBytes,
  maxStorageBytesFor,
  storedBytes,
} from '@/lib/uploadLimits';

function toObjectId(id) {
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id)) {
    return new mongoose.Types.ObjectId(id);
  }
  return id;
}

/** True for finite non-negative numbers. */
export function isValidStoredSize(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * Total stored bytes across files owned by `ownerId`. Shared files count for
 * their owner only; missing or corrupt (negative, NaN, Infinity, non-number)
 * `size` values contribute 0 instead of reducing or wiping the total.
 */
export async function getUserStorageUsedBytes(ownerId) {
  if (ownerId == null || ownerId === '') return 0;
  const rows = await File.aggregate([
    { $match: { owner: toObjectId(ownerId) } },
    {
      $group: {
        _id: null,
        total: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $isNumber: '$size' },
                  { $gte: ['$size', 0] },
                  { $lt: ['$size', Infinity] },
                ],
              },
              '$size',
              0,
            ],
          },
        },
      },
    },
  ]);
  const total = rows?.[0]?.total;
  return isValidStoredSize(total) ? Math.floor(total) : 0;
}

/** Returns `{ usedBytes, quotaBytes, remainingBytes }` for `owner`. */
export async function getUserStorageSummary(owner) {
  const quotaBytes = maxStorageBytesFor(owner);
  const usedBytes = await getUserStorageUsedBytes(owner?._id ?? owner?.id);
  const remainingBytes = Math.floor(Math.max(0, quotaBytes - usedBytes));
  return { usedBytes, quotaBytes, remainingBytes };
}

/**
 * Byte size currently occupied by an existing File document. Handles legacy
 * documents that predate #279 and have no valid numeric `size`.
 */
export async function existingFileBytes(file) {
  if (isValidStoredSize(file?.size)) {
    return file.size;
  }
  if (file?.gridfsId) {
    const meta = await getBucket()
      .find({ _id: toObjectId(file.gridfsId) })
      .next();
    return isValidStoredSize(meta?.length) ? meta.length : 0;
  }
  return typeof file?.content === 'string' ? storedBytes(file.content) : 0;
}

/**
 * MongoDB aggregation expression matching `storedBytes()` in
 * `src/lib/uploadLimits.js` without transferring `content` out of MongoDB:
 * - missing/non-string content -> 0
 * - plain text -> UTF-8 byte length (`$strLenBytes`)
 * - base64 data URL (same prefix as `DATA_URL_BASE64`) -> decoded byte length,
 *   or `null` when the payload has non-base64 characters that can't be decoded
 *   cheaply in-pipeline.
 */
export const LEGACY_INLINE_SIZE_EXPR = {
  $cond: {
    if: { $ne: [{ $type: '$content' }, 'string'] },
    then: 0,
    else: {
      $let: {
        vars: {
          header: {
            $regexFind: {
              input: '$content',
              regex: '^data:([^;,]+)(;[^,]*)?;base64,',
              options: 's',
            },
          },
        },
        in: {
          $cond: {
            if: { $eq: ['$$header', null] },
            then: { $strLenBytes: '$content' },
            else: {
              $let: {
                vars: {
                  payload: {
                    $substrBytes: [
                      '$content',
                      { $strLenBytes: '$$header.match' },
                      {
                        $subtract: [
                          { $strLenBytes: '$content' },
                          { $strLenBytes: '$$header.match' },
                        ],
                      },
                    ],
                  },
                },
                in: {
                  $let: {
                    vars: {
                      eqIdx: { $indexOfBytes: ['$$payload', '='] },
                    },
                    in: {
                      $let: {
                        vars: {
                          beforeEq: {
                            $cond: {
                              if: { $gte: ['$$eqIdx', 0] },
                              then: {
                                $substrBytes: ['$$payload', 0, '$$eqIdx'],
                              },
                              else: '$$payload',
                            },
                          },
                        },
                        in: {
                          $let: {
                            vars: {
                              clean: {
                                $replaceAll: {
                                  input: {
                                    $replaceAll: {
                                      input: {
                                        $replaceAll: {
                                          input: {
                                            $replaceAll: {
                                              input: '$$beforeEq',
                                              find: '\r',
                                              replacement: '',
                                            },
                                          },
                                          find: '\n',
                                          replacement: '',
                                        },
                                      },
                                      find: ' ',
                                      replacement: '',
                                    },
                                  },
                                  find: '\t',
                                  replacement: '',
                                },
                              },
                            },
                            in: {
                              $cond: {
                                if: {
                                  $regexMatch: {
                                    input: '$$clean',
                                    regex: '[^A-Za-z0-9+/_-]',
                                  },
                                },
                                then: null,
                                else: {
                                  $floor: {
                                    $divide: [
                                      {
                                        $multiply: [
                                          { $strLenBytes: '$$clean' },
                                          3,
                                        ],
                                      },
                                      4,
                                    ],
                                  },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

/**
 * Resolves `file.size` in place for `?meta=1` listings whenever a document is
 * missing a valid stored size (`!isValidStoredSize(file.size)`), without
 * projecting `content` out of MongoDB. Uses GridFS `files.files.length` for
 * GridFS-backed docs and `LEGACY_INLINE_SIZE_EXPR` for inline docs; sets
 * `file.size = null` when a size cannot be resolved reliably.
 */
export async function resolveMissingFileSizes(files) {
  const missingGridfs = [];
  const missingInline = [];

  for (const file of files) {
    if (isValidStoredSize(file.size)) continue;
    if (file.gridfsId) {
      missingGridfs.push(file);
    } else if (file._id) {
      missingInline.push(file);
    } else {
      file.size = null;
    }
  }

  const tasks = [];

  if (missingGridfs.length > 0) {
    tasks.push(
      (async () => {
        const lengthById = new Map();
        const bucket = typeof getBucket === 'function' ? getBucket() : null;
        if (bucket && typeof bucket.find === 'function') {
          const lookupIds = missingGridfs.map((file) =>
            toObjectId(file.gridfsId),
          );
          const cursor = bucket.find(
            { _id: { $in: lookupIds } },
            { projection: { length: 1 } },
          );
          const metas =
            cursor && typeof cursor.toArray === 'function'
              ? await cursor.toArray()
              : [];
          for (const meta of metas) {
            if (isValidStoredSize(meta?.length)) {
              lengthById.set(String(meta._id), meta.length);
            }
          }
        }
        for (const file of missingGridfs) {
          const resolved = lengthById.get(String(file.gridfsId));
          file.size = isValidStoredSize(resolved) ? resolved : null;
        }
      })(),
    );
  }

  if (missingInline.length > 0) {
    tasks.push(
      (async () => {
        const sizeById = new Map();
        if (typeof File.aggregate === 'function') {
          const sizes = await File.aggregate([
            {
              $match: {
                _id: { $in: missingInline.map((file) => toObjectId(file._id)) },
              },
            },
            { $project: { size: LEGACY_INLINE_SIZE_EXPR } },
          ]);
          if (Array.isArray(sizes)) {
            for (const entry of sizes) {
              if (isValidStoredSize(entry?.size)) {
                sizeById.set(String(entry._id), entry.size);
              }
            }
          }
        }
        for (const file of missingInline) {
          const resolved = sizeById.get(String(file._id));
          file.size = isValidStoredSize(resolved) ? resolved : null;
        }
      })(),
    );
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}

/**
 * Builds the 413 JSON response body when a write would exceed a quota.
 * When an edit collaborator hits the file owner's quota, omit the owner's
 * total usedBytes/quotaBytes so private usage stays unexposed.
 */
export function quotaExceededPayload(summary, { isOwner = true } = {}) {
  const { usedBytes, quotaBytes, remainingBytes } = summary;
  if (!isOwner) {
    return {
      error: `The file owner's storage quota is exceeded: ${formatBytes(remainingBytes)} remaining`,
      remainingBytes,
    };
  }
  return {
    error: `Storage quota exceeded: ${formatBytes(remainingBytes)} remaining of ${formatBytes(quotaBytes)}`,
    quotaBytes,
    usedBytes,
    remainingBytes,
  };
}
