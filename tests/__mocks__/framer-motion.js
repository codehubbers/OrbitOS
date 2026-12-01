const React = require('react');

const createMotionComponent = (tag) => {
  const Component = React.forwardRef((props, ref) => {
    const { whileHover, whileTap, ...rest } = props;
    return React.createElement(tag, { ...rest, ref });
  });
  Component.displayName = `motion.${tag}`;
  return Component;
};

module.exports = {
  motion: {
    button: createMotionComponent('button'),
    div: createMotionComponent('div'),
  },
  AnimatePresence: ({ children }) => children,
};
