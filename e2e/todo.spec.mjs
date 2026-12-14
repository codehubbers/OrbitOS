import { randomBytes } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { testMongoUri } from './database.mjs';

// A signed-in user on the desktop, removed with their tasks afterwards.
const test = base.extend({
  desktop: async ({ page }, runTest) => {
    const username = `e2e-${randomBytes(6).toString('hex')}`;
    const email = `${username}@example.test`;
    const password = randomBytes(16).toString('hex');
    const connection = await mongoose
      .createConnection(testMongoUri, { serverSelectionTimeoutMS: 5_000 })
      .asPromise();
    const users = connection.collection('users');
    let userId;

    try {
      ({ insertedId: userId } = await users.insertOne({
        username,
        email,
        passwordHash: await bcrypt.hash(password, 12),
        isActive: true,
        roles: ['user'],
        createdAt: new Date(),
      }));

      await page.goto('/auth');
      await page.getByRole('button', { name: 'Sign In to OrbitOS' }).click();
      await page.getByLabel('Email Address', { exact: true }).fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Sign In', exact: true }).click();
      await expect(page).toHaveURL('/');
      await runTest(page);
    } finally {
      try {
        if (userId) {
          await connection.collection('tasks').deleteMany({ userId });
          await connection.collection('tasklists').deleteMany({ userId });
        }
        await users.deleteOne({ email });
      } finally {
        await connection.close();
      }
    }
  },
});

const openTodo = async (page) => {
  await page.getByTestId('desktop-icon-todo').dblclick();
  await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();
};

const addTask = async (page, title) => {
  const input = page.getByLabel('Add a task');
  await input.fill(title);
  await input.press('Enter');
  // Saved once its tick box is enabled (it is disabled while pending).
  await expect(
    page.getByRole('checkbox', { name: `Mark “${title}” as done` }),
  ).toBeEnabled();
};

const openTitles = (page) =>
  page
    .getByRole('region', { name: 'Inbox' })
    .getByRole('checkbox', { checked: false })
    .evaluateAll((boxes) =>
      boxes.map((box) =>
        box.getAttribute('aria-label').replace(/^Mark “(.*)” as done$/, '$1'),
      ),
    );

// Reorder animates rows into place; measure them only once they've stopped.
const settledBox = async (locator) => {
  let last = null;
  await expect
    .poll(
      async () => {
        const box = await locator.boundingBox();
        const still = Boolean(
          last && box && box.x === last.x && box.y === last.y,
        );
        last = box;
        return still;
      },
      { intervals: [100] },
    )
    .toBe(true);
  return last;
};

const orderSaved = (page) =>
  page.waitForResponse(
    (res) =>
      res.url().endsWith('/api/tasks/order') &&
      res.request().method() === 'PUT',
  );

test('keeps tasks, their order and done state across a reload', async ({
  desktop: page,
}) => {
  await page.reload();
  await openTodo(page);
  for (const title of ['First', 'Second', 'Third']) {
    await addTask(page, title);
  }
  await expect
    .poll(() => openTitles(page))
    .toEqual(['First', 'Second', 'Third']);

  // Keyboard: move Third to the top.
  const third = page.getByRole('button', { name: /^Third/ });
  let saved = orderSaved(page);
  await third.press('Alt+ArrowUp');
  expect((await saved).ok()).toBe(true);
  saved = orderSaved(page);
  await third.press('Alt+ArrowUp');
  expect((await saved).ok()).toBe(true);
  await expect
    .poll(() => openTitles(page))
    .toEqual(['Third', 'First', 'Second']);

  // Mouse: drag Second by its handle above Third.
  const handle = page.getByRole('button', { name: 'Move “Second”' });
  const target = await settledBox(page.getByRole('button', { name: /^Third/ }));
  const start = await settledBox(handle);
  saved = orderSaved(page);
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, target.y - 10, {
    steps: 12,
  });
  await page.mouse.up();
  expect((await saved).ok()).toBe(true);
  await expect
    .poll(() => openTitles(page))
    .toEqual(['Second', 'Third', 'First']);

  // click, not check(): the ticked task moves into the collapsed Completed
  // section, so its box is hidden by the time check() would verify it.
  const ticked = page.waitForResponse(
    (res) =>
      /\/api\/tasks\/[0-9a-f]{24}$/.test(res.url()) &&
      res.request().method() === 'PUT',
  );
  await page.getByRole('checkbox', { name: 'Mark “First” as done' }).click();
  expect((await ticked).ok()).toBe(true);
  await expect(page.getByText('Completed (1)')).toBeVisible();
  await expect.poll(() => openTitles(page)).toEqual(['Second', 'Third']);

  await page.reload();
  await openTodo(page);
  await expect.poll(() => openTitles(page)).toEqual(['Second', 'Third']);
  await expect(page.getByText('Completed (1)')).toBeVisible();
});
