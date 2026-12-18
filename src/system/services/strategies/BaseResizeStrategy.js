/**
 * @fileoverview Base Resize Strategy - Base class for all resize strategies
 *
 * This module contains the base class for all resize strategies implementing
 * the Strategy Pattern for window resizing operations.
 */

/**
 * Base class for all resize strategies
 * Implements the Strategy Pattern interface
 */
export default class BaseResizeStrategy {
  /**
   * Calculates new window state based on resize parameters
   * @param {Object} params - Resize parameters
   * @returns {Object} New window state
   */
  calculate(params) {
    throw new Error('calculate method must be implemented by subclass');
  }

  /**
   * Validates and constrains the calculated size and position
   * @param {Object} size - Calculated size {width, height}
   * @param {Object} position - Calculated position {x, y}
   * @param {Object} minSize - Minimum size constraints
   * @param {Object} maxSize - Maximum size constraints
   * @returns {Object} Constrained window state
   */
  constrain(size, position, minSize, maxSize) {
    const constrainedSize = {
      width: Math.max(minSize.width, Math.min(maxSize.width, size.width)),
      height: Math.max(minSize.height, Math.min(maxSize.height, size.height)),
    };

    const constrainedPosition = {
      x: Math.max(0, position.x),
      y: Math.max(0, position.y),
    };

    return {
      size: constrainedSize,
      position: constrainedPosition,
    };
  }

  /**
   * Constrains a leading-edge resize axis (left or top) so the opposite edge
   * (currentPos + currentSpan) remains anchored when clamping to min/max or 0.
   * @param {number} currentPos - Current x or y coordinate
   * @param {number} currentSpan - Current width or height
   * @param {number} delta - Pointer delta along this axis
   * @param {number} minSpan - Minimum allowed width or height
   * @param {number} maxSpan - Maximum allowed width or height
   * @returns {{pos: number, span: number}} Constrained position and span
   */
  constrainLeadingAxis(currentPos, currentSpan, delta, minSpan, maxSpan) {
    const anchor = currentPos + currentSpan;
    const effectiveMax = Math.max(minSpan, Math.min(maxSpan, anchor));
    const span = Math.max(minSpan, Math.min(effectiveMax, currentSpan - delta));
    return {
      pos: Math.max(0, anchor - span),
      span,
    };
  }

  /**
   * Computes constrained { size, position } for any combination of edge drags.
   * @param {Object} params - Resize parameters
   * @param {{horizontal?: 'left'|'right'|null, vertical?: 'top'|'bottom'|null}} edges
   * @returns {{size: {width: number, height: number}, position: {x: number, y: number}}}
   */
  resizeFromEdges(params, { horizontal = null, vertical = null } = {}) {
    const {
      deltaX = 0,
      deltaY = 0,
      currentSize,
      currentPosition,
      minSize,
      maxSize,
    } = params;

    let x = Math.max(0, currentPosition.x);
    let width = currentSize.width;
    if (horizontal === 'left') {
      ({ pos: x, span: width } = this.constrainLeadingAxis(
        currentPosition.x,
        currentSize.width,
        deltaX,
        minSize.width,
        maxSize.width,
      ));
    } else if (horizontal === 'right') {
      width = Math.max(
        minSize.width,
        Math.min(maxSize.width, currentSize.width + deltaX),
      );
    }

    let y = Math.max(0, currentPosition.y);
    let height = currentSize.height;
    if (vertical === 'top') {
      ({ pos: y, span: height } = this.constrainLeadingAxis(
        currentPosition.y,
        currentSize.height,
        deltaY,
        minSize.height,
        maxSize.height,
      ));
    } else if (vertical === 'bottom') {
      height = Math.max(
        minSize.height,
        Math.min(maxSize.height, currentSize.height + deltaY),
      );
    }

    return {
      size: { width, height },
      position: { x, y },
    };
  }
}
