/**
 * @fileoverview Unit tests for SnapService (#105)
 *
 * Exercises region detection, strategy-backed layout computation and the
 * preview resolver in isolation, with a fixed 1200x800 viewport.
 */

import snapService from '../src/system/services/SnapService';

const VIEWPORT_WIDTH = 1200;
const VIEWPORT_HEIGHT = 800;
const TASKBAR_HEIGHT = 64;
const USABLE_HEIGHT = VIEWPORT_HEIGHT - TASKBAR_HEIGHT;

const setViewport = (width, height) => {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });
  Object.defineProperty(window, 'innerHeight', {
    writable: true,
    configurable: true,
    value: height,
  });
};

beforeEach(() => {
  setViewport(VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
});

describe('SnapService.getRegion', () => {
  test('returns null when the window is away from every edge', () => {
    const region = snapService.getRegion(
      { x: 400, y: 300 },
      { width: 200, height: 150 },
    );

    expect(region).toBeNull();
  });

  test('detects the top edge as a maximize region', () => {
    const region = snapService.getRegion(
      { x: 400, y: 0 },
      { width: 200, height: 150 },
    );

    expect(region).toBe('top');
  });

  test('detects the left edge', () => {
    const region = snapService.getRegion(
      { x: 0, y: 300 },
      { width: 200, height: 150 },
    );

    expect(region).toBe('left');
  });

  test('detects the right edge from the window right side', () => {
    const region = snapService.getRegion(
      { x: VIEWPORT_WIDTH - 200, y: 300 },
      { width: 200, height: 150 },
    );

    expect(region).toBe('right');
  });

  test('prefers the corner when the window is near two edges', () => {
    const region = snapService.getRegion(
      { x: 0, y: 0 },
      { width: 200, height: 150 },
    );

    expect(region).toBe('top-left');
  });

  test('detects the bottom-right corner against the usable height', () => {
    const region = snapService.getRegion(
      { x: VIEWPORT_WIDTH - 200, y: USABLE_HEIGHT - 150 },
      { width: 200, height: 150 },
    );

    expect(region).toBe('bottom-right');
  });

  test('honours a custom threshold', () => {
    const position = { x: 20, y: 300 };
    const size = { width: 200, height: 150 };

    // 20px from the left: inside the default 32px threshold...
    expect(snapService.getRegion(position, size)).toBe('left');
    // ...but outside a tighter 10px threshold.
    expect(snapService.getRegion(position, size, { threshold: 10 })).toBeNull();
  });
});

describe('SnapService.getLayout', () => {
  test('maps the top region to a maximize layout', () => {
    expect(snapService.getLayout('top')).toEqual({ maximize: true });
  });

  test('computes a half-width left layout', () => {
    expect(snapService.getLayout('left')).toEqual({
      size: { width: VIEWPORT_WIDTH / 2, height: USABLE_HEIGHT },
      position: { x: 0, y: 0 },
    });
  });

  test('computes a right layout anchored to the horizontal midpoint', () => {
    expect(snapService.getLayout('right')).toEqual({
      size: { width: VIEWPORT_WIDTH / 2, height: USABLE_HEIGHT },
      position: { x: VIEWPORT_WIDTH / 2, y: 0 },
    });
  });

  test('computes a bottom-left quarter layout', () => {
    expect(snapService.getLayout('bottom-left')).toEqual({
      size: { width: VIEWPORT_WIDTH / 2, height: USABLE_HEIGHT / 2 },
      position: { x: 0, y: USABLE_HEIGHT / 2 },
    });
  });

  test('returns null for an unknown region instead of throwing', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    expect(snapService.getLayout('nowhere')).toBeNull();

    warn.mockRestore();
  });
});

describe('SnapService.getPreviewLayout', () => {
  test('returns null when there is no snap region', () => {
    const preview = snapService.getPreviewLayout(
      { x: 400, y: 300 },
      { width: 200, height: 150 },
    );

    expect(preview).toBeNull();
  });

  test('resolves a maximize region to a concrete rect (viewport minus taskbar)', () => {
    const preview = snapService.getPreviewLayout(
      { x: 400, y: 0 },
      { width: 200, height: 150 },
    );

    expect(preview).toEqual({
      size: { width: VIEWPORT_WIDTH, height: USABLE_HEIGHT },
      position: { x: 0, y: 0 },
    });
  });

  test('passes through a concrete half-screen layout for an edge region', () => {
    const preview = snapService.getPreviewLayout(
      { x: 0, y: 300 },
      { width: 200, height: 150 },
    );

    expect(preview).toEqual({
      size: { width: VIEWPORT_WIDTH / 2, height: USABLE_HEIGHT },
      position: { x: 0, y: 0 },
    });
  });
});

describe('SnapService.getAvailableRegions', () => {
  test('exposes all seven snap regions', () => {
    expect(snapService.getAvailableRegions().sort()).toEqual(
      [
        'bottom-left',
        'bottom-right',
        'left',
        'right',
        'top',
        'top-left',
        'top-right',
      ].sort(),
    );
  });
});
