// #238: dragging applied every mousemove synchronously, so a high-rate mouse
// caused several React updates per frame. Moves are now coalesced to one per
// animation frame, and mouseup applies the last pending move before it commits.
import { act, renderHook } from '@testing-library/react';
import useWindowDrag from '@/hooks/useWindowDrag';

let frames;

beforeEach(() => {
  frames = new Map();
  let nextId = 1;
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    const id = nextId++;
    frames.set(id, cb);
    return id;
  });
  jest
    .spyOn(window, 'cancelAnimationFrame')
    .mockImplementation((id) => frames.delete(id));
  window.innerWidth = 1200;
  window.innerHeight = 800;
});

afterEach(() => jest.restoreAllMocks());

const runFrame = () =>
  act(() => {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach((cb) => cb(performance.now()));
  });

function setup() {
  const props = {
    app: { id: 'notes' },
    position: { x: 100, y: 100 },
    size: { width: 400, height: 300 },
    isResizing: false,
    isMaximized: false,
    handleResize: jest.fn(),
    endResize: jest.fn(),
    updateWindow: jest.fn(),
    dispatch: jest.fn(),
    applySnapIfAny: jest.fn(() => false),
    clearPreview: jest.fn(),
    updatePreviewFor: jest.fn(),
  };
  const hook = renderHook(() => useWindowDrag(props));
  act(() =>
    hook.result.current.handleMouseDown({ clientX: 110, clientY: 110 }),
  );
  return { props, hook };
}

const move = (x, y) =>
  act(() => {
    document.dispatchEvent(
      new MouseEvent('mousemove', { clientX: x, clientY: y }),
    );
  });

it('applies only the newest of several moves within one frame', () => {
  const { props } = setup();
  move(120, 120);
  move(130, 140);
  move(150, 160);
  expect(props.updateWindow).not.toHaveBeenCalled();

  runFrame();
  expect(props.updateWindow).toHaveBeenCalledTimes(1);
  expect(props.updateWindow).toHaveBeenCalledWith(props.size, {
    x: 140,
    y: 150,
  });
  expect(props.updatePreviewFor).toHaveBeenCalledTimes(1);
});

it('applies a move still waiting for its frame before committing on mouseup', () => {
  const { props } = setup();
  move(310, 210);
  act(() => {
    document.dispatchEvent(new MouseEvent('mouseup'));
  });

  expect(props.updateWindow).toHaveBeenCalledWith(props.size, {
    x: 300,
    y: 200,
  });
  expect(props.applySnapIfAny).toHaveBeenCalledWith(
    { x: 300, y: 200 },
    props.size,
  );
  expect(props.dispatch).toHaveBeenLastCalledWith({
    type: 'MOVE_APP',
    payload: { id: 'notes', position: { x: 300, y: 200 } },
  });
  expect(frames.size).toBe(0);
});

it('still keeps the window inside the screen', () => {
  const { props } = setup();
  move(5000, 5000);
  runFrame();
  expect(props.updateWindow).toHaveBeenLastCalledWith(props.size, {
    x: 1200 - 400,
    y: 800 - 300 - 64,
  });
});

it('cancels a scheduled frame when the window unmounts mid-drag', () => {
  const { props, hook } = setup();
  move(200, 200);
  expect(frames.size).toBe(1);
  hook.unmount();
  expect(frames.size).toBe(0);
  expect(props.updateWindow).not.toHaveBeenCalled();
});
