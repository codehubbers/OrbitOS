/**
 * @fileoverview Corner Resize Strategies - Corner resize implementations
 *
 * This module contains resize strategies for corner-based resizing operations.
 */

import BaseResizeStrategy from './BaseResizeStrategy';

/**
 * Strategy for resizing from the top-left corner
 */
export class TopLeftResizeStrategy extends BaseResizeStrategy {
  calculate(params) {
    return this.resizeFromEdges(params, {
      horizontal: 'left',
      vertical: 'top',
    });
  }
}

/**
 * Strategy for resizing from the top-right corner
 */
export class TopRightResizeStrategy extends BaseResizeStrategy {
  calculate(params) {
    return this.resizeFromEdges(params, {
      horizontal: 'right',
      vertical: 'top',
    });
  }
}

/**
 * Strategy for resizing from the bottom-left corner
 */
export class BottomLeftResizeStrategy extends BaseResizeStrategy {
  calculate(params) {
    return this.resizeFromEdges(params, {
      horizontal: 'left',
      vertical: 'bottom',
    });
  }
}

/**
 * Strategy for resizing from the bottom-right corner
 */
export class BottomRightResizeStrategy extends BaseResizeStrategy {
  calculate(params) {
    return this.resizeFromEdges(params, {
      horizontal: 'right',
      vertical: 'bottom',
    });
  }
}
