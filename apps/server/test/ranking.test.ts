// Task P3-B2: the leaderboard order (R5). Runs that differ at exactly one level prove each level
// decides: nodesCleared high to low, then score high to low, then turns low to high, then
// submittedAt early to late. Ranks run from 1 without gaps, and practice or unverified runs never
// appear. CI runs this file on SQLite and on Postgres.
import type { Express } from 'express';
import type { Knex } from 'knex';
import type { LeaderboardEntry } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, createTestDb } from './helpers.ts';
import { seedRun, seedUser } from './seedRows.ts';
import type { SeedRun } from './seedRows.ts';

const TODAY = '2026-11-12'; // FIXED_NOW in helpers.ts
const BASE = {
  date: TODAY,
  nodesCleared: 8,
  score: 800,
  turns: 40,
  submittedAt: `${TODAY}T10:00:00.000Z`,
};

let db: Knex;
let app: Express;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
});

afterEach(async () => {
  await db.destroy();
});

/** Stores one run per entry, inserted in the order given, each by its own player `name`. */
async function seedAll(runs: (Partial<SeedRun> & { name: string })[]): Promise<void> {
  for (const { name, ...run } of runs) {
    const userId = await seedUser(db, name);
    await seedRun(db, { ...BASE, ...run, userId });
  }
}

async function order(): Promise<string[]> {
  const res = await request(app).get('/api/leaderboard');
  expect(res.status).toBe(200);
  return (res.body.entries as LeaderboardEntry[]).map((entry) => entry.displayName);
}

describe('the leaderboard order: each level decides', () => {
  // The worse run is inserted first each time, so insertion order never explains the result.
  it('nodesCleared, high to low, before everything else', async () => {
    await seedAll([
      {
        name: 'fewer',
        nodesCleared: 7,
        score: 9000,
        turns: 1,
        submittedAt: `${TODAY}T00:00:01.000Z`,
      },
      { name: 'more', nodesCleared: 8 },
    ]);
    expect(await order()).toEqual(['more', 'fewer']);
  });

  it('score, high to low, when nodesCleared ties', async () => {
    await seedAll([
      { name: 'lower', score: 799, turns: 1, submittedAt: `${TODAY}T00:00:01.000Z` },
      { name: 'higher', score: 800 },
    ]);
    expect(await order()).toEqual(['higher', 'lower']);
  });

  it('turns, low to high, when nodesCleared and score tie', async () => {
    await seedAll([
      { name: 'slower', turns: 41, submittedAt: `${TODAY}T00:00:01.000Z` },
      { name: 'faster', turns: 40 },
    ]);
    expect(await order()).toEqual(['faster', 'slower']);
  });

  it('submittedAt, early to late, when everything else ties', async () => {
    await seedAll([
      { name: 'later', submittedAt: `${TODAY}T10:00:00.001Z` },
      { name: 'earlier', submittedAt: `${TODAY}T10:00:00.000Z` },
    ]);
    expect(await order()).toEqual(['earlier', 'later']);
  });

  it('applies the levels in order across a mixed board', async () => {
    await seedAll([
      { name: 'E', nodesCleared: 7, score: 900 },
      { name: 'D', score: 700 },
      { name: 'C', turns: 45 },
      { name: 'B', submittedAt: `${TODAY}T11:00:00.000Z` },
      { name: 'A' },
      { name: 'F', nodesCleared: 2 },
    ]);
    expect(await order()).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });
});

describe('ranks', () => {
  it('run from 1 without gaps, across pages too', async () => {
    await seedAll(
      Array.from({ length: 9 }, (_, i) => ({ name: `P${i}`, score: 800 - (i % 3), turns: 40 + i })),
    );
    const ranks: number[] = [];
    for (const offset of [0, 4, 8]) {
      const res = await request(app).get(`/api/leaderboard?limit=4&offset=${offset}`);
      ranks.push(...(res.body.entries as LeaderboardEntry[]).map((e) => e.rank));
    }
    expect(ranks).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('stay distinct even for runs equal at every level', async () => {
    await seedAll([
      { name: 'twin-b', id: 'run-b' },
      { name: 'twin-a', id: 'run-a' },
    ]);
    const res = await request(app).get('/api/leaderboard');
    const entries = res.body.entries as LeaderboardEntry[];
    expect(entries.map((e) => [e.displayName, e.rank])).toEqual([
      ['twin-a', 1],
      ['twin-b', 2],
    ]);
  });
});

describe('who appears', () => {
  it('never shows practice or unverified runs, and does not count them', async () => {
    await seedAll([
      { name: 'official' },
      { name: 'practice', official: false, nodesCleared: 13, score: 2000 },
      { name: 'rejected', verified: false, nodesCleared: 13, score: 2000 },
      { name: 'rejected practice', official: false, verified: false, nodesCleared: 13 },
    ]);
    const res = await request(app).get('/api/leaderboard');
    expect(res.body.total).toBe(1);
    expect(await order()).toEqual(['official']);
  });
});
