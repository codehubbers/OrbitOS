import mongoose from 'mongoose';

const FileSchema = new mongoose.Schema({
  name: { type: String, required: true },
  content: { type: String, default: '' },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  collaborators: [
    {
      user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      permission: {
        type: String,
        enum: ['view', 'comment', 'edit'],
        default: 'view',
      },
    },
  ],
  lastModified: { type: Date, default: Date.now },
  isPublic: { type: Boolean, default: false },
  mimeType: { type: String, default: 'text/plain' },
  // Binary files uploaded through POST /api/files/upload keep their bytes in
  // GridFS (#128): `content` stays empty and these point at the bytes.
  gridfsId: { type: mongoose.Schema.Types.ObjectId, default: undefined },
  size: { type: Number, default: undefined },
});

// Every listing and launcher search filters on owner OR collaborator and
// sorts by lastModified, so each branch of the $or gets its own index (#236).
FileSchema.index({ owner: 1, lastModified: -1 });
FileSchema.index({ 'collaborators.user': 1, lastModified: -1 });
// Covers per-owner storage quota aggregation without reading `content` (#316).
FileSchema.index({ owner: 1, size: 1 });

export default mongoose.models.File || mongoose.model('File', FileSchema);
