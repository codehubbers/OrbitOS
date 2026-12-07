import { expect, test } from '@playwright/test';

// Service worker updates across tabs (#112, review of #213): accepting an
// update in one tab must move every open tab to the new version, each with a
// single reload, while the very first install reloads nothing.

const NEXT_VERSION = 'e2e-next';

// Counts page loads per tab: sessionStorage survives a reload of the same tab.
function countLoads() {
  const loads = Number(sessionStorage.getItem('e2e-loads') || 0) + 1;
  sessionStorage.setItem('e2e-loads', String(loads));
}

// Both helpers may run while a tab is reloading; report "not yet" instead of
// failing on the destroyed execution context.
const loadsOf = (page) =>
  page
    .evaluate(() => Number(sessionStorage.getItem('e2e-loads')))
    .catch(() => -1);
const controllerOf = (page) =>
  page
    .evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? '')
    .catch(() => '');

async function openControlledTab(context) {
  const page = await context.newPage();
  await page.goto('/auth');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  return page;
}

test('an update accepted in one tab reloads every open tab once', async ({
  context,
}) => {
  await context.addInitScript(countLoads);

  // First install: the worker claims the tab without reloading it.
  const first = await openControlledTab(context);
  const second = await openControlledTab(context);
  await first.waitForTimeout(500);
  expect(await loadsOf(first)).toBe(1);
  expect(await loadsOf(second)).toBe(1);
  const oldScript = await controllerOf(first);
  expect(await controllerOf(second)).toBe(oldScript);

  // A new deploy changes the script URL (/sw.js?v=<build id>); registering
  // that URL installs the next worker, which waits for the user.
  await first.evaluate(
    (version) =>
      navigator.serviceWorker.register(`/sw.js?v=${version}`, { scope: '/' }),
    NEXT_VERSION,
  );
  const prompt = 'A new version of OrbitOS is available.';
  await expect(first.getByText(prompt)).toBeVisible();
  await expect(second.getByText(prompt)).toBeVisible();

  // Accept in the first tab only.
  await first.getByRole('button', { name: 'Reload', exact: true }).click();

  for (const page of [first, second]) {
    await expect.poll(() => controllerOf(page)).toContain(`v=${NEXT_VERSION}`);
    await expect.poll(() => loadsOf(page)).toBe(2);
  }

  // No second reload once the new worker is in charge.
  await first.waitForTimeout(1_000);
  expect(await loadsOf(first)).toBe(2);
  expect(await loadsOf(second)).toBe(2);
});
