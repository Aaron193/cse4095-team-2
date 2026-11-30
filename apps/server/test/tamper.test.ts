// Task P2-B7: tampered runs through the API. Each starts from a valid bot run (a P2-B6 replay
// fixture, read as data), is changed one way, and must get the R5 error it deserves without
// ever leaving a row with verified = true.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import type { Knex } from 'knex';
import type { Action, RunResult, SubmitRunRequest } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunRow } from '../src/db/rows.ts';
import { createTestApp, createTestDb, registerUser } from './helpers.ts';

interface ReplayFixture {
  engineVersion: string;
  seed: string;
  actions: Action[];
  expected: { hash: string; result: RunResult };
}

const FIXTURE_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../packages/shared/fixtures/replays/greedy-fixture-00.json',
);
const fixture = JSON.parse(readFileSync(FIXTURE_FILE, 'utf8')) as ReplayFixture;

const TODAY = '2026-11-12'; // FIXED_NOW's date
const YESTERDAY = '2026-11-11';

let db: Knex;
let app: Express;
let cookie: string;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
  cookie = (await registerUser(app)).cookie;
  // Today's dungeon is the fixture's, so the untouched bot run verifies.
  await db('daily_dungeons').insert({
    date: TODAY,
    seed: fixture.seed,
    created_at: `${TODAY}T00:00:00.000Z`,
  });
});

afterEach(async () => {
  await db.destroy();
});

function valid(): SubmitRunRequest {
  return {
    date: TODAY,
    official: true,
    engineVersion: fixture.engineVersion,
    actions: fixture.actions.map((a) => ({ ...a })),
    claimed: { ...fixture.expected.result },
  };
}

const submit = (body: SubmitRunRequest, to: Express = app) =>
  request(to).post('/api/runs').set('Cookie', cookie).send(body);

async function verifiedRows(): Promise<number> {
  const rows = await db<RunRow>('runs').select('verified');
  return rows.filter((row) => Boolean(row.verified)).length;
}

/** The index of the first action of a type, which the fixture must have. */
function firstIndex(type: Action['type']): number {
  const index = fixture.actions.findIndex((a) => a.type === type);
  if (index < 0) throw new Error(`the fixture has no ${type} action`);
  return index;
}

describe('the untouched bot run', () => {
  it('verifies, so every rejection below comes from the tampering', async () => {
    const res = await submit(valid());
    expect(res.status).toBe(201);
    expect(res.body.run).toMatchObject({ verified: true, ...fixture.expected.result });
    // Only this control run may ever be verified.
    await db('runs').delete();
  });
});

describe('tampered runs', () => {
  it('altering one action into an illegal one is ILLEGAL_ACTION at that index', async () => {
    const body = valid();
    const at = firstIndex('pickReward');
    body.actions[at] = { type: 'pickReward', choice: 3 }; // offers have indexes 0 to 2
    const res = await submit(body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('RUN_REJECTED');
    expect(res.body.error.details).toMatchObject({ reason: 'ILLEGAL_ACTION', atIndex: at });
    expect(await verifiedRows()).toBe(0);
  });

  it('altering one action into another legal one is rejected', async () => {
    const body = valid();
    const at = firstIndex('pickReward');
    const original = body.actions[at] as { type: 'pickReward'; choice: number | null };
    body.actions[at] = { type: 'pickReward', choice: original.choice === null ? 0 : null };
    const res = await submit(body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('RUN_REJECTED');
    expect(['ILLEGAL_ACTION', 'RUN_INCOMPLETE', 'RESULT_MISMATCH']).toContain(
      res.body.error.details.reason,
    );
    expect(await verifiedRows()).toBe(0);
  });

  it('dropping the last action is RUN_INCOMPLETE', async () => {
    const body = valid();
    body.actions.pop();
    const res = await submit(body);
    expect(res.status).toBe(422);
    expect(res.body.error.details).toMatchObject({ reason: 'RUN_INCOMPLETE' });
    expect(await verifiedRows()).toBe(0);
  });

  it('appending an action after the end is ILLEGAL_ACTION at that index', async () => {
    const body = valid();
    body.actions.push({ type: 'endTurn' });
    const res = await submit(body);
    expect(res.status).toBe(422);
    expect(res.body.error.details).toMatchObject({
      reason: 'ILLEGAL_ACTION',
      atIndex: fixture.actions.length,
    });
    expect(await verifiedRows()).toBe(0);
  });

  it('raising the claimed score is RESULT_MISMATCH', async () => {
    const body = valid();
    body.claimed.score += 100;
    const res = await submit(body);
    expect(res.status).toBe(422);
    expect(res.body.error.details).toMatchObject({ reason: 'RESULT_MISMATCH' });
    expect(await verifiedRows()).toBe(0);
  });

  it('claiming more nodes is RESULT_MISMATCH', async () => {
    const body = valid();
    body.claimed.nodesCleared += 1;
    const res = await submit(body);
    expect(res.status).toBe(422);
    expect(res.body.error.details).toMatchObject({ reason: 'RESULT_MISMATCH' });
    expect(await verifiedRows()).toBe(0);
  });

  it('submitting against a closed date is 409 DATE_CLOSED and stores nothing', async () => {
    const res = await submit({ ...valid(), date: YESTERDAY });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DATE_CLOSED');
    expect(await db('runs').select('id')).toEqual([]);
  });

  it('submitting against another open date replays on that date seed and is rejected', async () => {
    // During the first 30 minutes of the UTC day yesterday is still open, with its own seed.
    const early = createTestApp(db, { now: () => new Date(`${TODAY}T00:10:00.000Z`) });
    const res = await submit({ ...valid(), date: YESTERDAY }, early);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('RUN_REJECTED');
    expect(await verifiedRows()).toBe(0);
  });
});
