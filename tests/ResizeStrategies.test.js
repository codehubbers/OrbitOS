/**
 * @fileoverview Unit tests for the window resize strategies (#105)
 *
 * Covers BaseResizeStrategy.constrain, the four edge and four corner
 * strategies, and the ResizeStrategies registry that hands them out.
 */

import resizeStrategyRegistry from '../src/system/services/ResizeStrategies';
import BaseResizeStrategy from '../src/system/services/strategies/BaseResizeStrategy';
import {
  TopResizeStrategy,
  BottomResizeStrategy,
  LeftResizeStrategy,
  RightResizeStrategy,
} from '../src/system/services/strategies/EdgeStrategies';
import {
  TopLeftResizeStrategy,
  TopRightResizeStrategy,
  BottomLeftResizeStrategy,
  BottomRightResizeStrategy,
} from '../src/system/services/strategies/CornerStrategies';

const MIN = { width: 200, height: 150 };
const MAX = { width: 1200, height: 800 };

// A 400x300 window at (100, 100), moved 50px right and 30px down.
const makeParams = (overrides = {}) => ({
  deltaX: 50,
  deltaY: 30,
  currentSize: { width: 400, height: 300 },
  currentPosition: { x: 100, y: 100 },
  minSize: MIN,
  maxSize: MAX,
  ...overrides,
});

describe('BaseResizeStrategy', () => {
  const base = new BaseResizeStrategy();

  it('throws if calculate is not implemented', () => {
    expect(() => base.calculate(makeParams())).toThrow(
      'calculate method must be implemented by subclass',
    );
  });

  it('keeps a size and position that are already valid', () => {
    expect(
      base.constrain({ width: 500, height: 400 }, { x: 10, y: 20 }, MIN, MAX),
    ).toEqual({
      size: { width: 500, height: 400 },
      position: { x: 10, y: 20 },
    });
  });

  it('raises a size below the minimum', () => {
    const { size } = base.constrain(
      { width: 50, height: 20 },
      { x: 0, y: 0 },
      MIN,
      MAX,
    );

    expect(size).toEqual({ width: 200, height: 150 });
  });

  it('lowers a size above the maximum', () => {
    const { size } = base.constrain(
      { width: 5000, height: 3000 },
      { x: 0, y: 0 },
      MIN,
      MAX,
    );

    expect(size).toEqual({ width: 1200, height: 800 });
  });

  it('clamps each dimension on its own', () => {
    const { size } = base.constrain(
      { width: 5000, height: 20 },
      { x: 0, y: 0 },
      MIN,
      MAX,
    );

    expect(size).toEqual({ width: 1200, height: 150 });
  });

  it('keeps sizes exactly on the limits', () => {
    expect(
      base.constrain({ width: 200, height: 800 }, { x: 0, y: 0 }, MIN, MAX)
        .size,
    ).toEqual({ width: 200, height: 800 });
  });

  it('moves a negative position back to 0', () => {
    const { position } = base.constrain(
      { width: 400, height: 300 },
      { x: -40, y: -10 },
      MIN,
      MAX,
    );

    expect(position).toEqual({ x: 0, y: 0 });
  });

  it('does not cap the position on the right or bottom', () => {
    const { position } = base.constrain(
      { width: 400, height: 300 },
      { x: 9000, y: 9000 },
      MIN,
      MAX,
    );

    expect(position).toEqual({ x: 9000, y: 9000 });
  });
});

describe('edge strategies', () => {
  it('top: grows upwards when dragged up', () => {
    const result = new TopResizeStrategy().calculate(
      makeParams({ deltaY: -30 }),
    );

    expect(result).toEqual({
      size: { width: 400, height: 330 },
      position: { x: 100, y: 70 },
    });
  });

  it('top: shrinks from the top when dragged down', () => {
    const result = new TopResizeStrategy().calculate(makeParams());

    expect(result).toEqual({
      size: { width: 400, height: 270 },
      position: { x: 100, y: 130 },
    });
  });

  it('bottom: changes only the height', () => {
    const result = new BottomResizeStrategy().calculate(makeParams());

    expect(result).toEqual({
      size: { width: 400, height: 330 },
      position: { x: 100, y: 100 },
    });
  });

  it('left: grows to the left when dragged left', () => {
    const result = new LeftResizeStrategy().calculate(
      makeParams({ deltaX: -50 }),
    );

    expect(result).toEqual({
      size: { width: 450, height: 300 },
      position: { x: 50, y: 100 },
    });
  });

  it('left: shrinks from the left when dragged right', () => {
    const result = new LeftResizeStrategy().calculate(makeParams());

    expect(result).toEqual({
      size: { width: 350, height: 300 },
      position: { x: 150, y: 100 },
    });
  });

  it('right: changes only the width', () => {
    const result = new RightResizeStrategy().calculate(makeParams());

    expect(result).toEqual({
      size: { width: 450, height: 300 },
      position: { x: 100, y: 100 },
    });
  });

  it('ignores the delta on the other axis', () => {
    const params = makeParams({ deltaX: 999, deltaY: 999 });

    expect(new TopResizeStrategy().calculate(params).size.width).toBe(400);
    expect(new BottomResizeStrategy().calculate(params).size.width).toBe(400);
    expect(new LeftResizeStrategy().calculate(params).size.height).toBe(300);
    expect(new RightResizeStrategy().calculate(params).size.height).toBe(300);
  });

  it('respects the minimum size', () => {
    const shrink = makeParams({ deltaX: -1000, deltaY: -1000 });

    expect(new RightResizeStrategy().calculate(shrink).size.width).toBe(200);
    expect(new BottomResizeStrategy().calculate(shrink).size.height).toBe(150);
  });

  it('respects the maximum size', () => {
    const grow = makeParams({ deltaX: 5000, deltaY: 5000 });

    expect(new RightResizeStrategy().calculate(grow).size.width).toBe(1200);
    expect(new BottomResizeStrategy().calculate(grow).size.height).toBe(800);
  });

  it('keeps the window on screen when the top edge is dragged above 0', () => {
    const result = new TopResizeStrategy().calculate(
      makeParams({ deltaY: -150 }),
    );

    expect(result.position.y).toBe(0);
  });

  it('keeps the window on screen when the left edge is dragged past 0', () => {
    const result = new LeftResizeStrategy().calculate(
      makeParams({ deltaX: -150 }),
    );

    expect(result.position.x).toBe(0);
  });
});

