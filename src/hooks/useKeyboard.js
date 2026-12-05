// src/hooks/useKeyboard.js
//
// Window-scoped keyboard input for games (#91). The listener lives on the
// element the hook is attached to, so keys only reach the game while its
// window has focus and never leak into other windows, the launcher or text
// fields.

import { useCallback, useRef } from 'react';

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="textbox"]';

// Buttons and links keep their native Enter/Space activation; the game must
// not cancel it. Tab is never intercepted, so focus can always leave.
const ACTIVATABLE_SELECTOR = 'button, a[href], [role="button"]';

/**
 * Returns a keydown handler to attach to the game's focusable root element.
 * Keys pressed while that element (or a child) has focus are forwarded to
 * `onKey` after preventDefault, so arrows/space do not scroll the window.
 *
 * Pass `keys` to limit handling to an explicit allowlist; anything else
 * (Tab, browser keys, OS shortcuts) keeps its default behaviour. Modifier
 * combinations (Ctrl/Meta/Alt + key) always pass through untouched.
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
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target?.closest?.(EDITABLE_SELECTOR)) return;
    if (keysRef.current) {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (!keysRef.current.includes(key)) return;
    }
    if (
      (event.key === ' ' || event.key === 'Enter') &&
      target?.closest?.(ACTIVATABLE_SELECTOR)
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    handlerRef.current(event.key, event);
  }, []);

  return { onKeyDown: handleKeyDown };
}
