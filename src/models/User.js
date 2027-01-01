import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 30,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true,
    minlength: 6,
  },
  // Set when the password changes. Tokens issued before it are rejected,
  // so changing the password signs out every other session.
  passwordChangedAt: {
    type: Date,
    default: null,
  },
  // Password-reset code (forgot password): only the SHA-256 hash of the
  // code sent to the user is stored, with its expiry. Cleared when the
  // password is reset or the code is replaced by a newer request.
  passwordResetTokenHash: {
    type: String,
    select: false,
    default: null,
  },
  passwordResetExpiresAt: {
    type: Date,
    select: false,
    default: null,
  },
  displayName: {
    type: String,
    trim: true,
    maxlength: 50,
  },
  avatar: {
    type: String,
    default: null,
  },
  roles: [
    {
      type: String,
      enum: ['user', 'admin', 'editor'],
      default: 'user',
    },
  ],
  permissions: {
    canEdit: { type: Boolean, default: true },
    canShare: { type: Boolean, default: true },
    canDelete: { type: Boolean, default: false },
    maxFileSize: { type: Number, default: 52428800 }, // 50 MB; checked on every upload and save, capped at MAX_UPLOAD_BYTES, 0 turns storing files off (#128)
    allowedFileTypes: [{ type: String }],
  },
  preferences: {
    theme: { type: String, default: 'light' },
    wallpaper: { type: String, default: '/backgrounds/orbit-default.webp' },
    notifications: { type: Boolean, default: true },
    reduceMotion: { type: Boolean, default: false },
    sound: {
      startupSound: { type: Boolean, default: false },
    },
    security: {
      // Minutes of inactivity before the lock screen engages. 0 = never.
      lockAfterMinutes: { type: Number, default: 10, min: 0 },
    },
    weather: {
      unit: { type: String, enum: ['C', 'F'], default: 'C' },
      city: { type: String, trim: true, maxlength: 100 },
      latitude: { type: Number, min: -90, max: 90 },
      longitude: { type: Number, min: -180, max: 180 },
    },
    // Music Player state (#127): only file ids are stored ('orbitos-theme'
    // or 'file-<id>'), never track content or URLs. The player rebuilds the
    // list from /api/files?meta=1 and drops ids that no longer exist.
    music: {
      trackIds: [{ type: String }],
      currentIndex: { type: Number, min: 0, default: 0 },
      volume: { type: Number, min: 0, max: 1 },
      shuffle: { type: Boolean, default: false },
      repeat: { type: String, enum: ['off', 'all', 'one'], default: 'off' },
    },
    // UI language (#100): an i18n locale id like 'en' or 'zh-CN'.
    language: { type: String, trim: true, maxlength: 20 },
    // Desktop icon layout (#93): { [appId]: { col, row } }. Keys are app
    // ids, so it's free-form here; the preferences API cleans it with
    // sanitizeLayout() before it is stored.
    desktopIcons: { type: Object },
    // Launcher (#96): the shortcut that opens it, e.g. 'Ctrl+Space'.
    launcher: {
      shortcut: { type: String, trim: true, maxlength: 40 },
    },
  },
  installedApps: [
    {
      appId: { type: String, required: true },
      manifest: { type: Object, required: true },
      downloadUrl: { type: String, required: true },
      installedAt: { type: Date, default: Date.now },
    },
  ],
  createdAt: {
    type: Date,
    default: Date.now,
  },
  lastLogin: {
    type: Date,
    default: Date.now,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('passwordHash')) return next();
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
  next();
});

userSchema.methods.comparePassword = async function (password) {
  return bcrypt.compare(password, this.passwordHash);
};

export default mongoose.models.User || mongoose.model('User', userSchema);
