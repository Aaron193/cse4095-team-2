// Task P2-B4: one verified official run per user per day (R5, Official attempts).
import type { Express } from 'express';
import type { Knex } from 'knex';
import { ENGINE_VERSION, dailyModifiers, summarize } from '@daily-delve/shared';
import type { SubmitRunRequest } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunRow } from '../src/db/rows.ts';
import { dailySeed } from '../src/services/dungeons.ts';
import { createTestApp, createTestDb, registerUser, testConfig } from './helpers.ts';
import { playRun } from './playRun.ts';

const TODAY = '2026-11-12';
const SEED = dailySeed(TODAY, testConfig.seedSecret);
const run = playRun(SEED, dailyModifiers(SEED));
const result = summarize(run.final);

function payload(changes: Partial<SubmitRunRequest> = {}): SubmitRunRequest {
  return {
    date: TODAY,
    official: true,
    engineVersion: ENGINE_VERSION,
    actions: run.actions,
    claimed: result,
    ...changes,
  };
}
const rejected = () => payload({ claimed: { ...result, score: result.score + 1 } });

let db: Knex;
let app: Express;
let cookie: string;
let userId: string;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
  const registered = await registerUser(app);
  cookie = registered.cookie;
  userId = registered.user.id;
});

afterEach(async () => {
  await db.destroy();
});

const submit = (body: SubmitRunRequest, as: string = cookie) =>
  request(app).post('/api/runs').set('Cookie', as).send(body);
const rows = () => db<RunRow>('runs').select().orderBy('submitted_at');

describe('one official attempt a day', () => {
  it('gives a verified official run the slot "<userId>:<date>"', async () => {
    expect((await submit(payload())).status).toBe(201);
    const [row] = await rows();
    expect(row!.official_slot).toBe(`${userId}:${TODAY}`);
  });

  it('returns 409 OFFICIAL_ALREADY_SUBMITTED for a second official run and stores nothing', async () => {
    expect((await submit(payload())).status).toBe(201);
    const second = await submit(payload());
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('OFFICIAL_ALREADY_SUBMITTED');
    expect(await rows()).toHaveLength(1);
  });

  it('refuses even a second official run that would be rejected', async () => {
    await submit(payload());
    expect((await submit(rejected())).status).toBe(409);
    expect(await rows()).toHaveLength(1);
  });

  it('leaves the slot empty for a rejected run, so the attempt is not used up', async () => {
    expect((await submit(rejected())).status).toBe(422);
    const [first] = await rows();
    expect(first!.official_slot).toBeNull();
    expect((await submit(payload())).status).toBe(201);
    const all = await rows();
    expect(all).toHaveLength(2);
    expect(all.map((r) => r.official_slot)).toEqual([null, `${userId}:${TODAY}`]);
  });

  it('still allows practice runs after the official one, without a slot', async () => {
    await submit(payload());
    const practice = await submit(payload({ official: false }));
    expect(practice.status).toBe(201);
    expect((await rows())[1]!.official_slot).toBeNull();
  });

  it('gives each user their own attempt', async () => {
    const other = await registerUser(app, { username: 'aaron', password: 'another password' });
    expect((await submit(payload())).status).toBe(201);
    expect((await submit(payload(), other.cookie)).status).toBe(201);
  });

  it('accepts exactly one of two simultaneous official submissions', async () => {
    const answers = await Promise.all([submit(payload()), submit(payload())]);
    expect(answers.map((r) => r.status).sort()).toEqual([201, 409]);
    const loser = answers.find((r) => r.status === 409)!;
    expect(loser.body.error.code).toBe('OFFICIAL_ALREADY_SUBMITTED');
    const all = await rows();
    expect(all).toHaveLength(1);
    expect(Boolean(all[0]!.verified)).toBe(true);
  });
});

describe('GET /api/dungeons/today: officialRun', () => {
  it('is null when logged out or before the official run', async () => {
    expect((await request(app).get('/api/dungeons/today')).body.officialRun).toBeNull();
    const mine = await request(app).get('/api/dungeons/today').set('Cookie', cookie);
    expect(mine.body.officialRun).toBeNull();
  });

  it('is null after only a rejected run or a practice run', async () => {
    await submit(rejected());
    await submit(payload({ official: false }));
    const res = await request(app).get('/api/dungeons/today').set('Cookie', cookie);
    expect(res.body.officialRun).toBeNull();
  });

  it("is the caller's verified official run, and nobody else's", async () => {
    const posted = await submit(payload());
    const res = await request(app).get('/api/dungeons/today').set('Cookie', cookie);
    expect(res.body.officialRun).toEqual(posted.body.run);
    const other = await registerUser(app, { username: 'aaron', password: 'another password' });
    const theirs = await request(app).get('/api/dungeons/today').set('Cookie', other.cookie);
    expect(theirs.body.officialRun).toBeNull();
  });
});
