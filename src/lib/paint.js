// src/lib/paint.js
// Canvas-free helpers for the Paint app (#88): the undo/redo history and the
// fill bucket. Kept apart from the component so they can be unit tested
// without a real canvas.

/** Default limits for the undo history: whichever is reached first wins. */
export const MAX_HISTORY_ENTRIES = 30;
export const MAX_HISTORY_BYTES = 64 * 1024 * 1024;

const snapshotBytes = (snapshot) => snapshot?.data?.length ?? 0;

/**
 * Undo/redo history of canvas snapshots (ImageData). The current state is
 * always the entry at `index`; undo and redo move the index and return the
 * snapshot to restore. The oldest entries are dropped once the history holds
 * more than `maxEntries` snapshots or more than `maxBytes` of pixel data, so
 * a long session cannot grow memory without bound.
 */
export function createHistory({
  maxEntries = MAX_HISTORY_ENTRIES,
  maxBytes = MAX_HISTORY_BYTES,
} = {}) {
  let states = [];
  let index = -1;

  const totalBytes = () =>
    states.reduce((sum, state) => sum + snapshotBytes(state), 0);

  return {
    /** Records a new state and discards anything that could be redone. */
    push(snapshot) {
      states = states.slice(0, index + 1);
      states.push(snapshot);
      index = states.length - 1;
      while (
        states.length > 1 &&
        (states.length > maxEntries || totalBytes() > maxBytes)
      ) {
        states.shift();
        index -= 1;
      }
    },
    /** Steps back; returns the snapshot to restore, or null. */
    undo() {
      if (index <= 0) return null;
      index -= 1;
      return states[index];
    },
    /** Steps forward; returns the snapshot to restore, or null. */
    redo() {
      if (index >= states.length - 1) return null;
      index += 1;
      return states[index];
    },
    /** Forgets everything and starts again from `snapshot`. */
    reset(snapshot) {
      states = snapshot ? [snapshot] : [];
      index = states.length - 1;
    },
    canUndo: () => index > 0,
    canRedo: () => index < states.length - 1,
    get size() {
      return states.length;
    },
  };
}

/** Parses `#rgb` or `#rrggbb` into [r, g, b, 255]. */
export function hexToRgba(hex) {
  let value = String(hex || '').replace('#', '');
  if (value.length === 3) {
    value = value
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  // parseInt stops at the first bad character, so check the whole string first.
  if (!/^[0-9a-f]{6}$/i.test(value)) return [0, 0, 0, 255];
  const num = parseInt(value, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

/** Formats r, g, b (0-255) as `#rrggbb`. */
export function rgbToHex(r, g, b) {
  return `#${[r, g, b]
    .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0'))
    .join('')}`;
}

/**
 * Flood fills the area around (x, y) in place, replacing every connected
 * pixel within `tolerance` (per channel) of the start colour with `fill`
 * ([r, g, b, a]). Uses a scanline stack, so large areas don't recurse.
 * Returns true if any pixel changed.
 */
export function floodFill(imageData, x, y, fill, tolerance = 32) {
  const { width, height, data } = imageData;
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= width || y >= height) return false;

  const start = (y * width + x) * 4;
  const target = [
    data[start],
    data[start + 1],
    data[start + 2],
    data[start + 3],
  ];
  if (
    target[0] === fill[0] &&
    target[1] === fill[1] &&
    target[2] === fill[2] &&
    target[3] === fill[3]
  ) {
    return false;
  }

  const matches = (i) =>
    Math.abs(data[i] - target[0]) <= tolerance &&
    Math.abs(data[i + 1] - target[1]) <= tolerance &&
    Math.abs(data[i + 2] - target[2]) <= tolerance &&
    Math.abs(data[i + 3] - target[3]) <= tolerance;

  const visited = new Uint8Array(width * height);
  const stack = [[x, y]];
  while (stack.length) {
    const [sx, sy] = stack.pop();
    let lx = sx;
    while (
      lx > 0 &&
      !visited[sy * width + lx - 1] &&
      matches((sy * width + lx - 1) * 4)
    ) {
      lx -= 1;
    }
    let spanAbove = false;
    let spanBelow = false;
    for (let cx = lx; cx < width; cx += 1) {
      const p = sy * width + cx;
      if (visited[p] || !matches(p * 4)) break;
      visited[p] = 1;
      const i = p * 4;
      data[i] = fill[0];
      data[i + 1] = fill[1];
      data[i + 2] = fill[2];
      data[i + 3] = fill[3];

      if (sy > 0) {
        const up = p - width;
        const open = !visited[up] && matches(up * 4);
        if (open && !spanAbove) stack.push([cx, sy - 1]);
        spanAbove = open;
      }
      if (sy < height - 1) {
        const down = p + width;
        const open = !visited[down] && matches(down * 4);
        if (open && !spanBelow) stack.push([cx, sy + 1]);
        spanBelow = open;
      }
    }
  }
  return true;
}

/** Makes a file name end in `.png`, falling back to `Untitled.png`. */
export function toPngName(name) {
  const trimmed = String(name || '').trim() || 'Untitled';
  return /\.png$/i.test(trimmed) ? trimmed : `${trimmed}.png`;
}

/** True for files the Paint app can open (PNG, JPEG, GIF, WebP). */
export function isOpenableImage(file) {
  const type = String(file?.mimeType || '').toLowerCase();
  if (/^image\/(png|jpe?g|gif|webp)$/.test(type)) return true;
  return /\.(png|jpe?g|gif|webp)$/i.test(String(file?.name || ''));
}
