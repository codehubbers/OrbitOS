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
//   MONGODB_URI=mongodb://... node scripts/backfill-file-sizes.js --strict
//
// --dry-run reports what would change without writing anything.
// --strict exits with status 1 if any records have unresolved (missing or
// invalid) GridFS metadata, so broken references are caught before relying on
// quota totals. The real run is safe to repeat and to stop halfway: each
// document is updated only if its content, gridfsId, and missing/invalid size
// still match what was read.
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
 * holding a bad value). Resolves to
 * `{ found, updated, bytes, skipped, unresolved }`:
 * - `skipped`: concurrent saves prevented an update (re-running resolves these).
 * - `unresolved`: `gridfsId` points to missing/invalid GridFS metadata
 *   (re-running cannot fix these; requires operator cleanup).
 */
async function backfillFileSizes(
  db,
  { dryRun = false, log = console.log } = {},
) {
  const files = db.collection('files');
  const gridfsFiles = db.collection(`${BUCKET_NAME}.files`);
  const stats = { found: 0, updated: 0, bytes: 0, skipped: 0, unresolved: 0 };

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
        stats.unresolved += 1;
        log(
          `unresolved ${file._id}: GridFS metadata missing or invalid for ${String(file.gridfsId)}`,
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

function formatSummary(stats, { dryRun = false } = {}) {
  return dryRun
    ? `Dry run: ${stats.found} file(s) would be updated, ${stats.skipped} skipped, ${stats.unresolved} unresolved. Nothing changed.`
    : `Done: ${stats.updated} file(s) updated (${stats.bytes} bytes total), ${stats.skipped} skipped, ${stats.unresolved} unresolved.`;
}

function resolveExitCode(stats, { strict = false } = {}) {
  return strict && stats.unresolved > 0 ? 1 : 0;
}

const ALLOWED_FLAGS = new Set(['--dry-run', '--strict']);

async function main(argv = process.argv.slice(2), env = process.env) {
  const unknown = argv.filter((arg) => !ALLOWED_FLAGS.has(arg));
  if (unknown.length > 0) {
    console.error(
      `Unknown argument(s): ${unknown.join(', ')}. Supported flags: --dry-run, --strict`,
    );
    process.exit(1);
  }
  const dryRun = argv.includes('--dry-run');
  const strict = argv.includes('--strict');
  if (!env.MONGODB_URI) {
    console.error('Set MONGODB_URI to the database to backfill.');
    process.exit(1);
  }
  await mongoose.connect(env.MONGODB_URI);
  let exitCode = 0;
  try {
    const stats = await backfillFileSizes(mongoose.connection.db, { dryRun });
    console.log(formatSummary(stats, { dryRun }));
    exitCode = resolveExitCode(stats, { strict });
    if (exitCode !== 0) {
      console.error(
        `Strict mode failed: ${stats.unresolved} file(s) have missing or invalid GridFS metadata.`,
      );
    }
  } finally {
    await mongoose.disconnect();
  }
  if (exitCode !== 0) {
    process.exit(exitCode);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = {
  backfillFileSizes,
  formatSummary,
  resolveExitCode,
  storedBytes,
};
