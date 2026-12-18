// Right-click menu (#94), rendered by ContextMenuProvider. Started as the
// desktop-only menu from #93; any component can now open one through
// useContextMenu() (see src/context/ContextMenuContext.js).
//
// Item shape: { label, onClick, icon?, shortcut?, disabled? }, or
// { separator: true } for a divider.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

const EDGE = 8; // px kept free between the menu and the screen edge

/**
 * Where to put a menu of the given size opened at (x, y): at the cursor,
 * flipped to the other side of it when it would cross the right or bottom
 * edge, and clamped so it never leaves the screen.
 */
export function placeMenu(x, y, width, height, viewport) {
  let left = x + width > viewport.width - EDGE ? x - width : x;
  let top = y + height > viewport.height - EDGE ? y - height : y;
  left = Math.max(EDGE, Math.min(left, viewport.width - width - EDGE));
  top = Math.max(EDGE, Math.min(top, viewport.height - height - EDGE));
  return { left, top };
}

const enabledItems = (menu) => [
  ...menu.querySelectorAll('[role="menuitem"]:not([disabled])'),
];

export default function ContextMenu({ x, y, label, items, onClose }) {
  const { theme } = useTheme();
  const ref = useRef(null);
  const returnFocus = useRef(null);
  const [position, setPosition] = useState(null);

  // Measure before paint so the menu never flashes off screen.
  useLayoutEffect(() => {
    const { offsetWidth, offsetHeight } = ref.current;
    setPosition(
      placeMenu(x, y, offsetWidth, offsetHeight, {
        width: window.innerWidth,
        height: window.innerHeight,
      }),
    );
  }, [x, y, items]);

  // Focus the first item once placed: while hidden for measuring it can't
  // take focus.
  useEffect(() => {
    if (position && !ref.current.contains(document.activeElement)) {
      enabledItems(ref.current)[0]?.focus();
    }
  }, [position]);

  useEffect(() => {
    returnFocus.current = document.activeElement;

    // Keys are read on the window so they work even if focus is elsewhere.
    const onKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        onClose();
        // Esc/Tab give focus back to where it was before the menu opened.
        returnFocus.current?.focus?.();
        return;
      }
      if (!ref.current) return;
      const buttons = enabledItems(ref.current);
      const i = buttons.indexOf(document.activeElement);
      const next = {
        ArrowDown: (i + 1) % buttons.length,
        ArrowUp: (i - 1 + buttons.length) % buttons.length,
        Home: 0,
        End: buttons.length - 1,
      }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      buttons[next]?.focus();
    };
    const outside = (e) => !ref.current?.contains(e.target);
    const onPointerDown = (e) => outside(e) && onClose();
    const onScroll = (e) => outside(e) && onClose();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      className={`fixed min-w-[200px] py-1 rounded-lg shadow-xl ${theme.app.dropdown_bg}`}
      style={{
        // Above every window: their z-index grows from 1000 with each focus
        // (10000+ when always on top). One below SnapPreview's maximum.
        zIndex: 2147483646,
        left: position?.left ?? x,
        top: position?.top ?? y,
        visibility: position ? 'visible' : 'hidden',
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, index) =>
        item.separator ? (
          <div
            key={`separator-${index}`}
            role="separator"
            className={`my-1 border-t ${theme.window.border}`}
          />
        ) : (
          <button
            // Labels can repeat (two "Open"s from different apps), so key by
            // position: the list is fixed for the life of one open menu.
            key={index}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            className={`w-full text-start px-4 py-2 text-sm flex items-center gap-3 focus:outline-none ${theme.app.text} ${
              item.disabled
                ? 'opacity-50 cursor-not-allowed'
                : `${theme.app.dropdown_item_hover} ${theme.app.dropdown_item_focus ?? ''}`
            }`}
            // Hover moves focus too, so mouse and keyboard share one highlight.
            onPointerMove={(e) => e.currentTarget.focus()}
            onClick={() => {
              onClose();
              item.onClick?.();
            }}
          >
            {item.icon && (
              <span aria-hidden="true" className="w-4 text-center">
                {item.icon}
              </span>
            )}
            <span className="flex-1">{item.label}</span>
            {item.shortcut && (
              <span
                dir="ltr"
                className={`text-xs ms-4 ${theme.app.text_subtle}`}
              >
                {item.shortcut}
              </span>
            )}
          </button>
        ),
      )}
    </div>
  );
}
