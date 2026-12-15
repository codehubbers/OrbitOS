/**
 * @fileoverview Tests for #249: resize strategies keep the opposite edge
 * anchored when clamping to minSize, maxSize, or viewport edge 0.
 */
import ResizeStrategyRegistry from '@/system/services/ResizeStrategies';

const baseParams = {
  currentSize: { width: 400, height: 300 },
  currentPosition: { x: 100, y: 120 },
  minSize: { width: 200, height: 150 },
  maxSize: { width: 600, height: 500 },
};

describe('resize opposite-edge anchor clamping (#249)', () => {
  it('keeps the right edge fixed when left resize hits minSize.width', () => {
    const left = ResizeStrategyRegistry.getStrategy('left');
    const result = left.calculate({ ...baseParams, deltaX: 300, deltaY: 0 });
    expect(result.size).toEqual({ width: 200, height: 300 });
    expect(result.position).toEqual({ x: 300, y: 120 });
    expect(result.position.x + result.size.width).toBe(500);
  });

  it('keeps the right edge fixed when left resize hits maxSize.width', () => {
    const left = ResizeStrategyRegistry.getStrategy('left');
    const result = left.calculate({
      ...baseParams,
      currentPosition: { x: 400, y: 120 },
      deltaX: -300,
      deltaY: 0,
    });
    expect(result.size).toEqual({ width: 600, height: 300 });
    expect(result.position).toEqual({ x: 200, y: 120 });
    expect(result.position.x + result.size.width).toBe(800);
  });

  it('keeps the right edge fixed when left resize drags past x = 0', () => {
    const left = ResizeStrategyRegistry.getStrategy('left');
    const result = left.calculate({ ...baseParams, deltaX: -200, deltaY: 0 });
    expect(result.position).toEqual({ x: 0, y: 120 });
    expect(result.size).toEqual({ width: 500, height: 300 });
    expect(result.position.x + result.size.width).toBe(500);
  });

  it('keeps the bottom edge fixed when top resize hits minSize, maxSize, and y = 0', () => {
    const top = ResizeStrategyRegistry.getStrategy('top');

    const minRes = top.calculate({ ...baseParams, deltaX: 0, deltaY: 250 });
    expect(minRes.size).toEqual({ width: 400, height: 150 });
    expect(minRes.position).toEqual({ x: 100, y: 270 });
    expect(minRes.position.y + minRes.size.height).toBe(420);

    const maxRes = top.calculate({
      ...baseParams,
      currentPosition: { x: 100, y: 300 },
      deltaX: 0,
      deltaY: -300,
    });
    expect(maxRes.size).toEqual({ width: 400, height: 500 });
    expect(maxRes.position).toEqual({ x: 100, y: 100 });
    expect(maxRes.position.y + maxRes.size.height).toBe(600);

    const zeroRes = top.calculate({ ...baseParams, deltaX: 0, deltaY: -200 });
    expect(zeroRes.position).toEqual({ x: 100, y: 0 });
    expect(zeroRes.size).toEqual({ width: 400, height: 420 });
    expect(zeroRes.position.y + zeroRes.size.height).toBe(420);
  });

  it('anchors opposite edges for corner strategies (top-left, top-right, bottom-left)', () => {
    const topLeft = ResizeStrategyRegistry.getStrategy('top-left');
    const tlRes = topLeft.calculate({
      ...baseParams,
      deltaX: 300,
      deltaY: 250,
    });
    expect(tlRes).toEqual({
      size: { width: 200, height: 150 },
      position: { x: 300, y: 270 },
    });

    const topRight = ResizeStrategyRegistry.getStrategy('top-right');
    const trRes = topRight.calculate({
      ...baseParams,
      deltaX: 500,
      deltaY: 250,
    });
    expect(trRes).toEqual({
      size: { width: 600, height: 150 },
      position: { x: 100, y: 270 },
    });

    const bottomLeft = ResizeStrategyRegistry.getStrategy('bottom-left');
    const blRes = bottomLeft.calculate({
      ...baseParams,
      deltaX: 300,
      deltaY: 500,
    });
    expect(blRes).toEqual({
      size: { width: 200, height: 500 },
      position: { x: 300, y: 120 },
    });
  });

  it('clamps right and bottom edges without shifting position', () => {
    const right = ResizeStrategyRegistry.getStrategy('right');
    expect(right.calculate({ ...baseParams, deltaX: -300, deltaY: 0 })).toEqual(
      {
        size: { width: 200, height: 300 },
        position: { x: 100, y: 120 },
      },
    );

    const bottomRight = ResizeStrategyRegistry.getStrategy('bottom-right');
    expect(
      bottomRight.calculate({ ...baseParams, deltaX: 400, deltaY: 400 }),
    ).toEqual({
      size: { width: 600, height: 500 },
      position: { x: 100, y: 120 },
    });
  });
});
