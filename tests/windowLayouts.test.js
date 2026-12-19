import {
  fitWindow,
  readWindowLayouts,
  saveWindowBounds,
  writeWindowLayouts,
} from '@/lib/windowLayouts';

afterEach(() => localStorage.clear());

test('normalizes window bounds and clamps restored windows to a smaller viewport', () => {
  const saved = saveWindowBounds(
    { position: { x: 640, y: 0 }, size: { width: 640, height: 736 } },
    { width: 1280, height: 736 },
  );
  expect(fitWindow(saved, { width: 1000, height: 636 })).toEqual({
    position: { x: 500, y: 0 },
    size: { width: 500, height: 636 },
  });
  expect(fitWindow(saved, { width: 100, height: 80 })).toEqual({
    position: { x: 0, y: 0 },
    size: { width: 100, height: 80 },
  });
});

test('isolates saved arrangements by user and filters malformed entries', () => {
  const valid = {
    id: 'notes',
    bounds: { x: 0, y: 0, width: 0.5, height: 1 },
    isMinimized: false,
    zIndex: 1001,
  };
  expect(
    writeWindowLayouts('alice', [
      {
        name: 'Writing',
        windows: [
          valid,
          {
            id: 'bad',
            bounds: { x: 0, y: 0, width: -1, height: 1 },
          },
        ],
      },
      { name: '', windows: [valid] },
    ]),
  ).toBe(true);
  expect(readWindowLayouts('alice')).toEqual([
    { name: 'Writing', windows: [valid] },
  ]);
  expect(readWindowLayouts('bob')).toEqual([]);
});

test('handles corrupt storage and caps the number of saved arrangements', () => {
  localStorage.setItem('orbitos-window-layouts:alice', '{broken');
  expect(readWindowLayouts('alice')).toEqual([]);
  const layouts = Array.from({ length: 15 }, (_, index) => ({
    name: `Layout ${index}`,
    windows: [],
  }));
  expect(writeWindowLayouts('alice', layouts)).toBe(true);
  expect(readWindowLayouts('alice')).toHaveLength(12);
});
