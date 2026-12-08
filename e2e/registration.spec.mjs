import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import mongoose from 'mongoose';
import { testMongoUri } from './database.mjs';

test('registers, signs out and signs back in to the desktop', async ({
  page,
}) => {
  const username = `e2e-${randomBytes(6).toString('hex')}`;
  const email = `${username}@example.test`;
  const password = randomBytes(16).toString('hex');
  const connection = await mongoose
    .createConnection(testMongoUri, { serverSelectionTimeoutMS: 5_000 })
    .asPromise();

  try {
    await page.goto('/auth');
    await page.getByRole('button', { name: 'Create New Account' }).click();
    await page.getByLabel('Username', { exact: true }).fill(username);
    await page.getByLabel('Email Address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    // #240: the eye control used to be a <span onClick>, so no keyboard user
    // could reach it. Tab lands on it, and Enter drives it.
    await page.getByLabel('Password', { exact: true }).press('Tab');
    await expect(
      page.getByRole('button', { name: 'Show password' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
      'type',
      'text',
    );
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
      'type',
      'password',
    );
    await page.getByLabel('Confirm Password', { exact: true }).fill(password);
    await page.getByRole('checkbox', { name: /I agree to the/ }).check();
    await page
      .getByRole('button', { name: 'Create Account', exact: true })
      .click();

    const taskbar = page.getByRole('region', { name: 'Taskbar' });
    await expect(page).toHaveURL('/');
    await expect(taskbar).toBeVisible();

    await page.keyboard.press('Control+Space');
    await page.getByRole('combobox').fill('Log out');
    await page.getByRole('option', { name: /Log out/ }).click();
    await expect(page).toHaveURL('/auth');

    await page.getByRole('button', { name: 'Sign In to OrbitOS' }).click();
    await page.getByLabel('Email Address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page).toHaveURL('/');
    await expect(taskbar).toBeVisible();
  } finally {
    try {
      await connection.collection('users').deleteOne({ email });
    } finally {
      await connection.close();
    }
  }
});
