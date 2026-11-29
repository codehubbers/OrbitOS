// src/pages/api/apps/uninstall.js

import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import { hasLocalAdminSession, verifyToken } from '@/lib/auth';
import { isAuthError } from '@/lib/authErrors';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (hasLocalAdminSession(req)) {
    return res
      .status(400)
      .json({ error: 'The local admin account has no installed apps' });
  }

  // A plain string only: an object like {"$ne": null} would turn the $pull
  // below into "remove every app".
  const { appId } = req.body || {};
  if (typeof appId !== 'string' || !appId) {
    return res.status(400).json({ error: 'appId is required' });
  }

  try {
    await dbConnect();
  } catch (error) {
    console.error('Uninstall: database unavailable:', error.message);
    return res.status(503).json({ error: 'App storage is unavailable' });
  }

  let user;
  try {
    user = await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    console.error('Uninstall: could not verify session:', error.message);
    return res.status(500).json({ error: 'Failed to verify session' });
  }

  try {
    await User.findByIdAndUpdate(user._id, {
      $pull: { installedApps: { appId } },
    });
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Uninstall error:', error.message);
    return res.status(500).json({ error: 'Failed to uninstall app' });
  }
}
