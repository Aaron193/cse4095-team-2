// Task P2-B5: GET /api/me/runs, the caller's run history, newest first, one page at a time.
import type { Express } from 'express';
import type { Knex } from 'knex';
import { ENGINE_VERSION } from '@daily-delve/shared';
import type { RunSummary } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunRow } from '../src/db/rows.ts';
import { createTestApp, createTestDb, registerUser } from './helpers.ts';

let db: Knex;
let app: Express;
let cookie: string;
let userId: string;
let otherId: string;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
  const me = await registerUser(app);
  cookie = me.cookie;
  userId = me.user.id;
  otherId = (await registerUser(app, { username: 'aaron', password: 'another password' })).user.id;
  for (const date of ['2026-11-10', '2026-11-11', '2026-11-12']) {
    await db('daily_dungeons').insert({
      date,
      seed: `seed-${date}`,
      created_at: `${date}T00:00:00.000Z`,
    });
  }
});

afterEach(async () => {
  await db.destroy();
});

let counter = 0;

/** Stores a run directly. `at` is its submittedAt. */
async function storeRun(owner: string, at: string, changes: Partial<RunRow> = {}): Promise<string> {
  counter += 1;
  const id = `run-${String(counter).padStart(4, '0')}`;
  const row: RunRow = {
    id,
    user_id: owner,
    date: at.slice(0, 10),
    official: false,
    official_slot: null,
    engine_version: ENGINE_VERSION,
    actions: '[]',
    outcome: 'lost',
    nodes_cleared: counter,
    score: counter * 100,
    turns: counter,
    verified: true,
    reject_reason: null,
    submitted_at: at,
    ...changes,
  };
  await db('runs').insert(row);
  return id;
}

const history = (query = '', as: string = cookie) =>
  request(app).get(`/api/me/runs${query}`).set('Cookie', as);
const ids = (runs: RunSummary[]) => runs.map((run) => run.id);

describe('GET /api/me/runs', () => {
  it('returns 401 when logged out', async () => {
    const res = await request(app).get('/api/me/runs');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('is empty with total 0 before any run', async () => {
    const res = await history();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ runs: [], total: 0 });
  });

  it('lists runs newest first, as R5 run summaries', async () => {
    const old = await storeRun(userId, '2026-11-10T09:00:00.000Z');
    const newest = await storeRun(userId, '2026-11-12T08:00:00.000Z', {
      official: true,
      official_slot: `${userId}:2026-11-12`,
    });
    const middle = await storeRun(userId, '2026-11-11T23:59:00.000Z', {
      verified: false,
      reject_reason: 'RESULT_MISMATCH',
      outcome: null,
      nodes_cleared: 0,
      score: 0,
      turns: 0,
    });
    const res = await history();
    expect(ids(res.body.runs)).toEqual([newest, middle, old]);
    expect(res.body.total).toBe(3);
    expect(res.body.runs[0]).toEqual({
      id: newest,
      date: '2026-11-12',
      official: true,
      verified: true,
      rejectReason: null,
      outcome: 'lost',
      nodesCleared: expect.any(Number),
      score: expect.any(Number),
      turns: expect.any(Number),
      submittedAt: '2026-11-12T08:00:00.000Z',
    });
    expect(res.body.runs[1]).toMatchObject({
      verified: false,
      rejectReason: 'RESULT_MISMATCH',
      outcome: null,
      official: false,
    });
  });

  it('orders runs submitted at the same moment by id, newest id first', async () => {
    const a = await storeRun(userId, '2026-11-12T08:00:00.000Z');
    const b = await storeRun(userId, '2026-11-12T08:00:00.000Z');
    expect(ids((await history()).body.runs)).toEqual([b, a]);
  });

  it('pages with limit and offset, keeping total the full count', async () => {
    const stored: string[] = [];
    for (let i = 0; i < 25; i++) {
      const minute = String(i).padStart(2, '0');
      stored.push(await storeRun(userId, `2026-11-12T10:${minute}:00.000Z`));
    }
    const newestFirst = [...stored].reverse();

    const first = await history();
    expect(ids(first.body.runs)).toEqual(newestFirst.slice(0, 20)); // default limit 20
    expect(first.body.total).toBe(25);

    const second = await history('?limit=20&offset=20');
    expect(ids(second.body.runs)).toEqual(newestFirst.slice(20));
    expect(second.body.total).toBe(25);

    const middle = await history('?limit=3&offset=4');
    expect(ids(middle.body.runs)).toEqual(newestFirst.slice(4, 7));

    const past = await history('?offset=100');
    expect(past.body).toEqual({ runs: [], total: 25 });
  });

  it("never shows another user's runs, or counts them", async () => {
    const mine = await storeRun(userId, '2026-11-12T08:00:00.000Z');
    await storeRun(otherId, '2026-11-12T09:00:00.000Z');
    await storeRun(otherId, '2026-11-11T09:00:00.000Z');
    const res = await history();
    expect(ids(res.body.runs)).toEqual([mine]);
    expect(res.body.total).toBe(1);

    const other = await registerUser(app, { username: 'justin', password: 'a third password' });
    expect((await history('', other.cookie)).body).toEqual({ runs: [], total: 0 });
  });

  it.each(['?limit=0', '?limit=101', '?limit=abc', '?limit=1.5', '?offset=-1', '?offset=x'])(
    'returns 400 VALIDATION for %s',
    async (query) => {
      const res = await history(query);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION');
    },
  );

  it('accepts the largest page size, 100', async () => {
    expect((await history('?limit=100')).status).toBe(200);
  });
});
