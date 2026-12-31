import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Paint from '@/pages/apps/paint';
import PaintApp from '@/system/apps/PaintApp';
import AppRegistry from '@/system/services/AppRegistry';
import {
  createHistory,
  floodFill,
  hexToRgba,
  isOpenableImage,
  rgbToHex,
  toPngName,
} from '@/lib/paint';

let mockLocale = 'en';

jest.mock('@/context/I18nContext', () => ({
  useI18n: () => {
    const { messagesFor, translate } = jest.requireActual('@/lib/i18n');
    return {
      locale: mockLocale,
      t: (key, vars) =>
        translate(messagesFor(mockLocale), messagesFor('en'), key, vars),
    };
  },
}));

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: {
        bg: 'bg-white',
        text: 'text-black',
        text_subtle: 'text-gray-500',
        toolbar: 'bg-gray-100',
        toolbarButton: 'hover:bg-gray-200',
        toolbar_button_active: 'bg-blue-500 text-white',
        input: 'border',
      },
    },
  }),
}));

// jsdom has no canvas and no PointerEvent: stub both.
let contexts;
const makeContext = (canvas) => ({
  canvas,
  fillRect: jest.fn(),
  clearRect: jest.fn(),
  drawImage: jest.fn(),
  beginPath: jest.fn(),
  moveTo: jest.fn(),
  lineTo: jest.fn(),
  arc: jest.fn(),
  rect: jest.fn(),
  ellipse: jest.fn(),
  stroke: jest.fn(),
  fill: jest.fn(),
  putImageData: jest.fn(),
  getImageData: jest.fn((x, y, w, h) => ({
    width: w,
    height: h,
    data: new Uint8ClampedArray(4),
  })),
});

beforeAll(() => {
  if (!window.PointerEvent) {
    window.PointerEvent = class PointerEvent extends MouseEvent {
      constructor(type, init = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
        this.pointerType = init.pointerType ?? 'mouse';
        this.pressure = init.pressure ?? 0.5;
      }
    };
  }
});

beforeEach(() => {
  mockLocale = 'en';
  contexts = new Map();
  jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation(function getContext() {
      if (!contexts.has(this)) contexts.set(this, makeContext(this));
      return contexts.get(this);
    });
  jest
    .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue('data:image/png;base64,AAAA');
  global.fetch = jest.fn();
});

afterEach(() => {
  jest.restoreAllMocks();
  delete global.fetch;
});

const canvas = () => screen.getByRole('img', { name: 'Drawing canvas' });

function drawStroke() {
  const el = canvas();
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 40, clientY: 30 });
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 40, clientY: 30 });
}

describe('Paint app manifest', () => {
  it('defines id, name, icon and component', () => {
    expect(PaintApp).toMatchObject({
      id: 'paint',
      name: 'Paint',
      icon: '/icons/apps/paint.svg',
      component: 'paint',
    });
  });

  it('is registered in the AppRegistry', () => {
    expect(AppRegistry.getAllApps().find((a) => a.id === 'paint')).toBe(
      PaintApp,
    );
  });
});

