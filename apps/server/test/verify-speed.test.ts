// Task P4-B2: verification speed. The server replays 100 bot runs in under 2 seconds, and a
// payload past MAX_ACTIONS is refused by the request schema before any simulation starts.
import type { Express } from 'express';
import type { Knex } from 'knex';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { playRun } from '../../../packages/shared/scripts/bot.ts';
import type { BotRun } from '../../../packages/shared/scripts/bot.ts';
import { MAX_ACTIONS } from '../src/routes/runs.ts';
import { verifyRun } from '../src/services/verify.ts';
import { createTestApp, createTestDb, registerUser } from './helpers.ts';

const RUNS = 100;
const BUDGET_MS = 2000;

/** Half greedy and half random bot runs, each on its own seed. Made once, outside the timing. */
const runs: { seed: string; run: BotRun }[] = Array.from({ length: RUNS }, (_, i) => {
  const seed = `p4-b2-speed-${i}`;
  return { seed, run: playRun(seed, i % 2 === 0 ? 'greedy' : 'random') };
});

describe('verification speed (P4-B2)', () => {
  it(`verifies ${RUNS} bot runs in under ${BUDGET_MS} ms`, () => {
    const started = performance.now();
    const outcomes = runs.map(({ seed, run }) =>
      verifyRun({ seed, actions: run.actions, claimed: run.result }),
    );
    const elapsed = performance.now() - started;

    expect(outcomes.every((outcome) => outcome.verified)).toBe(true);
    console.info(`P4-B2: verified ${RUNS} runs in ${elapsed.toFixed(0)} ms`);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });

  it('every bot run stays well inside MAX_ACTIONS', () => {
    const longest = Math.max(...runs.map(({ run }) => run.actions.length));
    expect(longest).toBeLessThan(MAX_ACTIONS);
  });
});

describe('MAX_ACTIONS is checked before simulation (P4-B2)', () => {
  let db: Knex;
  let app: Express;

  beforeAll(async () => {
    db = await createTestDb();
    app = createTestApp(db);
  });

  afterAll(async () => {
    await db.destroy();
  });

  it('a payload with MAX_ACTIONS + 1 actions is a VALIDATION error, not a rejected run', async () => {
    const { cookie } = await registerUser(app);
    const today = await request(app).get('/api/dungeons/today').set('Cookie', cookie);
    // Every action is an endTurn on the map, which the engine would refuse at index 0: a
    // VALIDATION answer (rather than RUN_REJECTED) shows the schema stopped it first.
    const response = await request(app)
      .post('/api/runs')
      .set('Cookie', cookie)
      .send({
        date: today.body.date,
        official: false,
        engineVersion: today.body.engineVersion,
        actions: Array.from({ length: MAX_ACTIONS + 1 }, () => ({ type: 'endTurn' })),
        claimed: { outcome: 'lost', nodesCleared: 0, score: 0, turns: 0 },
      });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION');
  });
});
