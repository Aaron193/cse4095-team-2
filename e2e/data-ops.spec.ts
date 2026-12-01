// End-to-end data operations (task P3-D6), in one test: edit the display name and see it on
// the leaderboard, delete a practice run, then delete the account and fail to log in.
import { expect, test } from '@playwright/test';
import { freshUsername, PASSWORD, registerUser, submitBotRun } from './helpers.ts';

test('rename, delete a practice run, delete the account', async ({ page, browserName }) => {
  test.setTimeout(90_000);
  const username = freshUsername('ops', browserName);
  const oldName = `Before ${username.slice(-6)}`;
  await registerUser(page, username, oldName);
  await submitBotRun(page, 'official', 'greedy', `ops-${username}`);
  await submitBotRun(page, 'practice', 'random', `ops-practice-${username}`);

  // Update: a new display name, shown on the leaderboard.
  await page.goto('/profile');
  const newName = `After ${username.slice(-6)}`;
  const nameField = page.getByRole('textbox', { name: 'Display name' });
  await nameField.fill(newName);
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Display name saved.')).toBeVisible();
  await page.getByRole('banner').getByRole('link', { name: 'Leaderboard' }).click();
  await expect(
    page.getByRole('table', { name: 'Leaderboard' }).getByRole('row', {
      name: new RegExp(`${newName} \\(you\\)`),
    }),
  ).toBeVisible();
  await expect(page.getByRole('table', { name: 'Leaderboard' })).not.toContainText(oldName);

  // Delete: the practice run leaves the history; the verified official run cannot be deleted.
  await page.goto('/profile');
  const history = page.getByRole('table', { name: 'Run history' });
  await expect(history.locator('tbody tr')).toHaveCount(2);
  await expect(history.getByRole('button', { name: /^Delete official run/ })).toHaveCount(0);
  await history.getByRole('button', { name: /^Delete practice run/ }).click();
  await history.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(history.locator('tbody tr')).toHaveCount(1);
  await expect(history.locator('tbody tr')).toContainText('Official');
  await expect(page.getByRole('heading', { name: 'Run history (1)' })).toBeVisible();

  // Delete the account, then fail to log in with it.
  await page.getByRole('button', { name: 'Delete account…' }).click();
  const form = page.getByRole('form', { name: 'Delete your account' });
  await form.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await form.getByLabel(/Type your username/).fill(username);
  await form.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page).toHaveURL(/\/register$/);

  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toContainText('Wrong username or password.');
  await expect(page).toHaveURL(/\/login/);
});
