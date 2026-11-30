// Task P2-B8: every golden replay fixture (P2-B6), posted to POST /api/runs with the day's
// dungeon row seeded from the fixture, must verify and store exactly the fixture's expected
// result. CI runs this file on SQLite and, with DATABASE_URL set, on Postgres (task P1-D7).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import type { Knex } from 'knex';
import type { Action, RunResult } from '@daily-delve/shared';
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

const DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../packages/shared/fixtures/replays',
);
const FIXTURES = readdirSync(DIR)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => ({
    name,
    fixture: JSON.parse(readFileSync(path.join(DIR, name), 'utf8')) as ReplayFixture,
  }));

const TODAY = '2026-11-12'; // FIXED_NOW's date

let db: Knex;
let app: Express;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
});

afterEach(async () => {
  await db.destroy();
});

describe('golden fixtures through the API', () => {
  it('has at least 20 fixtures to post', () => {
    expect(FIXTURES.length).toBeGreaterThanOrEqual(20);
  });

  it.each(FIXTURES)('$name verifies and stores its expected result', async ({ fixture }) => {
    await db('daily_dungeons').insert({
      date: TODAY,
      seed: fixture.seed,
      created_at: `${TODAY}T00:00:00.000Z`,
    });
    const { cookie } = await registerUser(app);

    const res = await request(app).post('/api/runs').set('Cookie', cookie).send({
      date: TODAY,
      official: true,
      engineVersion: fixture.engineVersion,
      actions: fixture.actions,
      claimed: fixture.expected.result,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.run).toMatchObject({ verified: true, ...fixture.expected.result });
    expect(res.body.rank).toBe(1);

    const rows = await db<RunRow>('runs').select();
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(Boolean(row.verified)).toBe(true);
    expect(row.reject_reason).toBeNull();
    const stored: RunResult = {
      outcome: row.outcome as RunResult['outcome'],
      nodesCleared: row.nodes_cleared,
      score: row.score,
      turns: row.turns,
    };
    expect(stored).toEqual(fixture.expected.result);
    expect(JSON.parse(row.actions)).toEqual(fixture.actions);
  });
});