describe('Paint toolbar', () => {
  it('renders the tools, history and file controls', () => {
    render(<Paint />);

    expect(
      screen.getByRole('toolbar', { name: 'Paint tools' }),
    ).toBeInTheDocument();
    [
      'Brush',
      'Eraser',
      'Line',
      'Rectangle',
      'Ellipse',
      'Fill bucket',
      'Colour picker',
      'Undo',
      'Redo',
      'Save as PNG',
      'Open image',
      'New drawing',
    ].forEach((name) =>
      expect(screen.getByRole('button', { name })).toBeInTheDocument(),
    );
    expect(screen.getByLabelText('Colour')).toHaveValue('#000000');
    expect(screen.getByLabelText('Brush size')).toBeInTheDocument();
    expect(canvas()).toBeInTheDocument();
  });

  it('marks exactly one tool as pressed and switches on click', () => {
    render(<Paint />);

    expect(screen.getByRole('button', { name: 'Brush' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Rectangle' }));

    expect(screen.getByRole('button', { name: 'Rectangle' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Brush' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(
      screen
        .getAllByRole('button')
        .filter((b) => b.getAttribute('aria-pressed') === 'true'),
    ).toHaveLength(1);
  });

  it('draws a shape on the document when a drag ends', () => {
    render(<Paint />);
    fireEvent.click(screen.getByRole('button', { name: 'Ellipse' }));
    drawStroke();

    const documentCtx = [...contexts.values()].find(
      (ctx) => ctx.ellipse.mock.calls.length > 0 && ctx.canvas !== canvas(),
    );
    expect(documentCtx).toBeTruthy();
  });
});

describe('Paint undo/redo', () => {
  it('enables undo after a stroke and moves through the history', () => {
    render(<Paint />);
    const undo = screen.getByRole('button', { name: 'Undo' });
    const redo = screen.getByRole('button', { name: 'Redo' });

    expect(undo).toBeDisabled();
    expect(redo).toBeDisabled();

    drawStroke();
    expect(undo).toBeEnabled();
    expect(redo).toBeDisabled();

    fireEvent.click(undo);
    expect(undo).toBeDisabled();
    expect(redo).toBeEnabled();

    fireEvent.click(redo);
    expect(undo).toBeEnabled();
    expect(redo).toBeDisabled();
  });

  it('a new stroke after undo clears the redo stack', () => {
    render(<Paint />);
    drawStroke();
    drawStroke();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Redo' })).toBeEnabled();

    drawStroke();
    expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled();
  });

  it('handles Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z inside the app', () => {
    render(<Paint />);
    drawStroke();
    const undo = screen.getByRole('button', { name: 'Undo' });
    const redo = screen.getByRole('button', { name: 'Redo' });

    fireEvent.keyDown(canvas(), { key: 'z', ctrlKey: true });
    expect(undo).toBeDisabled();

    fireEvent.keyDown(canvas(), { key: 'y', ctrlKey: true });
    expect(redo).toBeDisabled();

    fireEvent.keyDown(canvas(), { key: 'z', ctrlKey: true });
    fireEvent.keyDown(canvas(), { key: 'Z', ctrlKey: true, shiftKey: true });
    expect(undo).toBeEnabled();
    expect(redo).toBeDisabled();
  });

  it('ignores the shortcut outside the app and in the file name field', () => {
    render(
      <div>
        <button type="button">elsewhere</button>
        <Paint />
      </div>,
    );
    drawStroke();
    const undo = screen.getByRole('button', { name: 'Undo' });

    fireEvent.keyDown(screen.getByText('elsewhere'), {
      key: 'z',
      ctrlKey: true,
    });
    fireEvent.keyDown(screen.getByLabelText('File name'), {
      key: 'z',
      ctrlKey: true,
    });
    expect(undo).toBeEnabled();
  });
});

describe('Paint saving', () => {
  it('saves a PNG to the files API, then updates the same file', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ file: { _id: 'abc123' } }),
    });
    render(<Paint />);
    fireEvent.change(screen.getByLabelText('File name'), {
      target: { value: 'sketch' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save as PNG' }));

    await screen.findByText('Saved "sketch.png" to your files.');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('/api/files');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      name: 'sketch.png',
      content: 'data:image/png;base64,AAAA',
      mimeType: 'image/png',
    });
    expect(screen.getByLabelText('File name')).toHaveValue('sketch.png');

    fireEvent.click(screen.getByRole('button', { name: 'Save as PNG' }));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({
      id: 'abc123',
      content: 'data:image/png;base64,AAAA',
      mimeType: 'image/png',
    });
  });

  it('explains a failed save', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 401 });
    render(<Paint />);

    fireEvent.click(screen.getByRole('button', { name: 'Save as PNG' }));

    expect(
      await screen.findByText('Sign in to save your drawing.'),
    ).toBeInTheDocument();
  });

  it('lists only images from the user files when opening', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        files: [
          { _id: '1', name: 'cat.png', mimeType: 'image/png' },
          { _id: '2', name: 'notes.txt', mimeType: 'text/plain' },
          { _id: '3', name: 'song.mp3', mimeType: 'audio/mpeg' },
        ],
      }),
    });
    render(<Paint />);

    fireEvent.click(screen.getByRole('button', { name: 'Open image' }));

    expect(await screen.findByText('cat.png')).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith('/api/files?meta=1');
    expect(screen.queryByText('notes.txt')).not.toBeInTheDocument();
    expect(screen.queryByText('song.mp3')).not.toBeInTheDocument();
  });

  it('renders localized toolbar controls and status errors in another locale', async () => {
    mockLocale = 'de';
    global.fetch.mockResolvedValue({ ok: false, status: 401 });
    render(<Paint />);

    expect(
      screen.getByRole('toolbar', { name: 'Paint-Werkzeuge' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pinsel' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Als PNG speichern' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Als PNG speichern' }));
    expect(
      await screen.findByText(
        'Melden Sie sich an, um Ihre Zeichnung zu speichern.',
      ),
    ).toBeInTheDocument();
  });
});

describe('createHistory', () => {
  const snap = (n, bytes = 4) => ({ n, data: new Uint8ClampedArray(bytes) });

  it('undoes and redoes between pushed states', () => {
    const history = createHistory();
    history.reset(snap(0));
    history.push(snap(1));
    history.push(snap(2));

    expect(history.undo().n).toBe(1);
    expect(history.undo().n).toBe(0);
    expect(history.undo()).toBeNull();
    expect(history.redo().n).toBe(1);
    expect(history.canRedo()).toBe(true);

    history.push(snap(3));
    expect(history.canRedo()).toBe(false);
    expect(history.undo().n).toBe(1);
  });

  it('caps the number of entries', () => {
    const history = createHistory({ maxEntries: 3 });
    for (let i = 0; i < 10; i += 1) history.push(snap(i));

    expect(history.size).toBe(3);
    expect(history.undo().n).toBe(8);
    expect(history.undo().n).toBe(7);
    expect(history.undo()).toBeNull();
  });

  it('caps the memory used by snapshots', () => {
    const history = createHistory({ maxEntries: 100, maxBytes: 10 });
    for (let i = 0; i < 5; i += 1) history.push(snap(i, 4));

    expect(history.size).toBe(2);
  });
});

describe('floodFill', () => {
  // 3x3 white image with a black vertical wall in the middle column.
  const image = () => {
    const data = new Uint8ClampedArray(3 * 3 * 4).fill(255);
    [1, 4, 7].forEach((p) => data.set([0, 0, 0, 255], p * 4));
    return { width: 3, height: 3, data };
  };
  const pixel = (img, p) => Array.from(img.data.slice(p * 4, p * 4 + 4));

  it('fills the connected area only', () => {
    const img = image();
    expect(floodFill(img, 0, 0, [255, 0, 0, 255])).toBe(true);

    [0, 3, 6].forEach((p) => expect(pixel(img, p)).toEqual([255, 0, 0, 255]));
    [2, 5, 8].forEach((p) =>
      expect(pixel(img, p)).toEqual([255, 255, 255, 255]),
    );
    expect(pixel(img, 4)).toEqual([0, 0, 0, 255]);
  });

  it('does nothing outside the image or when the colour already matches', () => {
    const img = image();
    expect(floodFill(img, 5, 5, [255, 0, 0, 255])).toBe(false);
    expect(floodFill(img, 0, 0, [255, 255, 255, 255])).toBe(false);
  });
});

describe('paint helpers', () => {
  it('converts colours', () => {
    expect(hexToRgba('#ff8000')).toEqual([255, 128, 0, 255]);
    expect(hexToRgba('#fff')).toEqual([255, 255, 255, 255]);
    expect(rgbToHex(255, 128, 0)).toBe('#ff8000');
  });

  it('accepts upper-case hex digits', () => {
    expect(hexToRgba('#FF8000')).toEqual([255, 128, 0, 255]);
  });

  it.each(['ff00zz', '12g456', '00000g', '#12z'])(
    'falls back to black for the partially valid value %s',
    (value) => {
      expect(hexToRgba(value)).toEqual([0, 0, 0, 255]);
    },
  );

  it('names files as PNG and recognises openable images', () => {
    expect(toPngName('drawing')).toBe('drawing.png');
    expect(toPngName('a.PNG')).toBe('a.PNG');
    expect(toPngName('  ')).toBe('Untitled.png');
    expect(isOpenableImage({ name: 'x.jpg', mimeType: 'text/plain' })).toBe(
      true,
    );
    expect(isOpenableImage({ name: 'x.svg', mimeType: 'image/svg+xml' })).toBe(
      false,
    );
  });
});
