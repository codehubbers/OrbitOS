# Vercel Deployment Guide

## Environment Variables Setup

Add these environment variables in your Vercel dashboard:

```bash
# Database
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/orbitos

# Security
JWT_SECRET=your-secure-32-char-random-string

# Google Drive sign-in (optional)
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_REDIRECT_URI=https://your-domain.example/api/auth/google/callback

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
vercel env add GOOGLE_CLIENT_ID
vercel env add GOOGLE_CLIENT_SECRET
vercel env add GOOGLE_REDIRECT_URI
vercel env add NODE_ENV
```

For Google Drive sign-in, create a Google OAuth client and add the exact value
of `GOOGLE_REDIRECT_URI` to its **Authorized redirect URIs**. For local
development, use
`http://localhost:3000/api/auth/google/callback`; production must use HTTPS
and the deployed app's domain.