describe('corner strategies', () => {
  it('top-left: moves both edges it holds', () => {
    const result = new TopLeftResizeStrategy().calculate(makeParams());

    expect(result).toEqual({
      size: { width: 350, height: 270 },
      position: { x: 150, y: 130 },
    });
  });

  it('top-right: grows right and shrinks from the top', () => {
    const result = new TopRightResizeStrategy().calculate(makeParams());

    expect(result).toEqual({
      size: { width: 450, height: 270 },
      position: { x: 100, y: 130 },
    });
  });

  it('bottom-left: shrinks from the left and grows down', () => {
    const result = new BottomLeftResizeStrategy().calculate(makeParams());

    expect(result).toEqual({
      size: { width: 350, height: 330 },
      position: { x: 150, y: 100 },
    });
  });

  it('bottom-right: grows both ways and never moves', () => {
    const result = new BottomRightResizeStrategy().calculate(makeParams());

    expect(result).toEqual({
      size: { width: 450, height: 330 },
      position: { x: 100, y: 100 },
    });
  });

  it('top-left: grows up and left when dragged that way', () => {
    const result = new TopLeftResizeStrategy().calculate(
      makeParams({ deltaX: -50, deltaY: -30 }),
    );

    expect(result).toEqual({
      size: { width: 450, height: 330 },
      position: { x: 50, y: 70 },
    });
  });

  it('bottom-right: clamps to the minimum and maximum size', () => {
    const strategy = new BottomRightResizeStrategy();

    expect(
      strategy.calculate(makeParams({ deltaX: -1000, deltaY: -1000 })).size,
    ).toEqual(MIN);
    expect(
      strategy.calculate(makeParams({ deltaX: 5000, deltaY: 5000 })).size,
    ).toEqual(MAX);
  });

  it('a zero delta leaves every corner unchanged', () => {
    const params = makeParams({ deltaX: 0, deltaY: 0 });
    const unchanged = {
      size: { width: 400, height: 300 },
      position: { x: 100, y: 100 },
    };

    [
      TopLeftResizeStrategy,
      TopRightResizeStrategy,
      BottomLeftResizeStrategy,
      BottomRightResizeStrategy,
    ].forEach((Strategy) => {
      expect(new Strategy().calculate(params)).toEqual(unchanged);
    });
  });
});

describe('ResizeStrategies registry', () => {
  it('lists all eight directions', () => {
    expect(resizeStrategyRegistry.getAvailableDirections().sort()).toEqual(
      [
        'bottom',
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

  it.each([
    ['top', TopResizeStrategy],
    ['bottom', BottomResizeStrategy],
    ['left', LeftResizeStrategy],
    ['right', RightResizeStrategy],
    ['top-left', TopLeftResizeStrategy],
    ['top-right', TopRightResizeStrategy],
    ['bottom-left', BottomLeftResizeStrategy],
    ['bottom-right', BottomRightResizeStrategy],
  ])('returns the %s strategy', (direction, Strategy) => {
    const strategy = resizeStrategyRegistry.getStrategy(direction);

    expect(strategy).toBeInstanceOf(Strategy);
    expect(strategy).toBeInstanceOf(BaseResizeStrategy);
  });

  it('returns the same instance each time', () => {
    expect(resizeStrategyRegistry.getStrategy('top')).toBe(
      resizeStrategyRegistry.getStrategy('top'),
    );
  });

  it('throws for an unknown direction', () => {
    expect(() => resizeStrategyRegistry.getStrategy('middle')).toThrow(
      "Resize strategy for direction 'middle' not found",
    );
  });
});
