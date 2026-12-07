// Launcher core helpers (#96): ranking, shortcuts and recent items. Pure
// functions, so the launcher component stays thin and these are testable.
import { scoreItem } from '@/lib/fuzzy';

export const MAX_RESULTS = 12;
export const MAX_PER_PROVIDER = 8;
export const MAX_RECENTS = 6;
export const RECENTS_KEY = 'orbitos-launcher-recent';
export const DEFAULT_SHORTCUT = 'Ctrl+Space';

/**
 * Scores and orders results from every provider.
 * `groups` is [{ provider, items }]; `translate(key, vars)` turns i18n keys
 * into text (so ranking uses what the user actually sees).
 */
export function rankResults(groups, query, translate = (s) => s) {
  const ranked = [];
  for (const { provider, items } of groups) {
    const scored = [];
    for (const item of items || []) {
      const title = translate(item.title, item.titleVars);
      const score = scoreItem(query, { title, keywords: item.keywords });
      if (score === null) continue;
      scored.push({
        ...item,
        title,
        subtitle: item.subtitle ? translate(item.subtitle) : '',
        providerId: provider.id,
        key: `${provider.id}:${item.id}`,
        score: score + (provider.weight || 0),
      });
    }
    scored.sort((a, b) => b.score - a.score);
    ranked.push(...scored.slice(0, MAX_PER_PROVIDER));
  }
  return ranked
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, MAX_RESULTS);
}

/** Whether a provider should run for this query. */
export const providerWants = (provider, query) =>
  query.trim().length >= (provider.minQueryLength || 1);

// --- Shortcut --------------------------------------------------------------

const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Meta'];

/** "Ctrl+Space", "Alt+k"... in the same format as the window shortcuts. */
export function eventToShortcut(event) {
  const parts = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Meta');
  let key = event.key;
  if (key === ' ' || event.code === 'Space') key = 'Space';
  else if (key && key.length === 1) key = key.toLowerCase();
  parts.push(key);
  return parts.join('+');
}

const normalizeShortcut = (shortcut) => {
  const parts = String(shortcut || '')
    .split('+')
    .map((p) => p.trim());
  const key = parts.pop() || '';
  const mods = MODIFIERS.filter((m) =>
    parts.some(
      (p) =>
        p.toLowerCase() === m.toLowerCase() ||
        (m === 'Meta' && /^(cmd|command)$/i.test(p)),
    ),
  );
  const k = key.length === 1 ? key.toLowerCase() : key;
  return [...mods, k].join('+');
};

/**
 * True when `event` is the launcher shortcut. A Ctrl shortcut also accepts
 * Cmd, for Macs (where the OS may keep Cmd+Space for itself).
 */
export function matchesShortcut(event, shortcut = DEFAULT_SHORTCUT) {
  const wanted = normalizeShortcut(shortcut);
  const got = eventToShortcut(event);
  if (got === wanted) return true;
  return wanted.startsWith('Ctrl+') && got === wanted.replace('Ctrl+', 'Meta+');
}

/** Text fields where the shortcut must not fire (Notes, inputs, ...). */
export function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag !== 'INPUT') return false;
  const type = (target.type || 'text').toLowerCase();
  return ![
    'button',
    'checkbox',
    'radio',
    'range',
    'submit',
    'reset',
    'color',
    'file',
  ].includes(type);
}

// --- Recent items ----------------------------------------------------------

export function readRecents(storage, userId) {
  try {
    const all = JSON.parse(storage.getItem(RECENTS_KEY) || '{}');
    const list = all[userId || 'guest'];
    return Array.isArray(list) ? list.slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

/** Puts `item` first in the user's recent list. */
export function pushRecent(storage, userId, item) {
  try {
    const all = JSON.parse(storage.getItem(RECENTS_KEY) || '{}');
    const key = userId || 'guest';
    const entry = {
      providerId: item.providerId,
      id: item.id,
      ...(item.data ? { data: item.data } : {}),
    };
    const list = (Array.isArray(all[key]) ? all[key] : []).filter(
      (r) => !(r.providerId === entry.providerId && r.id === entry.id),
    );
    all[key] = [entry, ...list].slice(0, MAX_RECENTS);
    storage.setItem(RECENTS_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: recents are a nicety.
  }
}
