// One right-click menu for the whole OS (#94). Any component opens it with
//
//   const { openMenu } = useContextMenu();
//   <div onContextMenu={(e) => openMenu(e, items, { label: 'Desktop' })} />
//
// Items are described in src/components/ContextMenu.js. Only one menu is open
// at a time; the innermost element that calls openMenu wins.
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import ContextMenu from '@/components/ContextMenu';

const ContextMenuContext = createContext(null);

export function ContextMenuProvider({ children }) {
  const [menu, setMenu] = useState(null); // { id, x, y, items, label }
  const nextId = useRef(0);

  const closeMenu = useCallback(() => setMenu(null), []);

  const openMenu = useCallback((event, items, { label } = {}) => {
    event.preventDefault();
    // Stop outer handlers (e.g. the desktop behind an icon) from replacing
    // this menu with their own.
    event.stopPropagation();
    let x = event.clientX;
    let y = event.clientY;
    // Shift+F10 / the context-menu key report no pointer position: open
    // under the element instead.
    if (!x && !y && event.currentTarget?.getBoundingClientRect) {
      const rect = event.currentTarget.getBoundingClientRect();
      x = rect.left;
      y = rect.bottom;
    }
    nextId.current += 1;
    setMenu({ id: nextId.current, x, y, items, label });
  }, []);

  const value = useMemo(() => ({ openMenu, closeMenu }), [openMenu, closeMenu]);

  return (
    <ContextMenuContext.Provider value={value}>
      {children}
      {menu &&
        createPortal(
          // A new key per open re-runs placement and focuses the first item.
          <ContextMenu
            key={menu.id}
            x={menu.x}
            y={menu.y}
            label={menu.label}
            items={menu.items}
            onClose={closeMenu}
          />,
          document.body,
        )}
    </ContextMenuContext.Provider>
  );
}

export function useContextMenu() {
  const context = useContext(ContextMenuContext);
  if (!context) {
    throw new Error('useContextMenu must be used inside ContextMenuProvider');
  }
  return context;
}
