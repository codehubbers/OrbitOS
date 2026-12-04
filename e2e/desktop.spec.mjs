import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { testMongoUri } from './database.mjs';

test('signs in, opens Calculator, and restores it from the taskbar', async ({
  page,
}) => {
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
    await page.getByPlaceholder('Enter your email').fill(email);
    await page.getByPlaceholder('Enter your password').fill(password);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page).toHaveURL('/');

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
  } finally {
    try {
      await users.deleteOne({ email });
    } finally {
      await connection.close();
    }
  }
});
