const React = require('react');

const cache = new Map();

const motionComponentFor = (tag) => {
  if (!cache.has(tag)) {
    const Component = React.forwardRef((props, ref) => {
      const { whileHover, whileTap, initial, animate, ...rest } = props;
      return React.createElement(tag, { ...rest, ref });
    });
    Component.displayName = `motion.${tag}`;
    cache.set(tag, Component);
  }
  return cache.get(tag);
};

// Module-interop keys must stay undefined, otherwise babel treats this stub as
// an ES module and the named imports resolve to nothing.
const INTEROP_KEYS = new Set([
  '__esModule',
  'default',
  'then',
  'constructor',
  'prototype',
]);

// Reorder renders plain elements; dragging itself isn't simulated in jsdom.
const createReorderComponent = (defaultTag, name) => {
  const Component = React.forwardRef((props, ref) => {
    const {
      as = defaultTag,
      axis,
      values,
      value,
      onReorder,
      dragListener,
      dragControls,
      onDragEnd,
      layout,
      ...rest
    } = props;
    return React.createElement(as, { ...rest, ref });
  });
  Component.displayName = `Reorder.${name}`;
  return Component;
};

module.exports = {
  // Real framer-motion provides a component for every HTML tag. Listing them
  // by hand silently rendered any unlisted tag as `undefined`, which only
  // failed at render time for the components that happened to be untested.
  motion: new Proxy(
    {},
    {
      get: (target, tag) =>
        typeof tag === 'symbol' || INTEROP_KEYS.has(tag)
          ? undefined
          : motionComponentFor(tag),
    },
  ),
  AnimatePresence: ({ children }) => children,
  MotionConfig: ({ children }) => children,
  Reorder: {
    Group: createReorderComponent('ul', 'Group'),
    Item: createReorderComponent('li', 'Item'),
  },
  useDragControls: () => ({ start: () => {} }),
};
