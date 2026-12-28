// src/pages/api/apps/install.js

import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import { hasLocalAdminSession, verifyToken } from '@/lib/auth';
import { isAuthError } from '@/lib/authErrors';

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

// Matches orbit.schema.json's `id` pattern (lowercase letters, digits, hyphens).
const SAFE_APP_ID = /^[a-z0-9-]+$/;
const MAX_MANIFEST_NAME_LENGTH = 200;
const MAX_MANIFEST_VERSION_LENGTH = 64;

const PRIVATE_OR_LOOPBACK_HOST =
  /^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/i;

function isValidHttpsUrl(value) {
  if (typeof value !== 'string' || !value) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (PRIVATE_OR_LOOPBACK_HOST.test(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function normalizeManifest(manifest) {
  if (!isPlainObject(manifest)) return null;
  if (
    typeof manifest.name !== 'string' ||
    typeof manifest.version !== 'string'
  ) {
    return null;
  }
  const name = manifest.name.trim();
  const version = manifest.version.trim();
  if (!name || name.length > MAX_MANIFEST_NAME_LENGTH) return null;
  if (!version || version.length > MAX_MANIFEST_VERSION_LENGTH) return null;
  return { ...manifest, name, version };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // The local admin has no account record to store installed apps in.
  if (hasLocalAdminSession(req)) {
    return res
      .status(400)
      .json({ error: 'The local admin account cannot install apps' });
  }

  const { appId, manifest, downloadUrl } = req.body || {};
  if (
    typeof appId !== 'string' ||
    !appId ||
    !isPlainObject(manifest) ||
    typeof downloadUrl !== 'string' ||
    !downloadUrl
  ) {
    return res.status(400).json({
      error: 'appId, manifest and downloadUrl are required',
    });
  }

  if (!SAFE_APP_ID.test(appId)) {
    return res.status(400).json({
      error: 'Invalid appId format',
    });
  }

  if (!isValidHttpsUrl(downloadUrl)) {
    return res.status(400).json({
      error: 'downloadUrl must be a valid https URL',
    });
  }

  const normalizedManifest = normalizeManifest(manifest);
  if (!normalizedManifest) {
    return res.status(400).json({
      error: `manifest must include non-empty name (<= ${MAX_MANIFEST_NAME_LENGTH} chars) and version (<= ${MAX_MANIFEST_VERSION_LENGTH} chars) strings`,
    });
  }

  try {
    await dbConnect();
  } catch (error) {
    console.error('Install: database unavailable:', error.message);
    return res.status(503).json({ error: 'App storage is unavailable' });
  }

  let sessionUser;
  try {
    // Same check as every other route, so expired sessions and sessions
    // ended by a password change are rejected here too.
    sessionUser = await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    console.error('Install: could not verify session:', error.message);
    return res.status(500).json({ error: 'Failed to verify session' });
  }

  try {
    // verifyToken leaves out passwordHash; load the full document to save it.
    const user = await User.findById(sessionUser._id);
    if (!user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    // Keep one entry per app: the most recently installed one.
    const latest = new Map();
    for (const app of user.installedApps || []) {
      const existing = latest.get(app.appId);
      if (
        !existing ||
        new Date(app.installedAt) > new Date(existing.installedAt)
      ) {
        latest.set(app.appId, app);
      }
    }
    user.installedApps = Array.from(latest.values());

    const existingApp = user.installedApps.find((app) => app.appId === appId);
    if (existingApp) {
      // Reinstalling updates to the latest manifest.
      existingApp.manifest = normalizedManifest;
      existingApp.downloadUrl = downloadUrl;
      existingApp.installedAt = new Date();
    } else {
      user.installedApps.push({
        appId,
        manifest: normalizedManifest,
        downloadUrl,
        installedAt: new Date(),
      });
    }

    await user.save();
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Install error:', error.message);
    return res.status(500).json({ error: 'Failed to install app' });
  }
}
