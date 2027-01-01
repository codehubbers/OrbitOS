// src/pages/api/packages/dev.js

import fs from 'fs';
import path from 'path';

function getAllowedRoot() {
  const configured = process.env.ORBIT_DEV_PACKAGES_ROOT?.trim();
  return path.resolve(configured || process.cwd());
}

function isInsideRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return !relative.startsWith('..') && !path.isAbsolute(relative);
}

function resolveRealInsideRoot(rootReal, targetPath) {
  try {
    const real = fs.realpathSync(targetPath);
    return isInsideRoot(rootReal, real) ? real : null;
  } catch {
    return null;
  }
}

function resolveSafeDevDir(folderPath) {
  if (
    typeof folderPath !== 'string' ||
    !folderPath ||
    folderPath.includes('\0')
  ) {
    return null;
  }
  const allowedRoot = getAllowedRoot();
  const resolved = path.resolve(allowedRoot, folderPath);
  if (!isInsideRoot(allowedRoot, resolved)) {
    return null;
  }
  try {
    const rootReal = fs.realpathSync(allowedRoot);
    const dirReal = fs.realpathSync(resolved);
    if (!isInsideRoot(rootReal, dirReal)) {
      return null;
    }
    return { rootReal, dirReal };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (process.env.NODE_ENV !== 'development') {
    return res
      .status(403)
      .json({ error: 'Dev packages only allowed in development' });
  }

  const { path: folderPath } = req.query;

  if (!folderPath) {
    return res.status(400).json({ error: 'Folder path required' });
  }

  const safe = resolveSafeDevDir(folderPath);
  if (!safe) {
    return res.status(400).json({ error: 'Invalid folder path' });
  }

  try {
    const manifestPath = path.join(safe.dirReal, 'orbit.json');
    const mainPath = path.join(safe.dirReal, 'App.jsx');

    if (!fs.existsSync(manifestPath)) {
      return res.status(400).json({ error: 'orbit.json not found' });
    }

    if (!fs.existsSync(mainPath)) {
      return res.status(400).json({ error: 'App.jsx not found' });
    }

    const safeManifestPath = resolveRealInsideRoot(safe.rootReal, manifestPath);
    const safeMainPath = resolveRealInsideRoot(safe.rootReal, mainPath);
    if (!safeManifestPath || !safeMainPath) {
      return res.status(400).json({ error: 'Invalid folder path' });
    }

    const manifest = JSON.parse(fs.readFileSync(safeManifestPath, 'utf8'));
    const code = fs.readFileSync(safeMainPath, 'utf8');

    res.status(200).json({
      manifest,
      code,
      isDev: true,
    });
  } catch (error) {
    console.error('Error loading dev package:', error);
    res.status(500).json({ error: 'Failed to load dev package' });
  }
}
