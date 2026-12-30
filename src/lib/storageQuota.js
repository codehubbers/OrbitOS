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
