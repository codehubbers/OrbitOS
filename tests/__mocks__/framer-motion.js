const React = require('react');

const createMotionComponent = (tag) => {
  const Component = React.forwardRef((props, ref) => {
    const { whileHover, whileTap, initial, animate, ...rest } = props;
    return React.createElement(tag, { ...rest, ref });
  });
  Component.displayName = `motion.${tag}`;
  return Component;
};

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
  motion: {
    button: createMotionComponent('button'),
    div: createMotionComponent('div'),
    section: createMotionComponent('section'),
  },
  AnimatePresence: ({ children }) => children,
  MotionConfig: ({ children }) => children,
  Reorder: {
    Group: createReorderComponent('ul', 'Group'),
    Item: createReorderComponent('li', 'Item'),
  },
  useDragControls: () => ({ start: () => {} }),
};
