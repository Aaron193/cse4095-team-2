// Task O3-B1: the day's modifiers are chosen from the seed when the day is created, stored on
// daily_dungeons, served by GET /api/dungeons/today, and used by verification.
import type { Express } from 'express';
import type { Knex } from 'knex';
import { ENGINE_VERSION, MODIFIERS, dailyModifiers, summarize } from '@daily-delve/shared';
import type { Action, RunState, SubmitRunRequest } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DailyDungeonRow } from '../src/db/rows.ts';
import { dailySeed } from '../src/services/dungeons.ts';
import { createTestApp, createTestDb, registerUser } from './helpers.ts';
import { playRun } from './playRun.ts';

const TODAY = '2026-11-12'; // FIXED_NOW's date
const SEED = 'modifier-day';
const BOTH = Object.keys(MODIFIERS).sort();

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

function body(run: { actions: Action[]; final: RunState }): SubmitRunRequest {
  return {
    date: TODAY,
    official: false,
    engineVersion: ENGINE_VERSION,
    actions: run.actions,
    claimed: summarize(run.final),
  };
}

describe('dailyModifiers', () => {
  it('picks 0 to 2 distinct known modifiers, the same for one seed', () => {
    const counts = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const picked = dailyModifiers(`day-${i}`);
      expect(dailyModifiers(`day-${i}`)).toEqual(picked);
      expect(new Set(picked).size).toBe(picked.length);
      for (const id of picked) expect(MODIFIERS[id]).toBeDefined();
      counts.add(picked.length);
    }
    expect([...counts].sort()).toEqual([0, 1, 2]);
  });
});

describe("today's modifiers", () => {
  it('are chosen from the seed, stored with the day, and served', async () => {
    const res = await request(app).get('/api/dungeons/today');
    expect(res.status).toBe(200);
    const expected = dailyModifiers(dailySeed(TODAY, 'test-seed-secret'));
    expect(res.body.modifiers).toEqual(expected);
    const row = await db<DailyDungeonRow>('daily_dungeons').where({ date: TODAY }).first();
    expect(JSON.parse(row!.modifiers!)).toEqual(expected);
  });

  it('are none for a day stored without any', async () => {
    await db('daily_dungeons').insert({
      date: TODAY,
      seed: SEED,
      created_at: `${TODAY}T00:00:00Z`,
    });
    const res = await request(app).get('/api/dungeons/today');
    expect(res.body).toMatchObject({ seed: SEED, modifiers: [] });
  });
});

describe('verification with modifiers', () => {
  beforeEach(async () => {
    await db('daily_dungeons').insert({
      date: TODAY,
      seed: SEED,
      modifiers: JSON.stringify(BOTH),
      created_at: `${TODAY}T00:00:00Z`,
    });
  });

  it('verifies a run played with the day modifiers', async () => {
    const run = playRun(SEED, BOTH);
    const res = await request(app).post('/api/runs').set('Cookie', cookie).send(body(run));
    expect(res.status).toBe(201);
    expect(res.body.run).toMatchObject({ verified: true, ...summarize(run.final) });
  });

  it('rejects a run played without them', async () => {
    const run = playRun(SEED);
    const res = await request(app).post('/api/runs').set('Cookie', cookie).send(body(run));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('RUN_REJECTED');
  });
});
