// Small fuzzy matcher for the launcher (#96). No dependency: the lists it
// ranks are short (apps, commands, a page of files), so a simple scorer is
// plenty and keeps the launcher instant.

const normalize = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');

/**
 * Scores how well `query` matches `text`. Higher is better, null means no
 * match. Rough order: exact > prefix > word start > substring > letters in
 * order (subsequence), with tighter subsequences scoring higher.
 */
export function fuzzyScore(query, text) {
  const q = normalize(query).trim();
  const t = normalize(text);
  if (!q) return 0;
  if (!t) return null;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 900 - Math.min(t.length - q.length, 100);

  const words = t.split(/[\s\-_./]+/);
  if (words.some((w) => w.startsWith(q))) return 800 - Math.min(t.length, 100);

  const at = t.indexOf(q);
  if (at !== -1) return 700 - Math.min(at, 100);

  // Initials, e.g. "sm" for "System Monitor".
  const initials = words.map((w) => w[0] || '').join('');
  if (initials.startsWith(q)) return 650;

  // Letters in order, penalising gaps between them.
  let ti = 0;
  let gaps = 0;
  let last = -1;
  for (const ch of q) {
    if (ch === ' ') continue;
    const found = t.indexOf(ch, ti);
    if (found === -1) return null;
    if (last !== -1) gaps += found - last - 1;
    last = found;
    ti = found + 1;
  }
  return Math.max(1, 500 - gaps * 10 - Math.min(t.length, 100));
}

/** Best score over an item's title and keywords (keywords count a bit less). */
export function scoreItem(query, item) {
  let best = fuzzyScore(query, item.title);
  for (const keyword of item.keywords || []) {
    const s = fuzzyScore(query, keyword);
    if (s !== null && (best === null || s - 50 > best)) best = s - 50;
  }
  return best;
}
