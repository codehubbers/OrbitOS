import { fireEvent, render, screen } from '@testing-library/react';
import getSnapLayoutPicker from '@/lib/snapLayoutPicker';
import SnapLayoutPicker from '@/system/components/SnapLayoutPicker';

jest.mock('@/context/I18nContext', () => ({
  useI18n: () => ({ t: (key) => key }),
}));

const app = { id: 'notes', name: 'Notes' };
const other = { id: 'calculator', name: 'Calculator', isMinimized: true };
const grouped = { id: 'grouped', groupId: 'group' };

test('places the selected windows in opposite halves', () => {
  const dispatch = jest.fn();
  const picker = getSnapLayoutPicker(
    app,
    { openApps: [app, other, grouped] },
    dispatch,
  );
  expect(picker.candidates).toEqual([other]);
  picker.onSnap('right', other.id);
  const [first, second] = dispatch.mock.calls[0][0].payload;
  expect(first.id).toBe(app.id);
  expect(second.id).toBe(other.id);
  expect(first.bounds.position.x).toBe(second.bounds.size.width);
  expect(second.bounds.position.x).toBe(0);
  expect(first.bounds.size.width + second.bounds.size.width).toBe(
    window.innerWidth,
  );
});

test('ignores invalid sides and ineligible companion windows', () => {
  const dispatch = jest.fn();
  const state = { openApps: [app, other, grouped] };
  expect(getSnapLayoutPicker(grouped, state, dispatch)).toBeNull();
  const picker = getSnapLayoutPicker(app, state, dispatch);
  picker.onSnap('top', other.id);
  expect(dispatch).not.toHaveBeenCalled();
  picker.onSnap('left', grouped.id);
  expect(dispatch.mock.calls[0][0].payload).toHaveLength(1);
});

test('opens, applies and dismisses the accessible picker', () => {
  const onSnap = jest.fn();
  render(
    <SnapLayoutPicker
      theme={{ app: { dropdown_bg: '', text: '', border: '' } }}
      candidates={[other]}
      onSnap={onSnap}
    />,
  );
  const trigger = screen.getByRole('button', {
    name: 'windowLayouts.snap',
  });
  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  fireEvent.change(screen.getByLabelText('windowLayouts.side'), {
    target: { value: 'right' },
  });
  fireEvent.change(screen.getByLabelText('windowLayouts.other'), {
    target: { value: other.id },
  });
  fireEvent.click(screen.getByRole('button', { name: 'windowLayouts.apply' }));
  expect(onSnap).toHaveBeenCalledWith('right', other.id);
  expect(trigger).toHaveFocus();
  fireEvent.click(trigger);
  fireEvent.keyDown(trigger, { key: 'Escape' });
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(trigger).toHaveFocus();
});
