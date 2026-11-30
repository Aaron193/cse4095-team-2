// Account changes (TODO.md, Reference R5): PATCH /api/me for the display name (task P3-B3).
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

const patchMe = (body: object, as: string = cookie) =>
  request(app).patch('/api/me').set('Cookie', as).send(body);

describe('PATCH /api/me: display name', () => {
  it('changes the display name and returns the user', async () => {
    const res = await patchMe({ displayName: 'Tyler the Bold' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      id: userId,
      username: 'tyler',
      displayName: 'Tyler the Bold',
    });
    const me = await request(app).get('/api/me').set('Cookie', cookie);
    expect(me.body.user.displayName).toBe('Tyler the Bold');
  });

  it('trims the name, and allows 1 and 24 characters', async () => {
    expect((await patchMe({ displayName: '  Ty  ' })).body.user.displayName).toBe('Ty');
    expect((await patchMe({ displayName: 'T' })).status).toBe(200);
    expect((await patchMe({ displayName: 'x'.repeat(24) })).status).toBe(200);
  });

  it.each([
    ['an empty name', { displayName: '' }],
    ['only spaces', { displayName: '   ' }],
    ['25 characters', { displayName: 'x'.repeat(25) }],
    ['a number', { displayName: 7 }],
    ['an unknown field', { displayName: 'Ok', role: 'admin' }],
    ['nothing at all', {}],
  ])('returns 400 VALIDATION for %s, and changes nothing', async (_name, body) => {
    const res = await patchMe(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
    const me = await request(app).get('/api/me').set('Cookie', cookie);
    expect(me.body.user.displayName).toBe('tyler');
  });

  it('needs a login', async () => {
    const res = await request(app).patch('/api/me').send({ displayName: 'Nobody' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('shows the new name on the leaderboard', async () => {
    await seedRun(db, {
      userId,
      date: TODAY,
      nodesCleared: 5,
      score: 500,
      turns: 20,
      submittedAt: `${TODAY}T08:00:00.000Z`,
    });
    const before = await request(app).get('/api/leaderboard');
    expect(before.body.entries[0].displayName).toBe('tyler');
    await patchMe({ displayName: 'Renamed' });
    const after = await request(app).get('/api/leaderboard').set('Cookie', cookie);
    expect(after.body.entries[0]).toMatchObject({ displayName: 'Renamed', isMe: true });
    expect(after.body.me.displayName).toBe('Renamed');
  });
});
