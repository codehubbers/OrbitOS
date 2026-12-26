// src/pages/api/packages/dev.js

import fs from 'fs';
import path from 'path';

const ALLOWED_ROOT = path.resolve(process.cwd());

function resolveSafeDevDir(folderPath) {
  if (
    typeof folderPath !== 'string' ||
    !folderPath ||
    folderPath.includes('\0')
  ) {
    return null;
  }
  const resolved = path.resolve(ALLOWED_ROOT, folderPath);
  const relative = path.relative(ALLOWED_ROOT, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return null;
  }
  return resolved;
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

  const safeDir = resolveSafeDevDir(folderPath);
  if (!safeDir) {
    return res.status(400).json({ error: 'Invalid folder path' });
  }

  try {
    const manifestPath = path.join(safeDir, 'orbit.json');
    const mainPath = path.join(safeDir, 'App.jsx');

    if (!fs.existsSync(manifestPath)) {
      return res.status(400).json({ error: 'orbit.json not found' });
    }

    if (!fs.existsSync(mainPath)) {
      return res.status(400).json({ error: 'App.jsx not found' });
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const code = fs.readFileSync(mainPath, 'utf8');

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
