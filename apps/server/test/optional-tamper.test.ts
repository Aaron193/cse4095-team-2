// Tasks O1-B1 and O2-B1: runs that visit a merchant or a forge, through the API. Bot runs through a merchant verify
// (golden-api.test.ts posts every fixture, and many visit one; this file checks that at least
// one buys something), and two tampered runs are rejected: buying without enough gold, and
// buying a charm that is not in stock.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import type { Knex } from 'knex';
import { simulate } from '@daily-delve/shared';
import type { Action, RunResult, SubmitRunRequest } from '@daily-delve/shared';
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
  .map((name) => JSON.parse(readFileSync(path.join(DIR, name), 'utf8')) as ReplayFixture);

const TODAY = '2026-11-12'; // FIXED_NOW's date

/** A bot run that buys something at a merchant. */
const BUYER = FIXTURES.find((f) =>
  f.actions.some((a) => a.type === 'buyCard' || a.type === 'buyCharm'),
);

/**
 * A merchant visit where, just before leaving, an unsold card costs more than the gold held:
 * the fixture, the index of that leaveShop, and the card's stock index.
 */
function unaffordableVisit(): { fixture: ReplayFixture; at: number; index: number } {
  for (const fixture of FIXTURES) {
    for (let at = 0; at < fixture.actions.length; at++) {
      if (fixture.actions[at]!.type !== 'leaveShop') continue;
      const sim = simulate(fixture.seed, fixture.actions.slice(0, at));
      if (!sim.ok || !sim.state.shop) continue;
      const { gold, shop } = sim.state;
      const index = shop.cards.findIndex((c) => !c.sold && c.price > gold);
      if (index >= 0) return { fixture, at, index };
    }
  }
  throw new Error('no fixture leaves a merchant with an unaffordable card');
}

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

async function submit(fixture: ReplayFixture, actions: Action[]) {
  await db('daily_dungeons').insert({
    date: TODAY,
    seed: fixture.seed,
    created_at: `${TODAY}T00:00:00.000Z`,
  });
  const body: SubmitRunRequest = {
    date: TODAY,
    official: true,
    engineVersion: fixture.engineVersion,
    actions,
    claimed: { ...fixture.expected.result },
  };
  return request(app).post('/api/runs').set('Cookie', cookie).send(body);
}

async function verifiedRows(): Promise<number> {
  const rows = await db<RunRow>('runs').select('verified');
  return rows.filter((row) => Boolean(row.verified)).length;
}

describe('shop runs through the API', () => {
  it('verifies a bot run that buys at a merchant', async () => {
    expect(BUYER).toBeDefined();
    const res = await submit(BUYER!, BUYER!.actions);
    expect(res.status).toBe(201);
    expect(res.body.run).toMatchObject({ verified: true, ...BUYER!.expected.result });
  });

  it('rejects buying a card without enough gold', async () => {
    const { fixture, at, index } = unaffordableVisit();
    const actions = fixture.actions.slice();
    actions.splice(at, 0, { type: 'buyCard', index });
    const res = await submit(fixture, actions);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('RUN_REJECTED');
    expect(res.body.error.details).toMatchObject({ reason: 'ILLEGAL_ACTION', atIndex: at });
    expect(await verifiedRows()).toBe(0);
  });

  it('rejects buying a charm that is not in stock', async () => {
    const fixture = BUYER!;
    const at = fixture.actions.findIndex((a) => a.type === 'leaveShop');
    const actions = fixture.actions.slice();
    actions.splice(at, 0, { type: 'buyCharm', index: 7 });
    const res = await submit(fixture, actions);
    expect(res.status).toBe(422);
    expect(res.body.error.details).toMatchObject({ reason: 'ILLEGAL_ACTION', atIndex: at });
    expect(await verifiedRows()).toBe(0);
  });
});

describe('forge runs through the API (O2-B1)', () => {
  const FUSER = FIXTURES.find((f) => f.actions.some((a) => a.type === 'fuse'));

  it('verifies a bot run with a fusion', async () => {
    expect(FUSER).toBeDefined();
    const res = await submit(FUSER!, FUSER!.actions);
    expect(res.status).toBe(201);
    expect(res.body.run).toMatchObject({ verified: true, ...FUSER!.expected.result });
  });

  it('rejects fusing a card that is not in the deck', async () => {
    const fixture = FUSER!;
    const at = fixture.actions.findIndex((a) => a.type === 'fuse');
    const actions = fixture.actions.slice();
    actions[at] = { type: 'fuse', first: 0, second: 99 };
    const res = await submit(fixture, actions);
    expect(res.status).toBe(422);
    expect(res.body.error.details).toMatchObject({ reason: 'ILLEGAL_ACTION', atIndex: at });
    expect(await verifiedRows()).toBe(0);
  });
});
