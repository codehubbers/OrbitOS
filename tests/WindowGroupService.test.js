/**
 * @fileoverview Unit tests for WindowGroupService (#105)
 *
 * Covers proximity-based grouping, bounding-box layout and the three
 * arrangement formations (cascade, tile, stack).
 */

import windowGroupService from '../src/system/services/WindowGroupService';

const makeWindow = (id, x, y, width = 600, height = 400) => ({
  id,
  position: { x, y },
  size: { width, height },
});

describe('WindowGroupService.shouldGroupWindows', () => {
  test('groups two windows whose centers are within the threshold', () => {
    const a = makeWindow('a', 0, 0, 100, 100); // center (50, 50)
    const b = makeWindow('b', 40, 0, 100, 100); // center (90, 50) -> dist 40

    expect(windowGroupService.shouldGroupWindows(a, b)).toBe(true);
  });

  test('does not group windows whose centers are beyond the threshold', () => {
    const a = makeWindow('a', 0, 0, 100, 100); // center (50, 50)
    const b = makeWindow('b', 400, 400, 100, 100); // far away

    expect(windowGroupService.shouldGroupWindows(a, b)).toBe(false);
  });

  test('respects a custom threshold', () => {
    const a = makeWindow('a', 0, 0, 100, 100); // center (50, 50)
    const b = makeWindow('b', 100, 0, 100, 100); // center (150, 50) -> dist 100

    expect(
      windowGroupService.shouldGroupWindows(a, b, { threshold: 100 }),
    ).toBe(true);
    expect(windowGroupService.shouldGroupWindows(a, b, { threshold: 99 })).toBe(
      false,
    );
  });
});

describe('WindowGroupService.calculateGroupLayout', () => {
  test('returns null for an empty window list', () => {
    expect(windowGroupService.calculateGroupLayout([])).toBeNull();
  });

  test('returns the single window position/size unchanged', () => {
    const only = makeWindow('a', 120, 140, 500, 300);

    expect(windowGroupService.calculateGroupLayout([only])).toEqual({
      position: { x: 120, y: 140 },
      size: { width: 500, height: 300 },
      windows: [only],
    });
  });

  test('falls back to defaults when a single window has no geometry', () => {
    const bare = { id: 'a' };

    expect(windowGroupService.calculateGroupLayout([bare])).toEqual({
      position: { x: 100, y: 100 },
      size: { width: 600, height: 400 },
      windows: [bare],
    });
  });

  test('computes a bounding box with offset padding for multiple windows', () => {
    const a = makeWindow('a', 100, 100, 200, 200); // spans x[100,300] y[100,300]
    const b = makeWindow('b', 400, 300, 200, 200); // spans x[400,600] y[300,500]

    // minX=100, minY=100, maxX=600, maxY=500, offset=10
    expect(windowGroupService.calculateGroupLayout([a, b])).toEqual({
      position: { x: 90, y: 90 },
      size: { width: 520, height: 420 },
      windows: [a, b],
    });
  });
});

describe('WindowGroupService.arrangeWindowsInGroup', () => {
  const windows = [
    makeWindow('a', 0, 0),
    makeWindow('b', 0, 0),
    makeWindow('c', 0, 0),
  ];

  test('cascade offsets each window diagonally from the base position', () => {
    const arranged = windowGroupService.arrangeWindowsInGroup(
      windows,
      'cascade',
      { basePosition: { x: 100, y: 100 }, offset: 10 },
    );

    expect(arranged.map((w) => w.position)).toEqual([
      { x: 100, y: 100 },
      { x: 110, y: 110 },
      { x: 120, y: 120 },
    ]);
  });

  test('stack offsets horizontally only, keeping y constant', () => {
    const arranged = windowGroupService.arrangeWindowsInGroup(
      windows,
      'stack',
      { basePosition: { x: 100, y: 100 }, offset: 10 },
    );

    expect(arranged.map((w) => w.position)).toEqual([
      { x: 100, y: 100 },
      { x: 110, y: 100 },
      { x: 120, y: 100 },
    ]);
  });

  test('tile lays windows out on a grid and normalises their size', () => {
    const arranged = windowGroupService.arrangeWindowsInGroup(windows, 'tile', {
      basePosition: { x: 0, y: 0 },
      offset: 10,
    });

    // 3 windows -> cols = ceil(sqrt(3)) = 2; tile 300x200, offset 10.
    expect(arranged.map((w) => w.position)).toEqual([
      { x: 0, y: 0 }, // col 0 row 0
      { x: 310, y: 0 }, // col 1 row 0
      { x: 0, y: 210 }, // col 0 row 1
    ]);
    arranged.forEach((w) => {
      expect(w.size).toEqual({ width: 300, height: 200 });
    });
  });

  test('defaults to cascade for an unknown formation', () => {
    const viaDefault = windowGroupService.arrangeWindowsInGroup(
      windows,
      'does-not-exist',
      { basePosition: { x: 100, y: 100 }, offset: 10 },
    );
    const viaCascade = windowGroupService.arrangeWindowsInGroup(
      windows,
      'cascade',
      { basePosition: { x: 100, y: 100 }, offset: 10 },
    );

    expect(viaDefault.map((w) => w.position)).toEqual(
      viaCascade.map((w) => w.position),
    );
  });

  test('does not mutate the input window objects', () => {
    const source = makeWindow('a', 5, 5, 123, 45);
    const snapshot = JSON.parse(JSON.stringify(source));

    windowGroupService.arrangeWindowsInGroup([source], 'cascade');

    expect(source).toEqual(snapshot);
  });
});
