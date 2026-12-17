import { TASKBAR_HEIGHT } from '@/system/config/window';

export const MAX_LAYOUTS = 12;
export const MAX_LAYOUT_NAME = 60;

export function desktopArea() {
  return {
    width: Math.max(1, window.innerWidth),
    height: Math.max(1, window.innerHeight - TASKBAR_HEIGHT),
  };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function fitWindow(bounds, area) {
  const width = clamp(
    Math.round(bounds.width * area.width),
    Math.min(200, area.width),
    area.width,
  );
  const height = clamp(
    Math.round(bounds.height * area.height),
    Math.min(150, area.height),
    area.height,
  );
  return {
    position: {
      x: clamp(Math.round(bounds.x * area.width), 0, area.width - width),
      y: clamp(Math.round(bounds.y * area.height), 0, area.height - height),
    },
    size: { width, height },
  };
}

export function saveWindowBounds({ position, size }, area) {
  return {
    x: position.x / area.width,
    y: position.y / area.height,
    width: size.width / area.width,
    height: size.height / area.height,
  };
}

const storageKey = (userId) => `orbitos-window-layouts:${userId || 'guest'}`;
const validBounds = (bounds) =>
  bounds &&
  [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite) &&
  bounds.width > 0 &&
  bounds.height > 0;

export function readWindowLayouts(userId) {
  try {
    const layouts = JSON.parse(window.localStorage.getItem(storageKey(userId)));
    if (!Array.isArray(layouts)) return [];
    return layouts
      .filter(
        (layout) =>
          typeof layout?.name === 'string' &&
          layout.name.trim() &&
          Array.isArray(layout.windows),
      )
      .slice(0, MAX_LAYOUTS)
      .map((layout) => ({
        name: layout.name.slice(0, MAX_LAYOUT_NAME),
        windows: layout.windows
          .filter(
            (entry) =>
              typeof entry?.id === 'string' && validBounds(entry.bounds),
          )
          .map(({ id, bounds, isMinimized, zIndex }) => ({
            id,
            bounds: {
              x: bounds.x,
              y: bounds.y,
              width: bounds.width,
              height: bounds.height,
            },
            isMinimized: Boolean(isMinimized),
            zIndex: Number.isFinite(zIndex) ? zIndex : 0,
          })),
      }));
  } catch {
    return [];
  }
}

export function writeWindowLayouts(userId, layouts) {
  try {
    window.localStorage.setItem(
      storageKey(userId),
      JSON.stringify(layouts.slice(0, MAX_LAYOUTS)),
    );
    return true;
  } catch {
    return false;
  }
}
