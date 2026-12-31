import { randomBytes } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { TASKBAR_HEIGHT } from '../src/system/config/window.js';
import { testMongoUri } from './database.mjs';

const test = base.extend({
  desktop: async ({ page }, runTest) => {
    const username = `e2e-${randomBytes(6).toString('hex')}`;
    const email = `${username}@example.test`;
    const password = randomBytes(16).toString('hex');
    const connection = await mongoose
      .createConnection(testMongoUri, { serverSelectionTimeoutMS: 5_000 })
      .asPromise();
    const users = connection.collection('users');

    try {
      await users.insertOne({
        username,
        email,
        passwordHash: await bcrypt.hash(password, 12),
        isActive: true,
        roles: ['user'],
        createdAt: new Date(),
      });

      await page.goto('/auth');
      await page.getByRole('button', { name: 'Sign In to OrbitOS' }).click();
      await page.getByLabel('Email Address', { exact: true }).fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Sign In', exact: true }).click();
      await expect(page).toHaveURL('/');
      await runTest(page);
    } finally {
      try {
        await users.deleteOne({ email });
      } finally {
        await connection.close();
      }
    }
  },
});

// Counts React commits through the DevTools hook, which React calls in
// production builds too (where the "Maximum update depth" warning for an
// effect loop is not logged). A render loop shows up as a count that keeps
// climbing while nothing happens on the page.
function countReactCommits() {
  window.__orbitCommits = 0;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    isDisabled: false,
    supportsFiber: true,
    renderers: new Map(),
    inject: () => 1,
    checkDCE: () => {},
    onScheduleFiberRoot: () => {},
    onCommitFiberRoot: () => {
      window.__orbitCommits += 1;
    },
    onCommitFiberUnmount: () => {},
    onPostCommitFiberRoot: () => {},
  };
}

test('opens Notes without a render loop (#203)', async ({ desktop: page }) => {
  const loopErrors = [];
  const isLoopError = (text) =>
    /Maximum update depth|Minified React error #185/.test(text);
  page.on('console', (message) => {
    if (isLoopError(message.text())) loopErrors.push(message.text());
  });
  page.on('pageerror', (error) => {
    if (isLoopError(error.message)) loopErrors.push(error.message);
  });
  await page.addInitScript(countReactCommits);
  await page.reload();

  await page.getByTestId('desktop-icon-notes').dblclick();
  await expect(page.getByTitle('Bold')).toBeVisible();

  // Let opening settle; after that an idle Notes window should not keep
  // re-rendering. The taskbar clock alone commits about once a second; the
  // loop in #203 committed thousands of times a second.
  await page.waitForTimeout(1_000);
  const settled = await page.evaluate(() => window.__orbitCommits);
  await page.waitForTimeout(2_000);
  const later = await page.evaluate(() => window.__orbitCommits);

  expect(settled).toBeGreaterThan(0); // the hook is really counting
  expect(later - settled).toBeLessThan(30);
  expect(loopErrors).toEqual([]);
});

test('signs in, opens Calculator, and restores it from the taskbar', async ({
  desktop: page,
}) => {
  await page.reload();
  const calculatorIcon = page.getByTestId('desktop-icon-calculator');
  await expect(calculatorIcon).toBeVisible();
  await calculatorIcon.dblclick();

  const minimize = page.getByRole('button', { name: 'Minimize window' });
  await expect(minimize).toBeVisible();
  await minimize.click();
  await expect(minimize).toBeHidden();

  // Scoped to the taskbar: the desktop icon is a button named "Calculator" too.
  await page
    .getByRole('region', { name: 'Taskbar' })
    .getByRole('button', { name: 'Calculator', exact: true })
    .click();
  await expect(minimize).toBeVisible();
});

test('updates the taskbar Start button when the theme changes in Settings', async ({
  desktop: page,
}) => {
  await page.getByTestId('desktop-icon-settings').dblclick();
  await page
    .getByRole('navigation', { name: 'Settings categories' })
    .getByRole('button', { name: 'Personalization' })
    .click();

  const themes = page.getByRole('radiogroup', { name: 'Theme', exact: true });
  const light = themes.getByRole('radio', { name: 'Light Mode' });
  const highContrast = themes.getByRole('radio', {
    name: 'High Contrast Theme',
  });
  const start = page
    .getByRole('region', { name: 'Taskbar' })
    .getByRole('button', { name: 'Start menu' });

  await expect(light).toBeChecked();
  await expect(start).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.1)');

  await highContrast.click();
  await expect(highContrast).toBeChecked();
  await expect(start).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.5)');

  await light.click();
  await expect(light).toBeChecked();
  await expect(start).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.1)');
});

