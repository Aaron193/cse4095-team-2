// Task P3-B8: every rejected run is logged with its run ID, user ID, reason, and atIndex, and its
// row keeps the actions, so `simulate` can replay it from the database alone.
import type { Express } from 'express';
import type { Knex } from 'knex';
import { ENGINE_VERSION, simulate, summarize } from '@daily-delve/shared';
import type { Action, SubmitRunRequest } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import type { RunRow } from '../src/db/rows.ts';
import { dailySeed } from '../src/services/dungeons.ts';
import { createTestApp, createTestDb, fixedNow, registerUser, testConfig } from './helpers.ts';
import { playRun } from './playRun.ts';

const TODAY = '2026-11-12'; // FIXED_NOW in helpers.ts
const run = playRun(dailySeed(TODAY, testConfig.seedSecret));
const truth = summarize(run.final);

let db: Knex;
let app: Express;
let cookie: string;
let userId: string;
let warn: MockInstance<typeof console.warn>;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
  const registered = await registerUser(app);
  cookie = registered.cookie;
  userId = registered.user.id;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(async () => {
  warn.mockRestore();
  await db.destroy();
});

const submit = (changes: Partial<SubmitRunRequest>) =>
  request(app)
    .post('/api/runs')
    .set('Cookie', cookie)
    .send({
      date: TODAY,
      official: true,
      engineVersion: ENGINE_VERSION,
      actions: run.actions,
      claimed: truth,
      ...changes,
    });

/** The run_rejected log entries written so far. */
function rejectedLogs(): Record<string, unknown>[] {
  return warn.mock.calls
    .map(([line]) => {
      try {
        return JSON.parse(String(line)) as Record<string, unknown>;
      } catch {
        return null;
      }
    })
    .filter((entry): entry is Record<string, unknown> => entry?.event === 'run_rejected');
}

/** Replays a stored run from its row and the day's stored seed, as an investigation would. */
async function replayFromRow(runId: string) {
  const row = await db<RunRow>('runs').where({ id: runId }).first();
  if (!row) throw new Error(`no row ${runId}`);
  const day = await db('daily_dungeons').where({ date: row.date }).first();
  return { row, sim: simulate(day.seed as string, JSON.parse(row.actions) as Action[]) };
}

describe('rejected-run logging', () => {
  it('logs an illegal action with its run ID, user ID, reason, and atIndex', async () => {
    const actions = [...run.actions];
    actions[4] = { type: 'pickReward', choice: 9 };
    const res = await submit({ actions });
    expect(res.status).toBe(422);
    const { runId } = res.body.error.details;

    expect(rejectedLogs()).toEqual([
      expect.objectContaining({
        event: 'run_rejected',
        runId,
        userId,
        date: TODAY,
        reason: 'ILLEGAL_ACTION',
        atIndex: 4,
        engineVersion: ENGINE_VERSION,
        actionCount: actions.length,
        time: fixedNow().toISOString(),
      }),
    ]);

    // The row alone is enough to replay it: the same action is refused at the same index.
    const { row, sim } = await replayFromRow(runId);
    expect(JSON.parse(row.actions)).toEqual(actions);
    expect(row.reject_reason).toBe('ILLEGAL_ACTION');
    expect(sim).toMatchObject({ ok: false, atIndex: 4, error: { code: 'ILLEGAL_ACTION' } });
  });

  it('logs a result mismatch, and the stored actions replay to the true result', async () => {
    const res = await submit({ claimed: { ...truth, score: truth.score + 10 } });
    expect(res.status).toBe(422);
    const { runId } = res.body.error.details;
    const [entry] = rejectedLogs();
    expect(entry).toMatchObject({ runId, userId, reason: 'RESULT_MISMATCH' });
    expect(entry).not.toHaveProperty('atIndex');

    const { sim } = await replayFromRow(runId);
    expect(sim.ok && sim.result).toEqual(truth);
  });

  it('logs an incomplete run', async () => {
    const res = await submit({ actions: run.actions.slice(0, -1) });
    expect(res.status).toBe(422);
    expect(rejectedLogs()).toEqual([expect.objectContaining({ userId, reason: 'RUN_INCOMPLETE' })]);
  });

  it('logs nothing for a verified run, or one refused before it is stored', async () => {
    expect((await submit({ engineVersion: '0.0.1' })).status).toBe(409);
    expect((await submit({})).status).toBe(201);
    expect(rejectedLogs()).toEqual([]);
  });
});
