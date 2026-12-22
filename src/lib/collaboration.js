// src/lib/collaboration.js
//
// Shared helpers for real-time document collaboration (#110):
// deterministic collaborator colors, permission checks, presence pruning,
// typing indicator formatting, cursor throttling, and textarea caret layout.

export const COLLABORATION_COLORS = [
  '#2563eb', // blue
  '#db2777', // pink
  '#059669', // emerald
  '#d97706', // amber
  '#7c3aed', // violet
  '#0891b2', // cyan
  '#dc2626', // red
  '#4f46e5', // indigo
];

export const PRESENCE_TTL_MS = 30000;
export const TYPING_TIMEOUT_MS = 2500;
export const CURSOR_THROTTLE_MS = 50;

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;
const VALID_ACTIVITIES = new Set(['typing', 'cursor', 'idle']);

export function isValidDocumentId(documentId) {
  return typeof documentId === 'string' && OBJECT_ID_REGEX.test(documentId);
}

const idEquals = (a, b) => {
  if (!a || !b) return false;
  if (typeof a.equals === 'function') return a.equals(b);
  return String(a) === String(b);
};

export function canViewDocument(document, userId) {
  if (!document || !userId) return false;
  if (document.permissions?.public === true) return true;
  if (idEquals(document.owner, userId)) return true;
  return (document.collaborators || []).some((collab) =>
    idEquals(collab?.user, userId),
  );
}

export function canEditDocument(document, userId) {
  if (!document || !userId) return false;
  if (idEquals(document.owner, userId)) return true;
  return (document.collaborators || []).some(
    (collab) => idEquals(collab?.user, userId) && collab?.permission === 'edit',
  );
}

export function getUserColor(userId) {
  const key = String(userId || 'anonymous');
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return COLLABORATION_COLORS[hash % COLLABORATION_COLORS.length];
}

export function getUserDisplayName(user) {
  if (!user) return 'Collaborator';
  return (
    user.displayName ||
    user.username ||
    user.name ||
    (user.userId ? String(user.userId) : 'Collaborator')
  );
}

export function getUserInitials(name) {
  const cleaned = String(name || '').trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const toNonNegativeInt = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.max(0, Math.floor(value));
};

export function sanitizeActivityPayload(data = {}) {
  const activity = VALID_ACTIVITIES.has(data.activity)
    ? data.activity
    : 'cursor';
  const rawPos = data.position;
  let position = null;

  if (rawPos && typeof rawPos === 'object') {
    const cursorPosition = toNonNegativeInt(rawPos.cursorPosition);
    const index = toNonNegativeInt(rawPos.index);
    const length = toNonNegativeInt(rawPos.length);
    const selectionStart = toNonNegativeInt(rawPos.selectionStart);
    const selectionEnd = toNonNegativeInt(rawPos.selectionEnd);

    position = {};
    if (cursorPosition !== undefined) position.cursorPosition = cursorPosition;
    if (index !== undefined) position.index = index;
    if (length !== undefined) position.length = length;
    if (selectionStart !== undefined) position.selectionStart = selectionStart;
    if (selectionEnd !== undefined) position.selectionEnd = selectionEnd;

    if (position.cursorPosition === undefined && position.index !== undefined) {
      position.cursorPosition = position.index;
    }
    if (Object.keys(position).length === 0) {
      position = null;
    }
  }

  return { activity, position };
}

export function pruneStalePresence(
  presence = {},
  now = Date.now(),
  ttlMs = PRESENCE_TTL_MS,
) {
  const next = {};
  let changed = false;
  for (const [userId, entry] of Object.entries(presence)) {
    const seenAt = entry?.lastSeen ? new Date(entry.lastSeen).getTime() : 0;
    if (Number.isFinite(seenAt) && now - seenAt <= ttlMs) {
      next[userId] = entry;
    } else {
      changed = true;
    }
  }
  return changed ? next : presence;
}

