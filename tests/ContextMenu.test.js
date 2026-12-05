import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { placeMenu } from '@/components/ContextMenu';
import {
  ContextMenuProvider,
  useContextMenu,
} from '@/context/ContextMenuContext';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: {
        dropdown_bg: 'menu-bg',
        dropdown_item_hover: 'hover:item',
        dropdown_item_focus: 'focus:item',
        text: '',
        text_subtle: '',
      },
      window: { border: '' },
    },
  }),
}));

function Target({ items, label = 'Test menu', children }) {
  const { openMenu } = useContextMenu();
  return (
    <div
      data-testid="target"
      onContextMenu={(e) => openMenu(e, items, { label })}
    >
      {children}
    </div>
  );
}

const setup = (items) => {
  render(
    <ContextMenuProvider>
      <button type="button">outside</button>
      <Target items={items} />
    </ContextMenuProvider>,
  );
  const opened = fireEvent.contextMenu(screen.getByTestId('target'), {
    clientX: 40,
    clientY: 50,
  });
  return { opened };
};

describe('placeMenu', () => {
  const viewport = { width: 1000, height: 800 };

  it('opens at the cursor when the menu fits', () => {
    expect(placeMenu(100, 100, 200, 150, viewport)).toEqual({
      left: 100,
      top: 100,
    });
  });

  it('flips to the other side of the cursor near the right and bottom edges', () => {
    expect(placeMenu(950, 750, 200, 150, viewport)).toEqual({
      left: 750,
      top: 600,
    });
  });

  it('never leaves the screen', () => {
    expect(placeMenu(10, 10, 200, 900, viewport)).toEqual({
      left: 10,
      top: 8,
    });
    expect(placeMenu(150, 5, 200, 150, viewport).left).toBeGreaterThanOrEqual(
      8,
    );
  });
});

describe('ContextMenuProvider', () => {
  it('replaces the browser menu with a labelled, themed menu', () => {
    const { opened } = setup([{ label: 'Open', onClick: jest.fn() }]);

    // fireEvent returns false when the default (browser menu) was prevented.
    expect(opened).toBe(false);
    const menu = screen.getByRole('menu', { name: 'Test menu' });
    expect(menu).toHaveClass('menu-bg');
    // Windows stack from z-index 1000 (10000+ when always on top).
    expect(Number(menu.style.zIndex)).toBeGreaterThan(100000);
    expect(screen.getByRole('menuitem', { name: 'Open' })).toHaveClass(
      'hover:item',
      'focus:item',
    );
  });

  it('focuses the first item and moves with the arrow keys, skipping disabled items and separators', () => {
    setup([
      { label: 'First', onClick: jest.fn() },
      { label: 'Disabled', onClick: jest.fn(), disabled: true },
      { separator: true },
      { label: 'Last', onClick: jest.fn() },
    ]);
    const menu = screen.getByRole('menu');
    const first = screen.getByRole('menuitem', { name: 'First' });
    const last = screen.getByRole('menuitem', { name: 'Last' });

    expect(first).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(last).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(last).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'End' });
    expect(last).toHaveFocus();
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });

  it('runs the action and closes when an item is chosen', () => {
    const onClick = jest.fn();
    setup([{ label: 'Open', onClick }]);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Open' }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('keeps items with the same label apart', () => {
    const first = jest.fn();
    const second = jest.fn();
    setup([
      { label: 'Open', onClick: first },
      { label: 'Open', onClick: second },
    ]);

    const [, secondItem] = screen.getAllByRole('menuitem', { name: 'Open' });
    fireEvent.click(secondItem);

    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it('does not run disabled items', () => {
    const onClick = jest.fn();
    setup([{ label: 'Nope', onClick, disabled: true }]);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Nope' }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('closes on Escape and gives focus back', () => {
    render(
      <ContextMenuProvider>
        <Target items={[{ label: 'Open', onClick: jest.fn() }]}>
          <button type="button">trigger</button>
        </Target>
      </ContextMenuProvider>,
    );
    const trigger = screen.getByRole('button', { name: 'trigger' });
    trigger.focus();
    fireEvent.contextMenu(trigger, { clientX: 10, clientY: 10 });
    expect(screen.getByRole('menuitem', { name: 'Open' })).toHaveFocus();

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes on a click outside, a scroll and a resize', () => {
    const items = [{ label: 'Open', onClick: jest.fn() }];

    setup(items);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'outside' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.contextMenu(screen.getByTestId('target'));
    fireEvent.scroll(document);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.contextMenu(screen.getByTestId('target'));
    fireEvent(window, new Event('resize'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('stays open when clicking inside the menu', () => {
    setup([{ label: 'Open', onClick: jest.fn() }]);

    fireEvent.pointerDown(screen.getByRole('menu'));

    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('lets the innermost element win over its parent', () => {
    function Nested() {
      const { openMenu } = useContextMenu();
      return (
        <div
          onContextMenu={(e) =>
            openMenu(e, [{ label: 'Outer', onClick: jest.fn() }])
          }
        >
          <span
            data-testid="inner"
            onContextMenu={(e) =>
              openMenu(e, [{ label: 'Inner', onClick: jest.fn() }])
            }
          />
        </div>
      );
    }
    render(
      <ContextMenuProvider>
        <Nested />
      </ContextMenuProvider>,
    );

    fireEvent.contextMenu(screen.getByTestId('inner'));

    expect(screen.getByRole('menuitem', { name: 'Inner' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Outer' })).toBeNull();
  });

  it('throws a clear error outside the provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const Lonely = () => {
      useContextMenu();
      return null;
    };

    expect(() => render(<Lonely />)).toThrow(
      'useContextMenu must be used inside ContextMenuProvider',
    );
    console.error.mockRestore();
  });
});
