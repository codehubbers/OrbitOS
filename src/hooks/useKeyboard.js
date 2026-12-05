// src/hooks/useKeyboard.js
//
// Window-scoped keyboard input for games (#91). The listener lives on the
// element the hook is attached to, so keys only reach the game while its
// window has focus and never leak into other windows, the launcher or text
// fields.

import { useCallback, useRef } from 'react';

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="textbox"]';

/**
 * Returns a ref callback to attach to the game's focusable root element.
 * Keys pressed while that element (or a child) has focus are forwarded to
 * `onKey` after preventDefault, so arrows/space do not scroll the window.
 *
 * @param {(key: string, event: KeyboardEvent) => void} onKey
 * @param {{ keys?: string[] }} [options] - limit handling to these keys
 */
export default function useKeyboard(onKey, { keys } = {}) {
  const handlerRef = useRef(onKey);
  handlerRef.current = onKey;
  const keysRef = useRef(keys);
  keysRef.current = keys;

  const handleKeyDown = useCallback((event) => {
    if (event.target?.closest?.(EDITABLE_SELECTOR)) return;
    if (keysRef.current && !keysRef.current.includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    handlerRef.current(event.key, event);
  }, []);

  /** Attach to the root element: makes it focusable and wires the listener. */
  const bind = useCallback(
    (element) => {
      if (!element) return undefined;
      element.addEventListener('keydown', handleKeyDown);
      return () => element.removeEventListener('keydown', handleKeyDown);
    },
    [handleKeyDown],
  );

  return { onKeyDown: handleKeyDown, bind };
}