export function formatTypingUsers(presenceOrUsers = {}, currentUserId = null) {
  const list = Array.isArray(presenceOrUsers)
    ? presenceOrUsers
    : Object.values(presenceOrUsers || {});

  const typingNames = list
    .filter(
      (user) =>
        user &&
        (user.isTyping || user.activity === 'typing') &&
        (!currentUserId || String(user.userId) !== String(currentUserId)),
    )
    .map((user) => getUserDisplayName(user));

  if (typingNames.length === 0) return '';
  if (typingNames.length === 1) return `${typingNames[0]} is typing…`;
  if (typingNames.length === 2) {
    return `${typingNames[0]} and ${typingNames[1]} are typing…`;
  }
  const rest = typingNames.length - 2;
  return `${typingNames[0]}, ${typingNames[1]}, and ${rest} ${
    rest === 1 ? 'other' : 'others'
  } are typing…`;
}

/**
 * Leading + trailing throttle so rapid cursor moves stay bounded (~50ms)
 * while the final resting cursor position is still delivered.
 */
export function createThrottle(fn, waitMs = CURSOR_THROTTLE_MS) {
  let lastCall = 0;
  let timer = null;
  let pendingArgs = null;

  const throttled = (...args) => {
    const now = Date.now();
    const elapsed = now - lastCall;

    if (elapsed >= waitMs) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      lastCall = now;
      pendingArgs = null;
      fn(...args);
      return;
    }

    pendingArgs = args;
    if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        lastCall = Date.now();
        const latest = pendingArgs;
        pendingArgs = null;
        if (latest) {
          fn(...latest);
        }
      }, waitMs - elapsed);
    }
  };

  throttled.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pendingArgs = null;
  };

  return throttled;
}

const MIRROR_PROPERTIES = [
  'boxSizing',
  'width',
  'fontFamily',
  'fontSize',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'letterSpacing',
  'lineHeight',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'tabSize',
  'textAlign',
  'textTransform',
  'wordSpacing',
];

/**
 * Computes pixel coordinates (relative to the textarea's container) for a
 * character offset in a <textarea>, with a clean line/column fallback when
 * DOM layout measurements are unavailable (e.g., JSDOM unit tests).
 */
export function getTextareaCaretCoordinates(textarea, position = 0) {
  const value = textarea?.value ?? '';
  const clamped = Math.max(0, Math.min(Number(position) || 0, value.length));

  if (
    !textarea ||
    typeof document === 'undefined' ||
    typeof window === 'undefined' ||
    typeof window.Element === 'undefined' ||
    !(textarea instanceof window.Element) ||
    typeof window.getComputedStyle !== 'function'
  ) {
    return fallbackCoordinates(value, clamped);
  }

  const style = window.getComputedStyle(textarea);
  const mirror = document.createElement('div');
  mirror.style.position = 'absolute';
  mirror.style.visibility = 'hidden';
  mirror.style.pointerEvents = 'none';
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.wordWrap = 'break-word';
  mirror.style.overflow = 'hidden';

  for (const prop of MIRROR_PROPERTIES) {
    mirror.style[prop] = style[prop];
  }

  mirror.textContent = value.slice(0, clamped);
  const marker = document.createElement('span');
  marker.textContent = value.slice(clamped, clamped + 1) || '\u200b';
  mirror.appendChild(marker);

  document.body.appendChild(mirror);
  try {
    const markerTop = marker.offsetTop;
    const markerLeft = marker.offsetLeft;
    const lineHeight = parseFloat(style.lineHeight) || 20;

    // JSDOM reports 0 for offsetTop/offsetLeft even on multi-line text; fall
    // back to line/column estimation when layout hasn't been computed.
    if (
      markerTop === 0 &&
      markerLeft === 0 &&
      clamped > 0 &&
      textarea.clientWidth === 0
    ) {
      return fallbackCoordinates(value, clamped);
    }

    return {
      top: Math.max(0, markerTop - (textarea.scrollTop || 0)),
      left: Math.max(0, markerLeft - (textarea.scrollLeft || 0)),
      height: lineHeight,
    };
  } finally {
    document.body.removeChild(mirror);
  }
}

function fallbackCoordinates(value, position) {
  const before = value.slice(0, position);
  const lines = before.split('\n');
  const lineIndex = lines.length - 1;
  const colIndex = lines[lineIndex].length;
  return {
    top: 12 + lineIndex * 20,
    left: 12 + colIndex * 8,
    height: 20,
  };
}
