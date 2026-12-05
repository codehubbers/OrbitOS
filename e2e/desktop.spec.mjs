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

  await page.getByRole('button', { name: 'Calculator', exact: true }).click();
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
    .getByRole('toolbar', { name: 'Taskbar' })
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
    page.getByRole('button', { name: 'Notes', exact: true }),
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
