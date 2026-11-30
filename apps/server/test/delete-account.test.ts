// Task P3-B6: DELETE /api/me per R5: the password is checked, then the user's runs, sessions,
// and user row go in one transaction. CI runs this file on SQLite and on Postgres.
import type { Express } from 'express';
import type { Knex } from 'knex';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, createTestDb, registerUser, TEST_USER } from './helpers.ts';
import { seedRun } from './seedRows.ts';

const TODAY = '2026-11-12'; // FIXED_NOW in helpers.ts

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
  // An official run on today's leaderboard, and a practice run.
  for (const official of [true, false]) {
    await seedRun(db, {
      userId,
      date: TODAY,
      official,
      nodesCleared: 6,
      score: 600,
      turns: 25,
      submittedAt: `${TODAY}T08:00:00.000Z`,
    });
  }
});

afterEach(async () => {
  await db.destroy();
});

const deleteMe = (body: object, as: string = cookie) =>
  request(app).delete('/api/me').set('Cookie', as).send(body);

async function count(table: string, where: Record<string, string>): Promise<number> {
  const rows = await db(table).where(where).count<{ n: number | string }[]>({ n: '*' });
  return Number(rows[0]?.n ?? 0);
}

/** Logs in again as the test user, giving a second session. */
async function secondLogin(): Promise<string> {
  const res = await request(app).post('/api/auth/login').send(TEST_USER);
  const header = res.get('Set-Cookie')?.[0] ?? '';
  return header.split(';')[0] ?? '';
}

describe('DELETE /api/me', () => {
  it('deletes the account (204): its runs, its sessions, and the user row', async () => {
    const second = await secondLogin();
    expect(await count('runs', { user_id: userId })).toBe(2);
    expect(await count('sessions', { user_id: userId })).toBe(2);

    const res = await deleteMe({ password: TEST_USER.password });
    expect(res.status).toBe(204);
    expect(res.get('Set-Cookie')?.[0]).toMatch(/^dd\.sid=;/);
    expect(await count('runs', { user_id: userId })).toBe(0);
    expect(await count('sessions', { user_id: userId })).toBe(0);
    expect(await count('users', { id: userId })).toBe(0);
    // Both logins are over.
    expect((await request(app).get('/api/me').set('Cookie', cookie)).status).toBe(401);
    expect((await request(app).get('/api/me').set('Cookie', second)).status).toBe(401);
  });

  it("removes the user's row from the leaderboard", async () => {
    expect((await request(app).get('/api/leaderboard')).body.total).toBe(1);
    await deleteMe({ password: TEST_USER.password });
    const board = await request(app).get('/api/leaderboard');
    expect(board.body).toMatchObject({ total: 0, entries: [] });
  });

  it('makes login fail and frees the username to register again', async () => {
    await deleteMe({ password: TEST_USER.password });
    const login = await request(app).post('/api/auth/login').send(TEST_USER);
    expect(login.status).toBe(401);
    expect(login.body.error.code).toBe('INVALID_CREDENTIALS');
    const again = await registerUser(app, { ...TEST_USER, username: 'TYLER' });
    expect(again.user.username).toBe('tyler');
    expect(again.user.id).not.toBe(userId);
    const history = await request(app).get('/api/me/runs').set('Cookie', again.cookie);
    expect(history.body.total).toBe(0);
  });

  it('returns 401 INVALID_CREDENTIALS for a wrong password and deletes nothing', async () => {
    const res = await deleteMe({ password: 'not my password' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(await count('users', { id: userId })).toBe(1);
    expect(await count('runs', { user_id: userId })).toBe(2);
    expect((await request(app).get('/api/me').set('Cookie', cookie)).status).toBe(200);
  });

  it('returns 400 without a password, and 401 without a login', async () => {
    expect((await deleteMe({})).status).toBe(400);
    const anonymous = await request(app).delete('/api/me').send({ password: 'x' });
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe('UNAUTHENTICATED');
  });

  it("leaves other users' accounts and runs alone", async () => {
    const other = await registerUser(app, { username: 'aaron', password: 'another password' });
    await seedRun(db, {
      userId: other.user.id,
      date: TODAY,
      nodesCleared: 3,
      score: 300,
      turns: 15,
      submittedAt: `${TODAY}T09:00:00.000Z`,
    });
    await deleteMe({ password: TEST_USER.password });
    expect((await request(app).get('/api/me').set('Cookie', other.cookie)).status).toBe(200);
    const board = await request(app).get('/api/leaderboard');
    const names = (board.body.entries as { displayName: string }[]).map((e) => e.displayName);
    expect(names).toEqual(['aaron']);
  });
});
