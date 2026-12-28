// Generates the OrbitOS built-in app icon set as standalone SVGs.
// Usage: node scripts/generate-app-icons.js   (writes to public/icons/apps)
// To add an app: add a colour pair to PALETTE, a glyph to GLYPHS and a name
// to NAMES, then run the script. The file name is the app id.
// Every icon shares one tile (64x64 viewBox, 60px square, radius 14, the
// same as the OrbitOS favicon), one lighting model (top-to-bottom gradient
// plus a soft top highlight) and one glyph style (white, 3px strokes, round
// caps, secondary parts at 60% white).
const fs = require('fs');
const path = require('path');

const out = path.join(__dirname, '..', 'public', 'icons', 'apps');
fs.mkdirSync(out, { recursive: true });

const W = '#ffffff';
const SOFT = 'rgba(255,255,255,0.6)';
// The tile colour at reduced strength, for secondary details cut into white.
const SOFT_TILE = (c) => `${c}66`;

// [top, bottom] gradient per app: same saturation band, different hues.
const PALETTE = {
  notes: ['#f7c24a', '#e79a1a'],
  browser: ['#5b86f6', '#3a5fdc'],
  settings: ['#8a93a6', '#5c6578'],
  appstore: ['#9476e0', '#6b4cc2'],
  filemanager: ['#38c3b2', '#17958a'],
  calculator: ['#f58a5c', '#dc5a33'],
  monitor: ['#55cc84', '#2b9f5a'],
  'music-player': ['#f2689f', '#cf3d7b'],
  weather: ['#49bdf2', '#1f8fd1'],
  photos: ['#ef7a6b', '#d24b3e'],
  paint: ['#ef6f6f', '#d2414a'],
  games: ['#a78bfa', '#6d28d9'],
  texteditor: ['#14b8a6', '#0d9488'],
  terminal: ['#1e293b', '#0f172a'],
  todo: ['#6f7cf2', '#4a52d4'],
  calendar: ['#f26d6d', '#d0434a'],
  'code-editor': ['#7684df', '#414aa6'],
};

const gear = (cx, cy, rOut, rIn, teeth) => {
  const pts = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step - Math.PI / 2;
    const w = step * 0.22;
    for (const [ang, r] of [
      [a - step / 2 + w, rIn],
      [a - w * 1.1, rOut],
      [a + w * 1.1, rOut],
      [a + step / 2 - w, rIn],
    ]) {
      pts.push(
        `${(cx + r * Math.cos(ang)).toFixed(2)} ${(cy + r * Math.sin(ang)).toFixed(2)}`,
      );
    }
  }
  return `M ${pts.join(' L ')} Z`;
};

