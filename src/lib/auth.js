import jwt from 'jsonwebtoken';
import User from '../models/User';
import { AuthError } from './authErrors';
import { getJwtSecret } from './jwtSecret';

const LOCAL_ADMIN_ID = '000000000000000000000000';
const LOCAL_ADMIN_ISSUER = 'orbitos-local-admin';
const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const getRequestToken = (req) =>
  req.headers.authorization?.replace('Bearer ', '') || req.cookies?.token;

// A tunnel (ngrok, cloudflared...) connects to the dev server from 127.0.0.1,
// so the socket address alone does not prove the user is local. Next.js
// itself adds x-forwarded-for/x-forwarded-host with the real client values,
// so every forwarded hop and host must also be loopback.
const BLOCKED_PROXY_HEADERS = ['forwarded', 'x-real-ip', 'cf-connecting-ip'];
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

// Docker dev compose publishes the app on 127.0.0.1 only, but the socket
// shows the compose network's gateway (a private address), not loopback.
// ORBITOS_LOCAL_ADMIN_DOCKER=true (set by docker-compose.yml, never by
// production) lets such requests count as local. Private ranges only —
// a public client address is never trusted.
const TRUST_DOCKER_GATEWAY = () =>
  process.env.ORBITOS_LOCAL_ADMIN_DOCKER === 'true';
const PRIVATE_ADDRESS =
  /^(:{0,2}ffff:)?(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)/;

const isLocalAddress = (ip) =>
  LOOPBACK_ADDRESSES.has(ip) ||
  (TRUST_DOCKER_GATEWAY() && PRIVATE_ADDRESS.test(ip));

const isLoopbackList = (value) =>
  String(value)
    .split(',')
    .every((ip) => isLocalAddress(ip.trim()));

export const isLocalAdminEnabled = () =>
  process.env.NODE_ENV === 'development' &&
  process.env.NEXT_PUBLIC_ENABLE_LOCAL_ADMIN === 'true';

export const isLocalAdminRequest = (req) => {
  if (!isLocalAdminEnabled()) return false;
  const headers = req.headers || {};
  const remoteAddress =
    req.socket?.remoteAddress || req.connection?.remoteAddress;
  if (!isLocalAddress(remoteAddress)) return false;
  if (BLOCKED_PROXY_HEADERS.some((name) => headers[name] !== undefined)) {
    return false;
  }
  const forwardedFor = headers['x-forwarded-for'];
  if (forwardedFor !== undefined && !isLoopbackList(forwardedFor)) return false;
  const forwardedHost = headers['x-forwarded-host'];
  if (forwardedHost !== undefined && !LOOPBACK_HOST.test(forwardedHost)) {
    return false;
  }
  // Host check blocks DNS-rebinding pages that resolve to 127.0.0.1.
  return LOOPBACK_HOST.test(headers.host || '');
};

export const getLocalAdminUser = () => ({
  _id: LOCAL_ADMIN_ID,
  id: LOCAL_ADMIN_ID,
  username: 'local-admin',
  email: 'admin@localhost',
  displayName: 'Local Admin',
  avatar: null,
  roles: ['admin'],
  permissions: {
    canEdit: true,
    canShare: true,
    canDelete: true,
    maxFileSize: 52428800,
    maxStorageBytes: 1073741824,
    allowedFileTypes: [],
  },
  preferences: {
    theme: 'light',
    wallpaper: '/backgrounds/orbit-default.webp',
    notifications: true,
    weather: { unit: 'C' },
  },
  installedApps: [],
  isActive: true,
});

export const generateToken = (
  userId,
  expiresIn = '7d',
  { rememberMe = false } = {},
) => {
  // Recorded so a reissued session (change-password) can keep the same
  // length instead of dropping a "remember me" session back to 7 days.
  // Tokens minted before this claim existed simply don't have it.
  const payload = rememberMe ? { userId, rememberMe: true } : { userId };
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
};

export const generateLocalAdminToken = () =>
  jwt.sign({ userId: LOCAL_ADMIN_ID, localAdmin: true }, getJwtSecret(), {
    expiresIn: '12h',
    issuer: LOCAL_ADMIN_ISSUER,
  });

const hasLocalAdminClaims = (decoded) =>
  decoded?.localAdmin === true &&
  decoded?.userId === LOCAL_ADMIN_ID &&
  decoded?.iss === LOCAL_ADMIN_ISSUER;

export const hasLocalAdminSession = (req) => {
  if (!isLocalAdminRequest(req)) return false;
  const token = getRequestToken(req);
  if (!token) return false;
  try {
    return hasLocalAdminClaims(jwt.verify(token, getJwtSecret()));
  } catch (error) {
    return false;
  }
};

// JWT iat has one-second precision, so compare in whole seconds: the token
// handed out in the same second as the change must stay valid.
export const isTokenRevoked = (decoded, user) => {
  if (!user?.passwordChangedAt) return false;
  const changedAt = Math.floor(
    new Date(user.passwordChangedAt).getTime() / 1000,
  );
  return typeof decoded?.iat !== 'number' || decoded.iat < changedAt;
};

// As verifyToken, but also returns the verified claims, for callers that
// reissue the session and need to know how it was issued (rememberMe).
export const verifyTokenWithClaims = async (req) => {
  const token = getRequestToken(req);
  if (!token) {
    throw new AuthError('No token provided');
  }

  const decoded = jwt.verify(token, getJwtSecret());
  if (decoded.localAdmin === true) {
    if (!isLocalAdminRequest(req) || !hasLocalAdminClaims(decoded)) {
      throw new AuthError(
        'Local admin sessions are only available on localhost',
      );
    }
    return { user: getLocalAdminUser(), claims: decoded };
  }

  const user = await User.findById(decoded.userId).select('-passwordHash');
  if (!user || !user.isActive) {
    throw new AuthError('Invalid token or user not found');
  }
  if (isTokenRevoked(decoded, user)) {
    throw new AuthError('Session ended after a password change');
  }

  return { user, claims: decoded };
};

export const verifyToken = async (req) =>
  (await verifyTokenWithClaims(req)).user;
