// The end-to-end submit (task P2-D6): get today's seed from the API, play a whole run in Node
// with the bot (`playRun(seed, 'greedy')`, task P2-B6), write it to the browser's save
// (`dd.run.v1`, task P2-C7), open /play, and let the summary screen submit it (task P2-C9).
// The real server replays it and the page must say Verified, in every browser.
import { ENGINE_VERSION } from '@daily-delve/shared';
import type { TodayResponse } from '@daily-delve/shared';
import { expect, test } from '@playwright/test';
import { playRun } from '../packages/shared/scripts/bot.ts';

/** A username no other test or browser uses: 3 to 20 of a-z, 0-9, _. */
function freshUsername(browserName: string): string {
  const stamp = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  return `sub_${browserName.slice(0, 2)}_${stamp}`.slice(0, 20);
}

test('a bot run written to the save is submitted from the summary and verified', async ({
  page,
  browserName,
}) => {
  // Log in through the app, so the browser holds the session cookie.
  const username = freshUsername(browserName);
  await page.goto('/register');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: "Today's Dungeon" })).toBeVisible();

  // Today's seed from the API, then the whole run played in Node.
  const response = await page.request.get('/api/dungeons/today');
  expect(response.ok()).toBe(true);
  const today = (await response.json()) as TodayResponse;
  expect(today.engineVersion).toBe(ENGINE_VERSION);
  const run = playRun(today.seed, 'greedy', 'bot', { modifiers: today.modifiers });
  expect(run.final.phase).toBe('ended');

  // The save the run would have left behind, in this browser's storage for the app's origin.
  const save = {
    date: today.date,
    mode: 'official',
    engineVersion: ENGINE_VERSION,
    seed: today.seed,
    modifiers: today.modifiers,
    actions: run.actions,
  };
  await page.evaluate((value) => localStorage.setItem('dd.run.v1', JSON.stringify(value)), save);

  // /play resumes the save; the run has ended, so it opens on the summary, which submits it.
  await page.goto('/play');
  await expect(
    page.getByRole('heading', {
      name: run.result.outcome === 'won' ? 'Dungeon cleared!' : 'You fell',
    }),
  ).toBeVisible();
  await expect(page.getByText('Verified.')).toBeVisible({ timeout: 15_000 });
  // Its rank: the three browsers share one server and play the same seed, so 1 to 3.
  await expect(page.getByRole('status')).toContainText(/Rank \d+ today\./);

  // The page shows the server's numbers, which match the bot's.
  const value = (label: string) => page.locator('dt', { hasText: label }).locator('+ dd');
  await expect(value('Score')).toHaveText(String(run.result.score));
  await expect(value('Turns')).toHaveText(String(run.result.turns));

  // A verified run clears the save.
  expect(await page.evaluate(() => localStorage.getItem('dd.run.v1'))).toBeNull();

  await page.getByRole('main').getByRole('link', { name: 'Leaderboard' }).click();
  const player = page.getByRole('table', { name: 'Leaderboard' }).getByRole('row', {
    name: new RegExp(`${username} \\(you\\)`),
  });
  await expect(player).toBeVisible();
  await expect(player.getByRole('cell').nth(3)).toHaveText(String(run.result.score));
  await expect(player.getByRole('cell').nth(4)).toHaveText(String(run.result.turns));
});

// Task O1-D1: the same, for a bot run that goes to a merchant first. Every map has one that
// can be reached without a gate, so the run always passes through the shop.
test('a bot run that visits a merchant is submitted and verified', async ({
  page,
  browserName,
}) => {
  await page.goto('/register');
  await page.getByLabel('Username').fill(freshUsername(`m${browserName}`));
  await page.getByLabel('Password', { exact: true }).fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: "Today's Dungeon" })).toBeVisible();

  const response = await page.request.get('/api/dungeons/today');
  const today = (await response.json()) as TodayResponse;
  const run = playRun(today.seed, 'greedy', 'bot', {
    visitFirst: 'merchant',
    modifiers: today.modifiers,
  });
  expect(run.actions).toContainEqual({ type: 'leaveShop' });

  const save = {
    date: today.date,
    mode: 'practice',
    engineVersion: ENGINE_VERSION,
    seed: today.seed,
    modifiers: today.modifiers,
    actions: run.actions,
  };
  await page.evaluate((value) => localStorage.setItem('dd.run.v1', JSON.stringify(value)), save);
  await page.goto('/play');
  await expect(page.getByText('Verified.')).toBeVisible({ timeout: 15_000 });
  const value = (label: string) => page.locator('dt', { hasText: label }).locator('+ dd');
  await expect(value('Score')).toHaveText(String(run.result.score));
});