const GLYPHS = {
  'code-editor': () => `
    <path d="M24 24l-8 8 8 8m16-16 8 8-8 8" fill="none" stroke="${W}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M36 21l-8 22" stroke="${SOFT}" stroke-width="3" stroke-linecap="round"/>`,
  // A page with a folded corner and three lines of text.
  notes: (c) => `
    <path d="M20 14h18l8 8v26a3 3 0 0 1-3 3H20a3 3 0 0 1-3-3V17a3 3 0 0 1 3-3z" fill="${W}"/>
    <path d="M38 14v6a2 2 0 0 0 2 2h6" fill="${SOFT}"/>
    <path d="M23 30h17M23 36h17M23 42h11" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`,
  // A globe: outline, a meridian and two latitude lines.
  browser: () => `
    <circle cx="32" cy="32" r="16" fill="none" stroke="${W}" stroke-width="3"/>
    <ellipse cx="32" cy="32" rx="7" ry="16" fill="none" stroke="${W}" stroke-width="3"/>
    <path d="M17 27h30M17 37h30" stroke="${SOFT}" stroke-width="3" stroke-linecap="round"/>`,
  // A gear with a hole.
  settings: (c) => `
    <path d="${gear(32, 32, 18, 13.5, 8)}" fill="${W}" stroke="${W}" stroke-width="1.5" stroke-linejoin="round"/>
    <circle cx="32" cy="32" r="6" fill="${c}"/>`,
  // Four app tiles, one of them a plus.
  appstore: () => `
    <rect x="16" y="16" width="14" height="14" rx="4" fill="${W}"/>
    <rect x="34" y="16" width="14" height="14" rx="4" fill="${W}"/>
    <rect x="16" y="34" width="14" height="14" rx="4" fill="${W}"/>
    <path d="M41 35v12M35 41h12" stroke="${SOFT}" stroke-width="3.5" stroke-linecap="round"/>`,
  // A folder with a tab and a lighter front flap.
  filemanager: () => `
    <path d="M14 20a3 3 0 0 1 3-3h9l4 4h17a3 3 0 0 1 3 3v21a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z" fill="${SOFT}"/>
    <path d="M14 27a3 3 0 0 1 3-3h30a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z" fill="${W}"/>`,
  // A calculator: body, display, and a 3x3 key grid.
  calculator: (c) => {
    let keys = '';
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 3; k++)
        keys += `<rect x="${23 + k * 7}" y="${30 + r * 7}" width="4" height="4" rx="1.2" fill="${c}"/>`;
    return `
    <rect x="19" y="13" width="26" height="38" rx="5" fill="${W}"/>
    <rect x="23" y="18" width="18" height="8" rx="2" fill="${c}" fill-opacity="0.85"/>
    ${keys}`;
  },
  // A screen with a pulse line, on a stand.
  monitor: (c) => `
    <rect x="13" y="15" width="38" height="27" rx="4" fill="${W}"/>
    <path d="M18 30h7l3-7 5 12 3-5h10" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M27 49h10M32 42v7" stroke="${SOFT}" stroke-width="3" stroke-linecap="round"/>`,
  // Two beamed eighth notes.
  'music-player': () => `
    <path d="M27 42V20l17-4v22" fill="none" stroke="${W}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M27 24l17-4" stroke="${SOFT}" stroke-width="3.5" stroke-linecap="round"/>
    <ellipse cx="22.5" cy="43" rx="5.5" ry="4.5" fill="${W}"/>
    <ellipse cx="39.5" cy="39" rx="5.5" ry="4.5" fill="${W}"/>`,
  // A sun behind a cloud.
  weather: () => `
    <circle cx="26" cy="25" r="9" fill="#ffe08a"/>
    <path d="M26 11v3M14.5 15.5l2 2M12 25h3M37.5 15.5l-2 2" stroke="#ffe08a" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M24 48a8 8 0 0 1-.6-16 11 11 0 0 1 21.2-2.6A8.5 8.5 0 0 1 43 48z" fill="${W}"/>`,
  // A photo: a framed picture with a sun and two hills cut out.
  photos: (c) => `
    <rect x="13" y="16" width="38" height="32" rx="5" fill="${W}"/>
    <circle cx="24" cy="26" r="4" fill="${c}" fill-opacity="0.7"/>
    <path d="M17 44l10-11 7 7 5-5 8 9z" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/>`,
  // A painter's palette with a thumb hole and paint wells cut out.
  paint: (c) => `
    <path d="M32 14c-10 0-18 7.6-18 17s7.5 17 16 17c3 0 4-2 4-4 0-1.2-.6-2-.6-3 0-1.7 1.4-3 3-3H40c5.5 0 10-4.5 10-10C50 20.5 42 14 32 14z" fill="${W}"/>
    <circle cx="23" cy="29" r="3" fill="${c}"/>
    <circle cx="29" cy="21.5" r="3" fill="${c}"/>
    <circle cx="38.5" cy="21.5" r="3" fill="${c}"/>
    <circle cx="44" cy="29.5" r="3" fill="${c}"/>
    <circle cx="24.5" cy="39" r="4" fill="${c}" fill-opacity="0.85"/>`,
  // A comet chasing a star across an orbit ring (mini games pack).
  games: (c) => `
    <ellipse cx="32" cy="34" rx="20" ry="9" fill="none" stroke="${W}" stroke-opacity="0.55" stroke-width="2.5" transform="rotate(-18 32 34)"/>
    <path d="M45 15l1.8 4.2L51 21l-4.2 1.8L45 27l-1.8-4.2L39 21l4.2-1.8z" fill="#ffe08a"/>
    <circle cx="24" cy="40" r="5.5" fill="${W}"/>
    <path d="M14 47q5-8 12-9" stroke="${c}" stroke-width="3" stroke-linecap="round" fill="none" stroke-opacity="0.85"/>`,
  // Text editor: document with text lines and a blinking cursor.
  texteditor: (c) => `
    <rect x="14" y="12" width="36" height="40" rx="2" fill="${W}"/>
    <rect x="18" y="18" width="12" height="2" rx="1" fill="${c}"/>
    <rect x="18" y="24" width="20" height="2" rx="1" fill="${c}"/>
    <rect x="18" y="30" width="16" height="2" rx="1" fill="${c}"/>
    <rect x="18" y="36" width="24" height="2" rx="1" fill="${c}"/>
    <rect x="18" y="42" width="14" height="2" rx="1" fill="${c}"/>
    <rect x="34" y="41" width="2" height="4" fill="#3b82f6"/>`,
  // Terminal window with prompt symbol (>) and cursor.
  terminal: () => `
    <rect x="12" y="14" width="40" height="32" rx="3" fill="#0f172a"/>
    <path d="M18 24 L24 28 L18 32" fill="none" stroke="#22c55e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="28" y="26" width="2" height="4" fill="#22c55e"/>
    <rect x="32" y="27" width="12" height="1.5" rx="0.5" fill="#64748b"/>
    <rect x="32" y="35" width="8" height="1.5" rx="0.5" fill="#64748b"/>
    <rect x="32" y="39" width="14" height="1.5" rx="0.5" fill="#64748b"/>`,
  // A checklist: one ticked item, two open ones.
  todo: (c) => `
    <circle cx="21" cy="21" r="5.5" fill="${W}"/>
    <path d="M18.4 21.2l1.9 1.9 3.4-3.7" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M31 21h15" stroke="${SOFT}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="21" cy="32" r="4.5" fill="none" stroke="${W}" stroke-width="2.5"/>
    <path d="M31 32h15" stroke="${W}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="21" cy="43" r="4.5" fill="none" stroke="${W}" stroke-width="2.5"/>
    <path d="M31 43h10" stroke="${W}" stroke-width="3" stroke-linecap="round"/>`,
  // A desk calendar page: binding rings, a header band and a grid of days.
  calendar: (c) => {
    let days = '';
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 4; k++)
        days += `<rect x="${20.5 + k * 6.5}" y="${31 + r * 6}" width="4" height="3.5" rx="1" fill="${r === 1 && k === 2 ? c : SOFT_TILE(c)}"/>`;
    return `
    <rect x="15" y="17" width="34" height="33" rx="5" fill="${W}"/>
    <path d="M15 22a5 5 0 0 1 5-5h24a5 5 0 0 1 5 5v4H15z" fill="${c}" fill-opacity="0.35"/>
    <path d="M24 13v8M40 13v8" stroke="${SOFT}" stroke-width="3" stroke-linecap="round"/>
    ${days}`;
  },
};

const NAMES = {
  'code-editor': 'Code Editor',
  notes: 'Notes',
  browser: 'Browser',
  settings: 'Settings',
  appstore: 'App Store',
  filemanager: 'File Manager',
  calculator: 'Calculator',
  monitor: 'System Monitor',
  'music-player': 'Music Player',
  weather: 'Weather',
  photos: 'Photos',
  paint: 'Paint',
  games: 'Games',
  texteditor: 'Text Editor',
  terminal: 'Terminal',
  todo: 'To-Do',
  calendar: 'Calendar',
};

for (const [id, [top, bottom]] of Object.entries(PALETTE)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${NAMES[id]}">
  <!-- OrbitOS app icon. Shared tile, lighting and stroke style: see public/icons/apps/README.md -->
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${top}"/>
      <stop offset="1" stop-color="${bottom}"/>
    </linearGradient>
    <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#bg)"/>
  <rect x="2" y="2" width="60" height="30" rx="14" fill="url(#shine)"/>
  ${GLYPHS[id](bottom).trim()}
</svg>
`;
  fs.writeFileSync(path.join(out, `${id}.svg`), svg);
}
console.log('wrote', Object.keys(PALETTE).length, 'icons to', out);
