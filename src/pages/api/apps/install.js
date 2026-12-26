// src/pages/api/apps/install.js

import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import { hasLocalAdminSession, verifyToken } from '@/lib/auth';
import { isAuthError } from '@/lib/authErrors';

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const SAFE_APP_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

function isValidHttpsUrl(value) {
  if (typeof value !== 'string' || !value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidManifest(manifest) {
  return (
    isPlainObject(manifest) &&
    typeof manifest.name === 'string' &&
    manifest.name.trim().length > 0 &&
    typeof manifest.version === 'string' &&
    manifest.version.trim().length > 0
  );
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

  if (!isValidManifest(manifest)) {
    return res.status(400).json({
      error: 'manifest must include non-empty name and version strings',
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
      existingApp.manifest = manifest;
      existingApp.downloadUrl = downloadUrl;
      existingApp.installedAt = new Date();
    } else {
      user.installedApps.push({
        appId,
        manifest,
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
