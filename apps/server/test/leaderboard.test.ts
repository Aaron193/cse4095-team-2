// Task P3-B1: GET /api/leaderboard per R5: the default date, paging, `me` for logged-in and
// logged-out callers, an invalid date, and the rank POST /api/runs returns.
import type { Express } from 'express';
import type { Knex } from 'knex';
import { ENGINE_VERSION, FALLBACK_FLAVOR, summarize } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, createTestDb, registerUser } from './helpers.ts';
import { playRun } from './playRun.ts';
import { seedRun, seedUser } from './seedRows.ts';

const TODAY = '2026-11-12'; // FIXED_NOW in helpers.ts
const YESTERDAY = '2026-11-11';

let db: Knex;
let app: Express;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
});

afterEach(async () => {
  await db.destroy();
});

/** Today's runs for `count` players, best first: player 1 clears the most sites. */
async function seedToday(count: number): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 1; i <= count; i++) {
    const userId = await seedUser(db, `Player ${i}`);
    ids.push(userId);
    await seedRun(db, {
      userId,
      date: TODAY,
      nodesCleared: 20 - i,
      score: 1000 - i,
      turns: 30 + i,
      submittedAt: `${TODAY}T08:00:00.000Z`,
    });
  }
  return ids;
}

const board = (query = '', cookie?: string) => {
  const req = request(app).get(`/api/leaderboard${query}`);
  return cookie ? req.set('Cookie', cookie) : req;
};

describe('GET /api/leaderboard', () => {
  it("defaults to today's date and needs no login", async () => {
    await seedToday(3);
    const yesterdayUser = await seedUser(db, 'Yesterday');
    await seedRun(db, {
      userId: yesterdayUser,
      date: YESTERDAY,
      nodesCleared: 99,
      score: 9999,
      turns: 1,
      submittedAt: `${YESTERDAY}T08:00:00.000Z`,
    });
    const res = await board();
    expect(res.status).toBe(200);
    expect(res.body.date).toBe(TODAY);
    expect(res.body.total).toBe(3);
    expect(res.body.me).toBeNull();
    expect(res.body.entries[0]).toEqual({
      rank: 1,
      displayName: 'Player 1',
      outcome: 'lost',
      nodesCleared: 19,
      score: 999,
      turns: 31,
      submittedAt: `${TODAY}T08:00:00.000Z`,
      isMe: false,
    });
  });

  it('shows another date when asked', async () => {
    await seedToday(2);
    const res = await board(`?date=${YESTERDAY}`);
    expect(res.body).toEqual({
      date: YESTERDAY,
      flavor: FALLBACK_FLAVOR,
      total: 0,
      entries: [],
      me: null,
    });
  });

  it('pages with limit and offset, ranks counting from the whole board', async () => {
    await seedToday(7);
    const first = await board('?limit=3');
    expect(first.body.entries.map((e: { rank: number }) => e.rank)).toEqual([1, 2, 3]);
    expect(first.body.total).toBe(7);
    const second = await board('?limit=3&offset=3');
    expect(second.body.entries.map((e: { rank: number }) => e.rank)).toEqual([4, 5, 6]);
    expect(second.body.entries[0].displayName).toBe('Player 4');
    const last = await board('?limit=3&offset=6');
    expect(last.body.entries.map((e: { rank: number }) => e.rank)).toEqual([7]);
    expect((await board('?offset=50')).body.entries).toEqual([]);
  });

  it('defaults to 50 per page and allows up to 100', async () => {
    await seedToday(3);
    expect((await board('?limit=100')).status).toBe(200);
    expect((await board('?limit=101')).status).toBe(400);
    expect((await board('?limit=0')).status).toBe(400);
    expect((await board('?offset=-1')).status).toBe(400);
  });

  it.each(['2026-13-01', '2026-02-30', 'today', '11/12/2026'])(
    'returns 400 VALIDATION for the date %s',
    async (date) => {
      const res = await board(`?date=${encodeURIComponent(date)}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION');
    },
  );

  describe('me', () => {
    it('is null for a logged-out caller and for one with no official run', async () => {
      await seedToday(3);
      expect((await board()).body.me).toBeNull();
      const { cookie } = await registerUser(app);
      const res = await board('', cookie);
      expect(res.body.me).toBeNull();
      expect(res.body.entries.some((e: { isMe: boolean }) => e.isMe)).toBe(false);
    });

    it('is my entry, marked isMe, even when it is off this page', async () => {
      await seedToday(5);
      const { user, cookie } = await registerUser(app);
      await seedRun(db, {
        userId: user.id,
        date: TODAY,
        nodesCleared: 1,
        score: 50,
        turns: 9,
        submittedAt: `${TODAY}T09:00:00.000Z`,
      });
      const res = await board('?limit=2', cookie);
      expect(res.body.entries.every((e: { isMe: boolean }) => !e.isMe)).toBe(true);
      expect(res.body.me).toMatchObject({ rank: 6, displayName: 'tyler', isMe: true });

      const onPage = await board('?limit=10', cookie);
      const mine = onPage.body.entries.find((e: { isMe: boolean }) => e.isMe);
      expect(mine).toEqual(onPage.body.me);
    });
  });
});

describe('POST /api/runs: rank', () => {
  it('returns the leaderboard rank of an official run', async () => {
    await seedToday(2);
    const { cookie } = await registerUser(app);
    // The day's dungeon row already exists (seedRun made it); the server replays on its seed.
    const { seed } = await db('daily_dungeons').where({ date: TODAY }).first();
    const run = playRun(seed as string); // seeded rows have no modifiers
    const res = await request(app)
      .post('/api/runs')
      .set('Cookie', cookie)
      .send({
        date: TODAY,
        official: true,
        engineVersion: ENGINE_VERSION,
        actions: run.actions,
        claimed: summarize(run.final),
      });
    expect(res.status).toBe(201);
    // The seeded players cleared 19 and 18 sites; a real run clears at most 13.
    expect(res.body.rank).toBe(3);
    const me = (await board('', cookie)).body.me;
    expect(me.rank).toBe(3);
  });
});