test('opens Notes from the desktop, edits text, and closes the window', async ({
  desktop: page,
}) => {
  await page.getByTestId('desktop-icon-notes').dblclick();

  const editor = page.getByRole('textbox');
  const note = 'OrbitOS browser smoke test';
  await expect(editor).toBeVisible();
  await editor.fill(note);
  await expect(editor).toHaveValue(note);

  await page.getByRole('button', { name: 'Close window' }).click();
  await expect(editor).toBeHidden();
  await expect(
    page
      .getByRole('region', { name: 'Taskbar' })
      .getByRole('button', { name: 'Notes', exact: true }),
  ).toHaveCount(0);
});

test('snaps Calculator to the left half when dragged to the edge', async ({
  desktop: page,
}) => {
  await page.getByTestId('desktop-icon-calculator').dblclick();

  const calculator = page.getByTestId('app-window-calculator');
  const title = calculator
    .getByTestId('window-title-bar')
    .getByText('Calculator');
  // Hover waits for the opening animation to settle before measuring.
  await title.hover();
  const { x, y, width, height } = await title.boundingBox();
  const { width: viewportWidth, height: viewportHeight } = page.viewportSize();
  const halfWidth = Math.floor(viewportWidth / 2);
  const preview = page.getByTestId('snap-preview-overlay');
  await expect(calculator).not.toHaveCSS('width', `${halfWidth}px`);

  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(0, y + height / 2, { steps: 12 });
  await expect(preview).toBeVisible();
  await page.mouse.up();

  await expect(preview).toBeHidden();
  await expect(calculator).toHaveCSS('left', '0px');
  await expect(calculator).toHaveCSS('top', '0px');
  await expect(calculator).toHaveCSS('width', `${halfWidth}px`);
  await expect(calculator).toHaveCSS(
    'height',
    `${viewportHeight - TASKBAR_HEIGHT}px`,
  );
});

