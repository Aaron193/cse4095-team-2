// Task P2-B1: the POST /api/runs body schema.
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { Action, SubmitRunRequest } from '@daily-delve/shared';
import { errorHandler } from '../src/middleware/errors.ts';
import { validateBody } from '../src/middleware/validate.ts';
import { MAX_ACTIONS, submitRunBody } from '../src/routes/runs.ts';

function testApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.post('/api/runs', validateBody(submitRunBody), (req, res) => {
    res.json({ body: req.body });
  });
  app.use(errorHandler);
  return app;
}

/** Every R4 action shape at least once. */
const everyAction: Action[] = [
  { type: 'move', dir: 'N' },
  { type: 'move', dir: 'E' },
  { type: 'move', dir: 'S' },
  { type: 'move', dir: 'W' },
  { type: 'playCard', handIndex: 0, target: 1 },
  { type: 'playCard', handIndex: 2 },
  { type: 'endTurn' },
  { type: 'pickReward', choice: 2 },
  { type: 'pickReward', choice: null },
  { type: 'shrine', choice: 'heal' },
  { type: 'shrine', choice: 'remove', deckIndex: 4 },
  { type: 'buyCard', index: 2 },
  { type: 'buyCharm', index: 0 },
  { type: 'rerollShop' },
  { type: 'leaveShop' },
  { type: 'fuse', first: 0, second: 3 },
  { type: 'useCard', deckIndex: 4, dir: 'E' },
  { type: 'leaveForge' },
];

function validPayload(): SubmitRunRequest {
  return {
    date: '2026-11-17',
    official: true,
    engineVersion: '0.1.0',
    actions: structuredClone(everyAction),
    claimed: { outcome: 'won', nodesCleared: 12, score: 1500, turns: 40 },
  };
}

async function post(body: unknown) {
  return request(testApp())
    .post('/api/runs')
    .send(body as object);
}

function paths(res: request.Response): string[] {
  return res.body.error.details.fields.map((f: { path: string }) => f.path);
}

describe('submitRunBody', () => {
  it('accepts a valid payload with every action shape, unchanged', async () => {
    const body = validPayload();
    const res = await post(body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ body });
  });

  it('accepts exactly MAX_ACTIONS actions and an empty action list', async () => {
    const full = validPayload();
    full.actions = Array.from({ length: MAX_ACTIONS }, (): Action => ({ type: 'endTurn' }));
    expect((await post(full)).status).toBe(200);

    const empty = validPayload();
    empty.actions = [];
    expect((await post(empty)).status).toBe(200);
  });

  const malformed: [name: string, change: (body: Record<string, unknown>) => void, path: string][] =
    [
      [
        'more than MAX_ACTIONS actions',
        (b) => {
          b.actions = Array.from({ length: MAX_ACTIONS + 1 }, () => ({ type: 'endTurn' }));
        },
        'actions',
      ],
      [
        'an unknown action type',
        (b) => {
          (b.actions as unknown[])[3] = { type: 'teleport', x: 1, y: 1 };
        },
        'actions.3.type',
      ],
      [
        'a non-integer action field',
        (b) => {
          (b.actions as unknown[])[4] = { type: 'playCard', handIndex: 1.5 };
        },
        'actions.4.handIndex',
      ],
      [
        'an unknown key inside an action',
        (b) => {
          (b.actions as unknown[])[6] = { type: 'endTurn', skip: true };
        },
        'actions.6',
      ],
      [
        'an unknown top-level key (a client seed)',
        (b) => {
          b.seed = 'deadbeefdeadbeef';
        },
        '(body)',
      ],
      [
        'a claimed score that is not an integer',
        (b) => {
          (b.claimed as Record<string, unknown>).score = '1500';
        },
        'claimed.score',
      ],
      [
        'a missing claimed result',
        (b) => {
          delete b.claimed;
        },
        'claimed',
      ],
      [
        'a shrine removal without a deck index',
        (b) => {
          (b.actions as unknown[])[10] = { type: 'shrine', choice: 'remove' };
        },
        'actions.10.deckIndex',
      ],
      [
        'a purchase without a stock index (O1-B1)',
        (b) => {
          (b.actions as unknown[])[11] = { type: 'buyCard' };
        },
        'actions.11.index',
      ],
      [
        'a negative charm index (O1-B1)',
        (b) => {
          (b.actions as unknown[])[12] = { type: 'buyCharm', index: -1 };
        },
        'actions.12.index',
      ],
      [
        'a fusion without its second card (O2-B1)',
        (b) => {
          (b.actions as unknown[])[15] = { type: 'fuse', first: 0 };
        },
        'actions.15.second',
      ],
      [
        'a field card aimed diagonally (O6-A1)',
        (b) => {
          (b.actions as unknown[])[16] = { type: 'useCard', deckIndex: 4, dir: 'NE' };
        },
        'actions.16.dir',
      ],
      [
        'a bad move direction',
        (b) => {
          (b.actions as unknown[])[0] = { type: 'move', dir: 'NE' };
        },
        'actions.0.dir',
      ],
      [
        'a negative target',
        (b) => {
          (b.actions as unknown[])[4] = { type: 'playCard', handIndex: 0, target: -1 };
        },
        'actions.4.target',
      ],
      [
        'a date that is not YYYY-MM-DD',
        (b) => {
          b.date = '11/17/2026';
        },
        'date',
      ],
      [
        'a date that is not on the calendar',
        (b) => {
          b.date = '2026-02-30';
        },
        'date',
      ],
      [
        'a non-boolean official flag',
        (b) => {
          b.official = 'yes';
        },
        'official',
      ],
    ];

  it.each(malformed)('returns 400 VALIDATION for %s', async (_name, change, path) => {
    const body = validPayload() as unknown as Record<string, unknown>;
    change(body);
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
    expect(paths(res)).toContain(path);
  });
});
