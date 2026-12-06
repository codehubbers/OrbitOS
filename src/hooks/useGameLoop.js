// src/hooks/useGameLoop.js
//
// Shared requestAnimationFrame game loop (#91). The loop only runs while
// `running` is true, so games pause when their window is minimised or loses
// focus, and no frames burn in the background.
//
// The callback receives the elapsed time in milliseconds since the previous
// frame, clamped so a backgrounded tab does not produce a huge jump when it
// comes back.

import { useEffect, useRef } from 'react';

// A frame longer than this is treated as "the tab was asleep": report the
// clamp value instead of the real gap, so physics stays stable.
export const MAX_FRAME_MS = 100;

/**
 * @param {(deltaMs: number) => void} onFrame - called once per frame while running
 * @param {{ running?: boolean }} [options]
 */
export default function useGameLoop(onFrame, { running = true } = {}) {
  const frameRef = useRef(onFrame);
  frameRef.current = onFrame;

  useEffect(() => {
    if (!running) return undefined;

    let rafId = 0;
    let last = null;

    const tick = (now) => {
      // First frame after (re)starting reports a zero delta.
      const delta = last === null ? 0 : Math.min(now - last, MAX_FRAME_MS);
      last = now;
      frameRef.current(delta);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running]);
}
