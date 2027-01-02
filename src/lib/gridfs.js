// Binary file contents (audio, images) live in GridFS, not in the File
// document (#128). The document keeps the metadata and a `gridfsId`, so a
// listing never drags a song along and a seek only reads the bytes it needs.
import mongoose from 'mongoose';

export const BUCKET_NAME = 'files';

/** The GridFS bucket on the current connection. Call after dbConnect(). */
export function getBucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: BUCKET_NAME,
  });
}

/**
 * Deletes stored bytes and their chunks. Missing bytes are not an error:
 * deleting twice, or after a failed upload, must not fail the request.
 */
export async function deleteStoredBytes(id) {
  if (!id) return;
  try {
    await getBucket().delete(new mongoose.Types.ObjectId(String(id)));
  } catch (error) {
    // The driver throws a plain MongoRuntimeError for a missing file, after
    // it has already removed any orphaned chunks.
    if (!/File not found/i.test(error.message)) throw error;
  }
}

/**
 * A multer storage engine that pipes each uploaded part straight into
 * GridFS, so a 50 MB file never sits whole in memory. multer calls
 * `_removeFile` when the upload is aborted (too large, client gone), which
 * removes the partial bytes.
 */
export function gridfsStorage() {
  return {
    _handleFile(req, file, callback) {
      const upload = getBucket().openUploadStream(file.originalname, {
        metadata: { contentType: file.mimetype },
      });
      let settled = false;
      const finish = (error, info) => {
        if (settled) return;
        settled = true;
        callback(error, info);
      };
      upload.once('error', (error) => {
        // Nothing usable was stored: drop whatever chunks made it in without
        // turning a cleanup failure into an unhandled rejection.
        deleteStoredBytes(upload.id)
          .catch((cleanupError) => {
            console.error(
              'GridFS upload: could not remove partial bytes:',
              cleanupError?.message || cleanupError,
            );
          })
          .then(() => finish(error));
      });
      upload.once('finish', () =>
        finish(null, { gridfsId: upload.id, size: upload.length }),
      );
      file.stream.once('error', (error) => upload.destroy(error));
      file.stream.pipe(upload);
    },

    _removeFile(req, file, callback) {
      deleteStoredBytes(file.gridfsId).then(
        () => callback(null),
        (error) => callback(error),
      );
    },
  };
}
