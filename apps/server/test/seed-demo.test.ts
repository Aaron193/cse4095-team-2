// Task P3-B7: demo data. Fifteen demo players' bot runs go through the same submit service as
// POST /api/runs, and the leaderboard then shows fifteen verified entries in a valid R5 order.
import type { Express } from 'express';
import type { Knex } from 'knex';
import type { LeaderboardEntry } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { playRun } from '../../../packages/shared/scripts/bot.ts';
import { resolveConfig } from '../src/config.ts';
import type { AppContext } from '../src/context.ts';
import { demoUsername, guardProduction, seedDemo } from '../src/services/demo.ts';
import type { DemoPlayer } from '../src/services/demo.ts';
import { createTestApp, createTestDb, fixedNow, registerUser, testConfig } from './helpers.ts';

const TODAY = '2026-11-12'; // FIXED_NOW in helpers.ts

/** As scripts/seed-demo.ts plays them: every third greedy, the rest random on their own streams. */
const play: DemoPlayer = (seed, index, modifiers) => {
  const run =
    index % 3 === 0
      ? playRun(seed, 'greedy', 'bot', { modifiers })
      : playRun(seed, 'random', `bot:${demoUsername(index)}`, { modifiers });
  return { actions: run.actions, result: run.result };
};

let db: Knex;
let app: Express;
let ctx: AppContext;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
  ctx = { db, now: fixedNow, config: resolveConfig(testConfig) };
});

afterEach(async () => {
  await db.destroy();
});

/** True when `a` may stand before `b` in the R5 order. */
function inOrder(a: LeaderboardEntry, b: LeaderboardEntry): boolean {
  if (a.nodesCleared !== b.nodesCleared) return a.nodesCleared > b.nodesCleared;
  if (a.score !== b.score) return a.score > b.score;
  if (a.turns !== b.turns) return a.turns < b.turns;
  return a.submittedAt <= b.submittedAt;
}

describe('seedDemo', () => {
  it('fills the leaderboard with 15 verified entries in a valid order', async () => {
    const report = await seedDemo(ctx, { users: 15, play });
    expect(report).toEqual({
      date: TODAY,
      created: 15,
      submitted: 15,
      skipped: 0,
      nameConflicts: [],
    });

    const res = await request(app).get('/api/leaderboard');
    const entries = res.body.entries as LeaderboardEntry[];
    expect(res.body.total).toBe(15);
    expect(entries.map((e) => e.rank)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    for (let i = 1; i < entries.length; i++) {
      expect(inOrder(entries[i - 1]!, entries[i]!)).toBe(true);
    }
    expect(new Set(entries.map((e) => e.displayName)).size).toBe(15);
    expect(entries.map((e) => e.displayName)).toContain('Demo 01');

    // Every run is stored verified with the server's own result.
    const runs = await db('runs').select('verified', 'reject_reason', 'official');
    expect(runs).toHaveLength(15);
    for (const run of runs) {
      expect(Boolean(run.verified)).toBe(true);
      expect(Boolean(run.official)).toBe(true);
      expect(run.reject_reason).toBeNull();
    }
  });

  it('names the users demo_01, demo_02, ...', async () => {
    await seedDemo(ctx, { users: 3, play });
    const names = await db('users').orderBy('username').pluck('username');
    expect(names).toEqual(['demo_01', 'demo_02', 'demo_03']);
  });

  it('reuses the demo users on a second run and skips their existing official runs', async () => {
    await seedDemo(ctx, { users: 4, play });
    const again = await seedDemo(ctx, { users: 6, play });
    expect(again).toEqual({ date: TODAY, created: 2, submitted: 2, skipped: 4, nameConflicts: [] });
    expect((await request(app).get('/api/leaderboard')).body.total).toBe(6);
  });

  it('leaves an existing player with a demo username and their official slot alone', async () => {
    const { user } = await registerUser(app, { username: 'demo_01', password: 'player password' });
    const report = await seedDemo(ctx, { users: 2, play });
    expect(report.nameConflicts).toEqual(['demo_01']);
    expect(report.submitted).toBe(1);
    expect(await db('runs').where({ user_id: user.id })).toEqual([]);
  });

  it('gives a spread of results, not fifteen copies of one run', async () => {
    await seedDemo(ctx, { users: 15, play });
    const res = await request(app).get('/api/leaderboard');
    const results = new Set(
      (res.body.entries as LeaderboardEntry[]).map(
        (e) => `${e.nodesCleared}/${e.score}/${e.turns}`,
      ),
    );
    expect(results.size).toBeGreaterThan(3);
  });
});

describe('guardProduction', () => {
  it('refuses a production database without --force, and allows it with', () => {
    const production = resolveConfig({ production: true });
    expect(() => guardProduction(production, false)).toThrow('--force');
    expect(() => guardProduction(production, true)).not.toThrow();
    expect(() => guardProduction(resolveConfig({ production: false }), false)).not.toThrow();
  });
});
