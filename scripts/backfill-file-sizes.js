// Backfills File.size for documents saved before #279 (#316).
// Deploy note: run once after deploying storage quotas, because files without
// a `size` field count as 0 bytes toward a user's quota until backfilled.
// Same meaning as storedBytes() in src/lib/uploadLimits.js and GET /api/files/[id]:
// - GridFS files: files.files.length
// - Base64 data URLs (with non-empty MIME type): decoded byte length
// - Plain text: UTF-8 byte length
// - Missing/non-string content without gridfsId: 0
//
// Usage:
//   MONGODB_URI=mongodb://... node scripts/backfill-file-sizes.js --dry-run
//   MONGODB_URI=mongodb://... node scripts/backfill-file-sizes.js
//
// --dry-run reports what would change without writing anything. The real run
// is safe to repeat and to stop halfway: each document is updated only if its
// content, gridfsId, and missing/invalid size still match what was read.
//
// Self-contained on purpose (plain CommonJS, no src/ imports): runs with
// `node` alone, outside Next and Babel.
const mongoose = require('mongoose');

// Same bucket as src/lib/gridfs.js.
const BUCKET_NAME = 'files';

// Same pattern as DATA_URL_BASE64 in src/lib/uploadLimits.js and GET /api/files/[id].
const DATA_URL = /^data:([^;,]+)(;[^,]*)?;base64,(.*)$/s;

function storedBytes(content) {
  if (typeof content !== 'string') return 0;
  const match = DATA_URL.exec(content);
  if (!match) return Buffer.byteLength(content, 'utf8');
  return Buffer.from(match[3], 'base64').length;
}

// Matches missing, null, non-number, array, negative, NaN, and Infinity.
const MISSING_SIZE_FILTER = {
  $expr: {
    $not: [
      {
        $and: [
          { $isNumber: '$size' },
          { $gte: ['$size', 0] },
          { $lt: ['$size', Infinity] },
        ],
      },
    ],
  },
};

function fieldEquals(field, value) {
  if (value === undefined) return { [field]: { $exists: false } };
  if (value === null) return { [field]: { $type: 'null' } };
  return { [field]: { $eq: value } };
}

/**
 * Populates finite non-negative numeric `size` for every File missing one (or
 * holding a bad value). Resolves to `{ found, updated, bytes, skipped }`.
 */
async function backfillFileSizes(
  db,
  { dryRun = false, log = console.log } = {},
) {
  const files = db.collection('files');
  const gridfsFiles = db.collection(`${BUCKET_NAME}.files`);
  const stats = { found: 0, updated: 0, bytes: 0, skipped: 0 };

  // One document at a time: legacy docs can hold ~10 MB of base64.
  const cursor = files.find(MISSING_SIZE_FILTER, {
    projection: { name: 1, content: 1, gridfsId: 1, size: 1 },
  });

  for await (const file of cursor) {
    let size;
    if (file.gridfsId) {
      const lookupId =
        file.gridfsId instanceof mongoose.Types.ObjectId
          ? file.gridfsId
          : typeof file.gridfsId === 'string' &&
              /^[a-f0-9]{24}$/i.test(file.gridfsId)
            ? new mongoose.Types.ObjectId(file.gridfsId)
            : file.gridfsId;
      const meta = await gridfsFiles.findOne(
        { _id: lookupId },
        { projection: { length: 1 } },
      );
      if (
        !meta ||
        typeof meta.length !== 'number' ||
        !Number.isFinite(meta.length) ||
        meta.length < 0
      ) {
        stats.skipped += 1;
        log(
          `skip ${file._id}: GridFS metadata missing for ${String(file.gridfsId)}`,
        );
        continue;
      }
      size = meta.length;
    } else {
      size = storedBytes(file.content);
    }

    stats.found += 1;
    if (dryRun) {
      log(`would set ${file._id} "${file.name}" -> ${size} bytes`);
      continue;
    }

    // Only write if the document still matches what we inspected, so a
    // concurrent save wins and the next run picks up anything left behind.
    const guard = {
      $and: [
        { _id: file._id },
        MISSING_SIZE_FILTER,
        fieldEquals('content', file.content),
        fieldEquals('gridfsId', file.gridfsId),
      ],
    };
    const { modifiedCount } = await files.updateOne(guard, {
      $set: { size },
    });
    if (modifiedCount !== 1) {
      stats.skipped += 1;
      log(`skip ${file._id}: changed during backfill, run again`);
      continue;
    }
    stats.updated += 1;
    stats.bytes += size;
    log(`updated ${file._id} "${file.name}" -> ${size} bytes`);
  }

  return stats;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  if (!process.env.MONGODB_URI) {
    console.error('Set MONGODB_URI to the database to backfill.');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const stats = await backfillFileSizes(mongoose.connection.db, { dryRun });
    console.log(
      dryRun
        ? `Dry run: ${stats.found} file(s) would be updated, ${stats.skipped} skipped. Nothing changed.`
        : `Done: ${stats.updated} file(s) updated (${stats.bytes} bytes total), ${stats.skipped} skipped.`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { backfillFileSizes, storedBytes };
