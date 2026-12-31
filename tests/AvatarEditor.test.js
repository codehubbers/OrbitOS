import { act, fireEvent, render, screen } from '@testing-library/react';
import AvatarEditor from '@/components/AvatarEditor';

const mockShowNotification = jest.fn();
jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: mockShowNotification }),
}));

const input = (container) => container.querySelector('input[type="file"]');

async function pick(container, name = 'me.png') {
  fireEvent.change(input(container), {
    target: { files: [new File(['x'], name, { type: 'image/png' })] },
  });
  await screen.findByAltText('Preview');
}

it('can pick another image after the first one', async () => {
  const { container } = render(
    <AvatarEditor onSave={jest.fn()} onClose={jest.fn()} />,
  );
  await pick(container);
  const click = jest.spyOn(input(container), 'click');
  fireEvent.click(screen.getByText('Change Image'));
  expect(click).toHaveBeenCalled();
});

describe('Save', () => {
  const RealImage = global.Image;
  const context = {
    save: jest.fn(),
    translate: jest.fn(),
    rotate: jest.fn(),
    scale: jest.fn(),
    drawImage: jest.fn(),
    restore: jest.fn(),
  };
  let image;

  beforeEach(() => {
    global.Image = function FakeImage() {
      image = {
        width: 400,
        height: 200,
        naturalWidth: 400,
        naturalHeight: 200,
      };
      return image;
    };
    jest
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(context);
    jest
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/jpeg;base64,AA==');
  });
  afterEach(() => {
    global.Image = RealImage;
    jest.restoreAllMocks();
  });

  it('crops a wide photo instead of squashing it', async () => {
    const onSave = jest.fn().mockResolvedValue();
    const { container } = render(
      <AvatarEditor onSave={onSave} onClose={jest.fn()} />,
    );
    await pick(container);
    fireEvent.click(screen.getByText('Save'));
    await act(async () => image.onload());
    expect(context.drawImage).toHaveBeenCalledWith(image, -200, -100, 400, 200);
    expect(onSave).toHaveBeenCalledWith('data:image/jpeg;base64,AA==');
  });

  it('says so when the image loads with no size', async () => {
    const onSave = jest.fn().mockResolvedValue();
    const { container } = render(
      <AvatarEditor onSave={onSave} onClose={jest.fn()} />,
    );
    await pick(container);
    fireEvent.click(screen.getByText('Save'));
    // onload fires, but the file decoded to nothing: dividing by a 0
    // dimension would make the cover scale Infinity and drawImage throw.
    image.width = 0;
    image.height = 0;
    image.naturalWidth = 0;
    image.naturalHeight = 0;
    context.drawImage.mockClear();
    await act(async () => image.onload());
    expect(mockShowNotification).toHaveBeenCalledWith(
      'That file is not an image OrbitOS can read.',
      'error',
    );
    expect(context.drawImage).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('Choose Image')).toBeInTheDocument();
  });

  it('says so when the file cannot be read', async () => {
    const { container } = render(
      <AvatarEditor onSave={jest.fn()} onClose={jest.fn()} />,
    );
    await pick(container);
    fireEvent.click(screen.getByText('Save'));
    act(() => image.onerror());
    expect(mockShowNotification).toHaveBeenCalledWith(
      expect.any(String),
      'error',
    );
    expect(screen.getByText('Choose Image')).toBeInTheDocument();
  });
});
