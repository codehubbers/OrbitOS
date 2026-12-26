// The data side of #128, in two steps:
// 1. Moves audio and images stored as base64 data URLs inside File documents
//    into GridFS, the way POST /api/files/upload stores new uploads.
// 2. Raises users still on the old 10 MB permissions.maxFileSize default to
//    the new 50 MB one. The limit is now enforced, and without this step
//    every existing account would stay capped at 10 MB. A value an admin set
//    to anything else is left alone; one set to exactly 10 MB can't be told
//    apart from the old default and is raised too.
//
// Usage:
//   MONGODB_URI=mongodb://... node scripts/migrate-files-to-gridfs.js --dry-run
//   MONGODB_URI=mongodb://... node scripts/migrate-files-to-gridfs.js
//
// --dry-run lists what would change and changes nothing. The real run is safe
// to repeat and to stop halfway: a file is only switched once its bytes are
// fully in GridFS, and only if nobody saved it in the meantime. Until a file
// is moved, GET /api/files/:id keeps reading its base64 content.
//
// Self-contained on purpose (plain CommonJS, no src/ imports): it runs with
// `node` alone, outside Next and Babel.
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const mongoose = require('mongoose');

// Same bucket as src/lib/gridfs.js.
const BUCKET_NAME = 'files';

// Same values as src/lib/uploadLimits.js.
const OLD_DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const DATA_URL = /^data:([^;,]+)(;[^,]*)?;base64,(.*)$/s;
const BINARY_TYPE = /^(audio|image)\/[\w.+-]+$/i;

/**
 * Migrates every File whose content is a base64 audio or image data URL.
 * Resolves to { found, moved, bytes, skipped }.
 */
async function migrateBase64Files(
  db,
  { dryRun = false, log = console.log } = {},
) {
  const files = db.collection('files');
  const bucket = new mongoose.mongo.GridFSBucket(db, {
    bucketName: BUCKET_NAME,
  });
  const stats = { found: 0, moved: 0, bytes: 0, skipped: 0 };

  // One document at a time: each can hold ~10 MB of base64.
  const cursor = files.find(
    { gridfsId: { $exists: false }, content: /^data:(audio|image)\// },
    { projection: { name: 1, content: 1 } },
  );

  for await (const file of cursor) {
    const match = DATA_URL.exec(file.content);
    if (!match || !BINARY_TYPE.test(match[1])) {
      stats.skipped += 1;
      log(`skip ${file._id}: not a base64 audio or image data URL`);
      continue;
    }
    const mimeType = match[1].toLowerCase();
    const bytes = Buffer.from(match[3], 'base64');
    stats.found += 1;

    if (dryRun) {
      log(
        `would move ${file._id} "${file.name}" (${mimeType}, ${bytes.length} bytes)`,
      );
      continue;
    }

    const upload = bucket.openUploadStream(file.name, {
      metadata: { contentType: mimeType },
    });
    await pipeline(Readable.from([bytes]), upload);

    // Switch only if the content is still the one we copied: a save made
    // while we uploaded wins, and its file is picked up by the next run.
    const { modifiedCount } = await files.updateOne(
      { _id: file._id, gridfsId: { $exists: false }, content: file.content },
      {
        $set: {
          gridfsId: upload.id,
          size: bytes.length,
          mimeType,
          content: '',
        },
      },
    );
    if (modifiedCount !== 1) {
      await bucket.delete(upload.id);
      stats.skipped += 1;
      log(`skip ${file._id}: changed during the migration, run again`);
      continue;
    }
    stats.moved += 1;
    stats.bytes += bytes.length;
    log(`moved ${file._id} "${file.name}" (${bytes.length} bytes)`);
  }

  return stats;
}

/**
 * Raises users on the old 10 MB default to 50 MB. Resolves to the number of
 * users concerned (to raise, in a dry run).
 */
async function raiseOldFileSizeLimit(
  db,
  { dryRun = false, log = console.log } = {},
) {
  const users = db.collection('users');
  const filter = { 'permissions.maxFileSize': OLD_DEFAULT_MAX_FILE_SIZE };
  if (dryRun) {
    const count = await users.countDocuments(filter);
    log(`would raise ${count} user(s) from 10 MB to 50 MB`);
    return count;
  }
  const { modifiedCount } = await users.updateMany(filter, {
    $set: { 'permissions.maxFileSize': MAX_UPLOAD_BYTES },
  });
  log(`raised ${modifiedCount} user(s) from 10 MB to 50 MB`);
  return modifiedCount;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  if (!process.env.MONGODB_URI) {
    console.error('Set MONGODB_URI to the database to migrate.');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  try {
    const { db } = mongoose.connection;
    const stats = await migrateBase64Files(db, { dryRun });
    const users = await raiseOldFileSizeLimit(db, { dryRun });
    console.log(
      dryRun
        ? `Dry run: ${stats.found} file(s) would move, ${stats.skipped} skipped, ${users} user(s) would go to 50 MB. Nothing changed.`
        : `Done: ${stats.moved} file(s) moved (${stats.bytes} bytes), ${stats.skipped} skipped, ${users} user(s) raised to 50 MB.`,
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

module.exports = { migrateBase64Files, raiseOldFileSizeLimit };
