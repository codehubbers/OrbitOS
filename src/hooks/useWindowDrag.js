/**
 * @fileoverview useWindowDrag - Encapsulates drag logic and global listeners
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { TASKBAR_HEIGHT } from '@/system/config/window';

export default function useWindowDrag({
  app,
  position,
  size,
  isResizing,
  isMaximized,
  handleResize,
  endResize,
  updateWindow,
  dispatch,
  applySnapIfAny,
  clearPreview,
  updatePreviewFor,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef({ startX: 0, startY: 0 });

  const handleMouseDown = useCallback(
    (e) => {
      if (isResizing || isMaximized) return;
      setIsDragging(true);
      dragRef.current = {
        startX: e.clientX - position.x,
        startY: e.clientY - position.y,
      };
      dispatch({ type: 'SET_ACTIVE_APP', payload: app.id });
    },
    [isResizing, isMaximized, position.x, position.y, dispatch, app.id],
  );

  // The position the drag last applied. mouseup commits this rather than the
  // `position` prop, which can be a render behind the pointer.
  const latestPositionRef = useRef(position);
  latestPositionRef.current = isDragging ? latestPositionRef.current : position;

  // mousemove fires far more often than the screen refreshes (several times
  // per frame on high-rate mice). Only the newest event per animation frame
  // is applied, so each frame costs one state update instead of many (#238).
  const pendingEventRef = useRef(null);
  const frameRef = useRef(null);

  const applyMove = useCallback(
    (e) => {
      if (isDragging && !isResizing) {
        const newPosition = {
          x: e.clientX - dragRef.current.startX,
          y: e.clientY - dragRef.current.startY,
        };

        const constrainedPosition = {
          x: Math.max(
            0,
            Math.min(newPosition.x, window.innerWidth - size.width),
          ),
          y: Math.max(
            0,
            Math.min(
              newPosition.y,
              window.innerHeight - size.height - TASKBAR_HEIGHT,
            ),
          ),
        };

        latestPositionRef.current = constrainedPosition;
        updateWindow(size, constrainedPosition);
        if (updatePreviewFor) {
          updatePreviewFor(constrainedPosition, size);
        }
      } else if (isResizing) {
        handleResize(e);
        clearPreview();
      }
    },
    [
      isDragging,
      isResizing,
      size,
      updateWindow,
      handleResize,
      clearPreview,
      updatePreviewFor,
    ],
  );

  // The frame callback always runs the newest applyMove, never a stale one.
  const applyMoveRef = useRef(applyMove);
  applyMoveRef.current = applyMove;

  const flushPendingMove = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    const pending = pendingEventRef.current;
    pendingEventRef.current = null;
    if (pending) applyMoveRef.current(pending);
  }, []);

  const handleMouseMove = useCallback((e) => {
    pendingEventRef.current = e;
    if (frameRef.current === null) {
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        const pending = pendingEventRef.current;
        pendingEventRef.current = null;
        if (pending) applyMoveRef.current(pending);
      });
    }
  }, []);

  const handleMouseUp = useCallback(() => {
    // Apply the last move before committing, so a release right after a fast
    // flick lands where the pointer was, not one frame behind.
    flushPendingMove();
    if (isDragging) {
      setIsDragging(false);
      const finalPosition = latestPositionRef.current;
      const snapped = applySnapIfAny(finalPosition, size);
      if (!snapped) {
        dispatch({
          type: 'MOVE_APP',
          payload: { id: app.id, position: finalPosition },
        });
      }
      clearPreview();
    }
    if (isResizing && endResize) {
      endResize();
    }
  }, [
    flushPendingMove,
    isDragging,
    isResizing,
    size,
    dispatch,
    app.id,
    applySnapIfAny,
    clearPreview,
    endResize,
  ]);

  useEffect(() => {
    const onMove = (e) => handleMouseMove(e);
    const onUp = () => handleMouseUp();
    if (isDragging || isResizing) {
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    }
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp]);

  // Never leave a frame scheduled against an unmounted window.
  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  return { isDragging, handleMouseDown, handleMouseMove, handleMouseUp };
}
