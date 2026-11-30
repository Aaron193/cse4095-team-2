// The first end-to-end test (task P2-D1): a new player registers and lands on the Today screen,
// logged in, in each of the three browsers.
import { expect, test } from '@playwright/test';

/** A username no other test or browser uses: 3 to 20 of a-z, 0-9, _. */
function freshUsername(browserName: string): string {
  const stamp = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  return `e2e_${browserName.slice(0, 2)}_${stamp}`.slice(0, 20);
}

test('register and land on the Today screen', async ({ page, browserName }) => {
  const username = freshUsername(browserName);

  await page.goto('/register');
  await expect(page.getByRole('heading', { name: 'Register' })).toBeVisible();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Display name').fill('End To End');
  await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: "Today's Dungeon" })).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('End To End');
  await expect(page.getByRole('button', { name: 'Official run' })).toBeVisible();
});
