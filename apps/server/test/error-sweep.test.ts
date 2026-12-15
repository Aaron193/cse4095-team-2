// Task P4-B1: the error handling sweep. Bad input to every route answers in the R5 error format
// ({ error: { code, message, details? } } with a known code), no response carries a stack
// trace, and every /api request is logged as one JSON line.
import type { Express } from 'express';
import type { Knex } from 'knex';
import { ERROR_CODES } from '@daily-delve/shared';
import request from 'supertest';
import type { Response } from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { createTestApp, createTestDb, fixedNow, registerUser, testConfig } from './helpers.ts';

let db: Knex;
let app: Express;
let cookie: string;

beforeEach(async () => {
  db = await createTestDb();
  app = createTestApp(db);
  ({ cookie } = await registerUser(app));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.destroy();
});

/** True for an R5 error body that leaks nothing from inside the server. */
function expectR5(res: Response, status: number): void {
  expect(res.status).toBe(status);
  expect(res.headers['content-type']).toMatch(/application\/json/);
  const { error } = res.body as { error?: { code?: unknown; message?: unknown } };
  expect(error, JSON.stringify(res.body)).toBeDefined();
  expect(ERROR_CODES).toContain(error!.code);
  expect(typeof error!.message).toBe('string');
  expect(Object.keys(res.body)).toEqual(['error']);
  expect(res.text).not.toMatch(/\bat \S+ \(|\.ts:\d+|node_modules|stack/i);
}

type Case = [
  name: string,
  send: () => request.Test,
  status: number,
  code: (typeof ERROR_CODES)[number],
];

const authed = (test: request.Test) => test.set('Cookie', cookie);

// One bad request per route in R5, plus the two ways a request can fail before any route.
const cases: Case[] = [
  [
    'POST /api/auth/register, empty body',
    () => request(app).post('/api/auth/register').send({}),
    400,
    'VALIDATION',
  ],
  [
    'POST /api/auth/login, wrong types',
    () => request(app).post('/api/auth/login').send({ username: 5, password: [] }),
    400,
    'VALIDATION',
  ],
  [
    'POST /api/auth/logout, no session',
    () => request(app).post('/api/auth/logout'),
    401,
    'UNAUTHENTICATED',
  ],
  ['GET /api/me, no session', () => request(app).get('/api/me'), 401, 'UNAUTHENTICATED'],
  [
    'GET /api/me/runs, bad paging',
    () => authed(request(app).get('/api/me/runs?limit=-3&offset=x')),
    400,
    'VALIDATION',
  ],
  [
    'PATCH /api/me, empty display name',
    () => authed(request(app).patch('/api/me').send({ displayName: '' })),
    400,
    'VALIDATION',
  ],
  [
    'DELETE /api/me, no password',
    () => authed(request(app).delete('/api/me').send({})),
    400,
    'VALIDATION',
  ],
  [
    'GET /api/leaderboard, bad date',
    () => request(app).get('/api/leaderboard?date=2026-13-45'),
    400,
    'VALIDATION',
  ],
  [
    'POST /api/runs, empty body',
    () => authed(request(app).post('/api/runs').send({})),
    400,
    'VALIDATION',
  ],
  [
    'POST /api/runs, no session',
    () => request(app).post('/api/runs').send({}),
    401,
    'UNAUTHENTICATED',
  ],
  [
    'DELETE /api/runs/:id, unknown id',
    () => authed(request(app).delete('/api/runs/not-a-run')),
    404,
    'NOT_FOUND',
  ],
  [
    'POST /api/runs, malformed JSON',
    () =>
      authed(
        request(app).post('/api/runs').set('Content-Type', 'application/json').send('{"date":'),
      ),
    400,
    'VALIDATION',
  ],
  ['GET /api/no-such-route', () => request(app).get('/api/no-such-route'), 404, 'NOT_FOUND'],
];

describe('every route answers bad input in the R5 error format (P4-B1)', () => {
  it.each(cases)('%s', async (_name, send, status, code) => {
    const res = await send();
    expectR5(res, status);
    expect(res.body.error.code).toBe(code);
  });

  it('GET /api/dungeons/today takes no input, so a stray query is ignored', async () => {
    const res = await request(app).get('/api/dungeons/today?date=nonsense');
    expect(res.status).toBe(200);
  });

  it('an unexpected failure is a plain 500 INTERNAL, with no stack trace or driver message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.destroy(); // every query now throws inside knex
    for (const send of [
      () => request(app).get('/api/dungeons/today'),
      () => request(app).get('/api/leaderboard'),
      () =>
        request(app).post('/api/auth/login').send({ username: 'someone', password: 'password1' }),
    ]) {
      const res = await send();
      expectR5(res, 500);
      expect(res.body).toEqual({ error: { code: 'INTERNAL', message: 'Internal server error' } });
    }
    db = await createTestDb(); // for afterEach
  });
});

describe('request logging (P4-B1)', () => {
  it('logs one JSON line per /api request: method, path without query, status, time', async () => {
    const lines: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => lines.push(line));
    const logged = createApp({ db, now: fixedNow, config: testConfig, logRequests: true });

    await request(logged).get('/api/leaderboard?date=2026-13-45');
    await request(logged).get('/api/health');

    const entries = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      event: 'request',
      method: 'GET',
      path: '/api/leaderboard',
      status: 400,
    });
    expect(entries[0]!.ms).toEqual(expect.any(Number));
    expect(entries[1]).toMatchObject({ path: '/api/health', status: 200 });
  });

  it('is off unless asked for, so tests stay quiet', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await request(app).get('/api/health');
    expect(log).not.toHaveBeenCalled();
  });
});
