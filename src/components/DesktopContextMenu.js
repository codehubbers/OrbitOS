// Right-click menu for the empty desktop (#93): icon arrangement only for
// now. The full context-menu work (icons, files, more desktop actions) is
// #94, which can grow this component.
import { useEffect, useRef } from 'react';
import { useTheme } from '@/context/ThemeContext';

const MENU_WIDTH = 200;

export default function DesktopContextMenu({ x, y, label, items, onClose }) {
  const { theme } = useTheme();
  const ref = useRef(null);

  useEffect(() => {
    ref.current?.querySelector('[role="menuitem"]')?.focus();
    const onPointerDown = (e) => {
      if (!ref.current?.contains(e.target)) onClose();
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const buttons = [...ref.current.querySelectorAll('[role="menuitem"]')];
      const i = buttons.indexOf(document.activeElement);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      buttons[(i + step + buttons.length) % buttons.length]?.focus();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  // Keep the menu on screen near the right and bottom edges.
  const left =
    typeof window === 'undefined'
      ? x
      : Math.min(x, window.innerWidth - MENU_WIDTH - 8);
  const top =
    typeof window === 'undefined'
      ? y
      : Math.min(y, window.innerHeight - items.length * 40 - 72);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      className={`fixed z-[60] py-1 rounded-lg shadow-xl border ${theme.window.bg} ${theme.window.border}`}
      style={{ left, top, width: MENU_WIDTH }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={`w-full text-left px-4 py-2 text-sm ${theme.window.text} hover:bg-blue-500 hover:text-white focus:bg-blue-500 focus:text-white focus:outline-none`}
          onClick={() => {
            item.onSelect();
            onClose();
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