test('snaps two existing windows using the keyboard-accessible picker', async ({
  desktop: page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByTestId('desktop-icon-calculator').dblclick();
  await page.getByTestId('desktop-icon-notes').dblclick();
  const notes = page.getByTestId('app-window-notes');
  const calculator = page.getByTestId('app-window-calculator');
  const picker = notes.getByRole('button', { name: 'Snap layout' });
  await picker.focus();
  await picker.press('Enter');
  await notes.getByLabel('Other window').selectOption('calculator');
  await notes.getByRole('button', { name: 'Apply layout' }).press('Enter');

  await expect(notes).toHaveCSS('left', '0px');
  await expect(notes).toHaveCSS('width', '640px');
  await expect(calculator).toHaveCSS('left', '640px');
  await expect(calculator).toHaveCSS('width', '640px');
  await expect(picker).toBeFocused();
  await picker.press('Enter');
  await picker.press('Escape');
  await expect(picker).toHaveAttribute('aria-expanded', 'false');
});

test('finds and restores an existing minimized window from the launcher', async ({
  desktop: page,
}) => {
  await page.getByTestId('desktop-icon-calculator').dblclick();
  const calculator = page.getByTestId('app-window-calculator');
  await expect(calculator).toBeVisible();

  await page.keyboard.press('Control+Space');
  const search = page.getByRole('combobox');
  await expect(search).toBeFocused();
  await search.fill('Calculator');
  await expect(
    page.getByRole('option', { name: 'Calculator Open window' }),
  ).toBeVisible();
  await search.press('Escape');

  await calculator.getByRole('button', { name: 'Minimize window' }).click();
  await expect(calculator).toBeHidden();

  await page.keyboard.press('Control+Space');
  await search.fill('Calculator');
  const minimized = page.getByRole('option', {
    name: 'Calculator Minimized window',
  });
  await expect(minimized).toBeVisible();
  await minimized.click();
  await expect(calculator).toBeVisible();
  await expect(calculator).toHaveCount(1);

  await calculator.getByRole('button', { name: 'Close window' }).click();
  await expect(calculator).toBeHidden();
  await page.keyboard.press('Control+Space');
  await search.fill('Calculator');
  await expect(
    page.getByRole('option', { name: 'Calculator App' }),
  ).toBeVisible();
  await expect(
    page.getByRole('option', { name: 'Calculator Open window' }),
  ).toHaveCount(0);
  await expect(minimized).toHaveCount(0);
});

test('restores a minimized window using launcher keyboard navigation', async ({
  desktop: page,
}) => {
  await page.getByTestId('desktop-icon-calculator').dblclick();
  const calculator = page.getByTestId('app-window-calculator');
  await expect(calculator).toBeVisible();
  await calculator.getByRole('button', { name: 'Minimize window' }).click();
  await expect(calculator).toBeHidden();

  await page.keyboard.press('Control+Space');
  const search = page.getByRole('combobox');
  await expect(search).toBeFocused();
  await search.fill('Calculator');
  const windowOption = page.getByRole('option', {
    name: 'Calculator Minimized window',
  });
  const appOption = page.getByRole('option', { name: 'Calculator App' });
  await expect(windowOption).toHaveAttribute('aria-selected', 'true');
  await expect(appOption).toBeVisible();

  await search.press('ArrowDown');
  await expect(appOption).toHaveAttribute('aria-selected', 'true');
  await search.press('ArrowUp');
  await expect(windowOption).toHaveAttribute('aria-selected', 'true');
  await expect(search).toHaveAttribute(
    'aria-activedescendant',
    'launcher-windows:calculator',
  );

  await search.press('Enter');
  await expect(search).toBeHidden();
  await expect(calculator).toBeVisible();
  await expect(calculator).toHaveCount(1);
});

test('activates an existing open window from the launcher', async ({
  desktop: page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByTestId('desktop-icon-calculator').dblclick();
  await page.getByTestId('desktop-icon-notes').dblclick();

  const calculator = page.getByTestId('app-window-calculator');
  const notes = page.getByTestId('app-window-notes');
  await expect(calculator).toBeVisible();
  await expect(notes).toBeVisible();

  const zIndex = (window) =>
    window.evaluate((element) => Number(getComputedStyle(element).zIndex));

  await expect
    .poll(async () => (await zIndex(notes)) > (await zIndex(calculator)))
    .toBe(true);

  // Leave the Notes editor if it owns keyboard focus.
  await notes.getByTestId('window-title-bar').click();
  await page.keyboard.press('Control+Space');
  const search = page.getByRole('combobox');
  await expect(search).toBeFocused();
  await search.fill('Calculator');
  await expect(
    page.getByRole('option', { name: 'Calculator Open window' }),
  ).toHaveAttribute('aria-selected', 'true');

  await search.press('Enter');
  await expect(search).toBeHidden();
  await expect(calculator).toBeVisible();
  await expect(notes).toBeVisible();
  await expect(calculator).toHaveCount(1);
  await expect(notes).toHaveCount(1);

  await expect
    .poll(async () => (await zIndex(calculator)) > (await zIndex(notes)))
    .toBe(true);
});

test('saves and restores a named window arrangement per signed-in user', async ({
  desktop: page,
}) => {
  await page.getByTestId('desktop-icon-calculator').dblclick();
  const calculator = page.getByTestId('app-window-calculator');
  await expect(calculator).toBeVisible();

  await page.getByRole('button', { name: 'Saved window arrangements' }).click();
  // Open windows are dialogs too (#81), so pick this one by its name.
  const dialog = page.getByRole('dialog', {
    name: 'Saved window arrangements',
  });
  await dialog.getByLabel('Arrangement name').fill('Work setup');
  await dialog.getByRole('button', { name: 'Save current windows' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Arrangement saved.');
  await expect(
    dialog.getByRole('button', { name: 'Restore Work setup' }),
  ).toBeVisible();

  await dialog.getByRole('button', { name: 'Close' }).click();
  await calculator.getByRole('button', { name: 'Minimize window' }).click();
  await expect(calculator).toBeHidden();

  await page.getByRole('button', { name: 'Saved window arrangements' }).click();
  await dialog.getByRole('button', { name: 'Restore Work setup' }).click();
  await expect(calculator).toBeVisible();
  await expect(calculator).toHaveCount(1);

  await calculator.getByRole('button', { name: 'Close window' }).click();
  await expect(calculator).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('desktop-icon-calculator')).toBeVisible();
  await expect(calculator).toHaveCount(0);

  await page.getByRole('button', { name: 'Saved window arrangements' }).click();
  await dialog.getByRole('button', { name: 'Restore Work setup' }).click();
  await expect(calculator).toBeVisible();
  await expect(calculator).toHaveCount(1);

  await page.getByRole('button', { name: 'Saved window arrangements' }).click();
  await dialog.getByRole('button', { name: 'Delete Work setup' }).click();
  await expect(dialog.getByText('No saved arrangements yet.')).toBeVisible();
});
