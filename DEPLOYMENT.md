# Vercel Deployment Guide

## Environment Variables Setup

Add these environment variables in your Vercel dashboard:

```bash
# Database
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/orbitos

# Security
JWT_SECRET=your-secure-32-char-random-string

# Environment
NODE_ENV=production
```

## MongoDB Atlas Setup

1. Create MongoDB Atlas account
2. Create new cluster
3. Add database user
4. Whitelist Vercel IPs (0.0.0.0/0 for all)
5. Get connection string

## Vercel Deployment

```bash
npm install -g vercel
vercel --prod
```

## Environment Variables Commands

```bash
# Set via Vercel CLI
vercel env add MONGODB_URI
vercel env add JWT_SECRET
vercel env add NODE_ENV
```

## One-time Storage Quota Backfill

Files saved before `#279` do not have a `size` field and count as `0` bytes toward a user's storage quota until backfilled. This does not run automatically on deploy — run it once against your MongoDB instance (for both Vercel and self-hosted Docker Compose deployments; safe to re-run):

```bash
MONGODB_URI=mongodb://... node scripts/backfill-file-sizes.js --dry-run
MONGODB_URI=mongodb://... node scripts/backfill-file-sizes.js --strict
```

Verify the summary reports `0 unresolved` (and re-run if any concurrent writes were `skipped`). With `--strict`, the CLI exits with status `1` if any files reference missing or invalid GridFS metadata so broken records are surfaced before relying on quota totals.
