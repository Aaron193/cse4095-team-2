// Task P3-B5: DELETE /api/runs/:id per R5: the owner's own runs only, never a verified
// official run.
import type { Express } from 'express';
import type { Knex } from 'knex';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, createTestDb, registerUser } from './helpers.ts';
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
});

afterEach(async () => {
  await db.destroy();
});

const run = (changes: { official?: boolean; verified?: boolean; owner?: string }) =>
  seedRun(db, {
    userId: changes.owner ?? userId,
    date: TODAY,
    nodesCleared: 4,
    score: 400,
    turns: 20,
    submittedAt: `${TODAY}T08:00:00.000Z`,
    official: changes.official ?? false,
    verified: changes.verified ?? true,
  });

const del = (id: string, as: string = cookie) =>
  request(app).delete(`/api/runs/${id}`).set('Cookie', as);
const exists = async (id: string) => Boolean(await db('runs').where({ id }).first());

describe('DELETE /api/runs/:id', () => {
  it('deletes my practice run (204), which leaves my history', async () => {
    const id = await run({});
    const res = await del(id);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(await exists(id)).toBe(false);
    const history = await request(app).get('/api/me/runs').set('Cookie', cookie);
    expect(history.body).toEqual({ runs: [], total: 0 });
  });

  it('deletes my rejected official run, which never counted', async () => {
    const id = await run({ official: true, verified: false });
    expect((await del(id)).status).toBe(204);
    expect(await exists(id)).toBe(false);
  });

  it('refuses my verified official run with 409 CANNOT_DELETE_OFFICIAL', async () => {
    const id = await run({ official: true });
    const res = await del(id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANNOT_DELETE_OFFICIAL');
    expect(await exists(id)).toBe(true);
    expect((await request(app).get('/api/leaderboard')).body.total).toBe(1);
  });

  it("answers 404 for another user's run, and leaves it alone", async () => {
    const other = await registerUser(app, { username: 'aaron', password: 'another password' });
    const id = await run({ owner: other.user.id });
    const res = await del(id);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(await exists(id)).toBe(true);
  });

  it('answers 404 for a run that does not exist, or one already deleted', async () => {
    expect((await del('no-such-run')).status).toBe(404);
    const id = await run({});
    expect((await del(id)).status).toBe(204);
    expect((await del(id)).status).toBe(404);
  });

  it('deletes a run only once under concurrent requests', async () => {
    const id = await run({});
    const responses = await Promise.all([del(id), del(id)]);
    expect(responses.map((response) => response.status).sort()).toEqual([204, 404]);
    expect(await exists(id)).toBe(false);
  });

  it('needs a login', async () => {
    const id = await run({});
    const res = await request(app).delete(`/api/runs/${id}`);
    expect(res.status).toBe(401);
    expect(await exists(id)).toBe(true);
  });
});
