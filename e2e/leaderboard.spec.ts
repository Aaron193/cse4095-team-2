// End-to-end leaderboard (task P3-D5): two players each submit a bot-played official run.
// The leaderboard lists them in the R5 order (nodes cleared high to low, then score high to
// low, then turns low to high, then submission time), and the Today screen offers neither of
// them a second official run.
import { expect, test } from '@playwright/test';
import { boardRows, freshUsername, reachedValue, registerUser, submitBotRun } from './helpers.ts';

test('two official runs are ranked by the R5 rule, and a second attempt is blocked', async ({
  browser,
  browserName,
}) => {
  // Two players, each registering and submitting a whole run: slow in WebKit on CI.
  test.setTimeout(90_000);
  const players = [
    { username: freshUsername('lba', browserName), policy: 'greedy' as const },
    { username: freshUsername('lbb', browserName), policy: 'random' as const },
  ];
  const results = [];
  for (const [index, player] of players.entries()) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const name = `${player.username} p${index + 1}`.slice(0, 24);
    await registerUser(page, player.username, name);
    const result = await submitBotRun(page, 'official', player.policy, `lb-${player.username}`);
    results.push({ ...player, name, result, page, context });
  }

  // Each player's Today screen shows the official result and no way to start another.
  for (const { page } of results) {
    await page.goto('/');
    await expect(page.getByRole('region', { name: 'Your official run' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Official run' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Practice run' })).toBeVisible();
  }

  // The whole board is in the R5 order, with ranks 1, 2, 3, ... and no gaps. Other browsers'
  // players share this server, so the two rows are checked among them.
  const viewer = results[0]!.page;
  await viewer.goto('/leaderboard');
  const rows = await boardRows(viewer);
  rows.forEach((row, index) => expect(row.rank).toBe(index + 1));
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!;
    const b = rows[i]!;
    const key = (r: typeof a) => [-reachedValue(r.reached), -r.score, r.turns];
    const [ka, kb] = [key(a), key(b)];
    const cmp = ka.findIndex((value, k) => value !== kb[k]);
    if (cmp !== -1) expect(ka[cmp]!, `${a.player} before ${b.player}`).toBeLessThan(kb[cmp]!);
    else expect(a.time <= b.time, `${a.player} before ${b.player} by time`).toBe(true);
  }

  const rowOf = (name: string) => rows.find((row) => row.player.startsWith(name));
  const [first, second] = results;
  const firstRow = rowOf(first!.name)!;
  const secondRow = rowOf(second!.name)!;
  expect(firstRow).toBeDefined();
  expect(secondRow).toBeDefined();
  // The rows show the server's numbers, which equal the bot's.
  expect(firstRow.score).toBe(first!.result.score);
  expect(secondRow.score).toBe(second!.result.score);
  expect(firstRow.turns).toBe(first!.result.turns);
  // The greedy run clears more sites than the random one here, so it ranks first.
  const order = (r: typeof first) =>
    [
      r!.result.outcome === 'won' ? 1e9 : r!.result.nodesCleared,
      r!.result.score,
      -r!.result.turns,
    ] as const;
  const expectFirstAhead =
    order(first)[0] !== order(second)[0]
      ? order(first)[0] > order(second)[0]
      : order(first)[1] !== order(second)[1]
        ? order(first)[1] > order(second)[1]
        : order(first)[2] !== order(second)[2]
          ? order(first)[2] > order(second)[2]
          : true; // same result: the earlier submission ranks first
  expect(firstRow.rank < secondRow.rank).toBe(expectFirstAhead);
  await expect(
    viewer.getByRole('row', { name: new RegExp(`${first!.name} \\(you\\)`) }),
  ).toBeVisible();

  for (const { context } of results) await context.close();
});
