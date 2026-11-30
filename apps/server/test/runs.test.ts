// Task P2-B3: POST /api/runs submits a run, verifies it on the server, and stores the result.
import type { Express } from 'express';
import type { Knex } from 'knex';
import { ENGINE_VERSION, summarize } from '@daily-delve/shared';
import type { RunResult, SubmitRunRequest } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunRow } from '../src/db/rows.ts';
import { dailySeed } from '../src/services/dungeons.ts';
import { openDates } from '../src/services/runs.ts';
import { createTestApp, createTestDb, registerUser, testConfig } from './helpers.ts';
import { playRun } from './playRun.ts';

const TODAY = '2026-11-12'; // FIXED_NOW in helpers.ts is 2026-11-12T12:00Z
const YESTERDAY = '2026-11-11';

/** An honest bot run of `date`'s dungeon, with the seed the server will use. */
function honestRun(date: string) {
  const run = playRun(dailySeed(date, testConfig.seedSecret));
  return { actions: run.actions, result: summarize(run.final) };
}

const today = honestRun(TODAY);

function payload(changes: Partial<SubmitRunRequest> = {}): SubmitRunRequest {
  return {
    date: TODAY,
    official: true,
    engineVersion: ENGINE_VERSION,
    actions: today.actions,
    claimed: today.result,
    ...changes,
  };
}

let db: Knex;
let app: Express;
let cookie: string;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
  cookie = (await registerUser(app)).cookie;
});

afterEach(async () => {
  await db.destroy();
});

const submit = (body: unknown, to: Express = app, as: string = cookie) =>
  request(to)
    .post('/api/runs')
    .set('Cookie', as)
    .send(body as object);

const rows = () => db<RunRow>('runs').select();

describe('POST /api/runs: a valid run', () => {
  it('returns 201 with the server-computed result and stores it verified', async () => {
    const res = await submit(payload());
    expect(res.status).toBe(201);
    const expected: RunResult = today.result;
    expect(res.body.run).toEqual({
      id: expect.any(String),
      date: TODAY,
      official: true,
      verified: true,
      rejectReason: null,
      outcome: expected.outcome,
      nodesCleared: expected.nodesCleared,
      score: expected.score,
      turns: expected.turns,
      submittedAt: '2026-11-12T12:00:00.000Z',
    });
    expect(res.body.rank).toBe(1);

    const [row] = await rows();
    expect(row).toMatchObject({
      id: res.body.run.id,
      date: TODAY,
      engine_version: ENGINE_VERSION,
      outcome: expected.outcome,
      nodes_cleared: expected.nodesCleared,
      score: expected.score,
      turns: expected.turns,
      reject_reason: null,
    });
    expect(Boolean(row!.verified)).toBe(true);
    expect(JSON.parse(row!.actions)).toEqual(today.actions);
  });

  it('gives a practice run no rank', async () => {
    const res = await submit(payload({ official: false }));
    expect(res.status).toBe(201);
    expect(res.body.run.official).toBe(false);
    expect(res.body.rank).toBeNull();
  });

  it('creates the day dungeon row from the server seed when it is missing', async () => {
    await submit(payload());
    const dungeon = await db('daily_dungeons').where({ date: TODAY }).first();
    expect(dungeon.seed).toBe(dailySeed(TODAY, testConfig.seedSecret));
  });
});

describe('POST /api/runs: rejected runs', () => {
  it('returns 422 RUN_REJECTED for a claimed result that differs, keeping the row unverified', async () => {
    const claimed = { ...today.result, score: today.result.score + 50 };
    const res = await submit(payload({ claimed }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('RUN_REJECTED');
    const [row] = await rows();
    expect(res.body.error.details).toEqual({ runId: row!.id, reason: 'RESULT_MISMATCH' });
    expect(Boolean(row!.verified)).toBe(false);
    expect(row).toMatchObject({ reject_reason: 'RESULT_MISMATCH', outcome: null, score: 0 });
  });

  it('names the index of an illegal action', async () => {
    const actions = [...today.actions];
    actions[2] = { type: 'shrine', choice: 'heal' };
    const res = await submit(payload({ actions }));
    expect(res.status).toBe(422);
    expect(res.body.error.details).toMatchObject({ reason: 'ILLEGAL_ACTION', atIndex: 2 });
    const [row] = await rows();
    expect(row!.reject_reason).toBe('ILLEGAL_ACTION');
  });

  it('rejects a run that has not ended as RUN_INCOMPLETE', async () => {
    const res = await submit(payload({ actions: today.actions.slice(0, -1) }));
    expect(res.status).toBe(422);
    expect(res.body.error.details).toMatchObject({ reason: 'RUN_INCOMPLETE' });
  });
});

describe('POST /api/runs: refused before anything is stored', () => {
  it('returns 409 ENGINE_VERSION_MISMATCH for another engine version', async () => {
    const res = await submit(payload({ engineVersion: '0.0.1' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ENGINE_VERSION_MISMATCH');
    expect(await rows()).toHaveLength(0);
  });

  it.each([
    ['yesterday, past the first 30 minutes', YESTERDAY],
    ['tomorrow', '2026-11-13'],
    ['last year', '2025-11-12'],
  ])('returns 409 DATE_CLOSED for %s', async (_name, date) => {
    const res = await submit(payload({ date }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DATE_CLOSED');
    expect(await rows()).toHaveLength(0);
  });

  it('returns 401 without a login and 400 VALIDATION for a malformed body', async () => {
    const anonymous = await request(app).post('/api/runs').send(payload());
    expect(anonymous.status).toBe(401);
    const malformed = await submit({ ...payload(), seed: 'mine' });
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION');
    expect(await rows()).toHaveLength(0);
  });
});

describe('the R5 date rule', () => {
  it("accepts yesterday's run during the first 30 minutes of the UTC day", async () => {
    const early = createTestApp(db, { now: () => new Date('2026-11-12T00:29:59.000Z') });
    const yesterday = honestRun(YESTERDAY);
    const res = await submit(
      payload({ date: YESTERDAY, actions: yesterday.actions, claimed: yesterday.result }),
      early,
    );
    expect(res.status).toBe(201);
    expect(res.body.run.date).toBe(YESTERDAY);
  });

  it('opens today, and yesterday only before 00:30 UTC', () => {
    expect(openDates(new Date('2026-11-12T00:00:00.000Z'))).toEqual([TODAY, YESTERDAY]);
    expect(openDates(new Date('2026-11-12T00:29:59.999Z'))).toEqual([TODAY, YESTERDAY]);
    expect(openDates(new Date('2026-11-12T00:30:00.000Z'))).toEqual([TODAY]);
    expect(openDates(new Date('2026-11-12T23:59:59.999Z'))).toEqual([TODAY]);
  });
});
