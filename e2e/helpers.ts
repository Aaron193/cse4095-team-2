// Shared steps for the end-to-end tests (tasks P3-D5 and P3-D6).
import { ENGINE_VERSION } from '@daily-delve/shared';
import type { RunResult, TodayResponse } from '@daily-delve/shared';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { playRun } from '../packages/shared/scripts/bot.ts';
import type { Policy } from '../packages/shared/scripts/bot.ts';

export const PASSWORD = 'correct horse battery';

/** A username no other test or browser uses: 3 to 20 of a-z, 0-9, _. */
export function freshUsername(prefix: string, browserName: string): string {
  const stamp = `${Date.now().toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
  return `${prefix}_${browserName.slice(0, 2)}_${stamp}`.slice(0, 20);
}

/** Registers through the app, so the page holds the session cookie, and lands on Today. */
export async function registerUser(page: Page, username: string, displayName: string) {
  await page.goto('/register');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Display name').fill(displayName);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: "Today's Dungeon" })).toBeVisible();
}

/**
 * Plays today's run in Node with the bot, writes it to this browser's save (`dd.run.v1`), and
 * opens /play, whose summary submits it. Waits for Verified and returns the bot's result.
 */
export async function submitBotRun(
  page: Page,
  mode: 'official' | 'practice',
  policy: Policy,
  stream: string,
): Promise<RunResult> {
  const response = await page.request.get('/api/dungeons/today');
  expect(response.ok()).toBe(true);
  const today = (await response.json()) as TodayResponse;
  const run = playRun(today.seed, policy, stream, { modifiers: today.modifiers });
  const save = {
    date: today.date,
    mode,
    engineVersion: ENGINE_VERSION,
    seed: today.seed,
    modifiers: today.modifiers,
    actions: run.actions,
  };
  await page.goto('/');
  await page.evaluate((value) => localStorage.setItem('dd.run.v1', JSON.stringify(value)), save);
  await page.goto('/play');
  await expect(page.getByText('Verified.')).toBeVisible({ timeout: 15_000 });
  return run.result;
}

export interface BoardRow {
  rank: number;
  player: string;
  reached: string;
  score: number;
  turns: number;
  time: string;
}

/** Every row of the leaderboard table on the current page. */
export async function boardRows(page: Page): Promise<BoardRow[]> {
  const table = page.getByRole('table', { name: 'Leaderboard' });
  await expect(table).toBeVisible();
  const rows = await table.locator('tbody').first().getByRole('row').all();
  const result: BoardRow[] = [];
  for (const row of rows) {
    const cells = await row.getByRole('cell').allTextContents();
    result.push({
      rank: Number(cells[0]),
      player: cells[1] ?? '',
      reached: cells[2] ?? '',
      score: Number(cells[3]),
      turns: Number(cells[4]),
      time: cells[5] ?? '',
    });
  }
  return result;
}

/** How many sites a leaderboard "Reached" cell stands for; "Cleared" beats every count. */
export function reachedValue(reached: string): number {
  return reached === 'Cleared' ? Number.MAX_SAFE_INTEGER : Number.parseInt(reached, 10);
}
