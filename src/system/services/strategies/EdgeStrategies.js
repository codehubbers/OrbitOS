/**
 * @fileoverview Edge Resize Strategies - Edge resize implementations
 *
 * This module contains resize strategies for edge-based resizing operations.
 */

import BaseResizeStrategy from './BaseResizeStrategy';

/**
 * Strategy for resizing from the top edge
 */
export class TopResizeStrategy extends BaseResizeStrategy {
  calculate(params) {
    return this.resizeFromEdges(params, { vertical: 'top' });
  }
}

/**
 * Strategy for resizing from the bottom edge
 */
export class BottomResizeStrategy extends BaseResizeStrategy {
  calculate(params) {
    return this.resizeFromEdges(params, { vertical: 'bottom' });
  }
}

/**
 * Strategy for resizing from the left edge
 */
export class LeftResizeStrategy extends BaseResizeStrategy {
  calculate(params) {
    return this.resizeFromEdges(params, { horizontal: 'left' });
  }
}

/**
 * Strategy for resizing from the right edge
 */
export class RightResizeStrategy extends BaseResizeStrategy {
  calculate(params) {
    return this.resizeFromEdges(params, { horizontal: 'right' });
  }
}
