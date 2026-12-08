// Task O4-B1: each new day asks a model for a dungeon name and theme line, checks the answer
// against a strict schema, and falls back to a fixed name on any failure. Flavor never reaches
// the engine: the seed and verification are the same with or without it.
import type Anthropic from '@anthropic-ai/sdk';
import type { Express } from 'express';
import type { Knex } from 'knex';
import { ENGINE_VERSION, FALLBACK_FLAVOR, summarize } from '@daily-delve/shared';
import type { SubmitRunRequest } from '@daily-delve/shared';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DailyDungeonRow } from '../src/db/rows.ts';
import { dailySeed } from '../src/services/dungeons.ts';
import { claudeFlavorSource, makeFlavor, readFlavor } from '../src/services/flavor.ts';
import type { FlavorSource } from '../src/services/flavor.ts';
import { createTestApp, createTestDb, FIXED_NOW, registerUser, testConfig } from './helpers.ts';
import { playDay } from './playRun.ts';

const TODAY = '2026-11-12'; // FIXED_NOW's date
const GOOD = { name: 'The Sunken Forge', theme: 'Steam hisses where the river met the fire.' };

let db: Knex;
let warn: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  db = await createTestDb();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(async () => {
  warn.mockRestore();
  await db.destroy();
});

const today = (app: Express) => request(app).get('/api/dungeons/today');

describe('a valid answer', () => {
  it('is stored with the day and served by today and the leaderboard', async () => {
    const source = vi.fn<FlavorSource>(async () => GOOD);
    const app = createTestApp(db, { flavor: source });
    expect((await today(app)).body.flavor).toEqual(GOOD);
    expect((await request(app).get('/api/leaderboard')).body.flavor).toEqual(GOOD);
    const row = await db<DailyDungeonRow>('daily_dungeons').where({ date: TODAY }).first();
    expect(JSON.parse(row!.flavor!)).toEqual(GOOD);
  });

  it('is asked for once per day, with the date and never the seed', async () => {
    const source = vi.fn<FlavorSource>(async () => GOOD);
    const app = createTestApp(db, { flavor: source });
    await today(app);
    await today(app);
    expect(source).toHaveBeenCalledExactlyOnceWith(TODAY);
    const seed = dailySeed(TODAY, testConfig.seedSecret);
    expect(JSON.stringify(source.mock.calls)).not.toContain(seed);
  });

  it('is trimmed', async () => {
    const flavor = await makeFlavor(
      async () => ({ name: '  The Sunken Forge ', theme: GOOD.theme }),
      TODAY,
      FIXED_NOW,
    );
    expect(flavor).toEqual(GOOD);
  });
});

describe('the fallback', () => {
  const bad: [string, unknown][] = [
    ['an extra field', { ...GOOD, seed: 'x' }],
    ['a missing field', { name: GOOD.name }],
    ['a name too long', { ...GOOD, name: 'x'.repeat(41) }],
    ['a theme too short', { ...GOOD, theme: 'Dark.' }],
    ['markup', { ...GOOD, name: '<b>Forge</b>' }],
    ['two lines', { ...GOOD, theme: 'Steam hisses.\nThe river burns.' }],
    ['a number', { ...GOOD, name: 7 }],
    ['not an object', 'The Sunken Forge'],
    ['null', null],
  ];

  it.each(bad)('replaces an answer with %s', async (_, answer) => {
    expect(await makeFlavor(async () => answer, TODAY, FIXED_NOW)).toEqual(FALLBACK_FLAVOR);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"event":"flavor_fallback"'));
  });

  it('replaces an error and a timeout', async () => {
    const failing: FlavorSource = async () => {
      throw new Error('overloaded');
    };
    expect(await makeFlavor(failing, TODAY, FIXED_NOW)).toEqual(FALLBACK_FLAVOR);
    const never: FlavorSource = () => new Promise(() => {});
    expect(await makeFlavor(never, TODAY, FIXED_NOW, 10)).toEqual(FALLBACK_FLAVOR);
  });

  it('is used when no model is configured, and served for that day', async () => {
    expect(await makeFlavor(null, TODAY, FIXED_NOW)).toEqual(FALLBACK_FLAVOR);
    const app = createTestApp(db);
    expect((await today(app)).body.flavor).toEqual(FALLBACK_FLAVOR);
  });

  it('is served for a day stored without flavor, or with a stored value that no longer fits', () => {
    expect(readFlavor(null)).toEqual(FALLBACK_FLAVOR);
    expect(readFlavor('{"name":"x"}')).toEqual(FALLBACK_FLAVOR);
    expect(readFlavor('not json')).toEqual(FALLBACK_FLAVOR);
    expect(readFlavor(JSON.stringify(GOOD))).toEqual(GOOD);
  });

  it('is served by the leaderboard for a day that was never created', async () => {
    const app = createTestApp(db);
    const board = await request(app).get('/api/leaderboard?date=2026-11-11');
    expect(board.body.flavor).toEqual(FALLBACK_FLAVOR);
    expect(await db('daily_dungeons')).toEqual([]);
  });
});

describe('Claude as the source', () => {
  function fakeClient(response: object): Anthropic {
    return { messages: { parse: vi.fn(async () => response) } } as unknown as Anthropic;
  }

  it('returns the parsed answer', async () => {
    const source = claudeFlavorSource(fakeClient({ stop_reason: 'end_turn', parsed_output: GOOD }));
    expect(await makeFlavor(source, TODAY, FIXED_NOW)).toEqual(GOOD);
  });

  it('falls back on a refusal', async () => {
    const source = claudeFlavorSource(fakeClient({ stop_reason: 'refusal', parsed_output: null }));
    expect(await makeFlavor(source, TODAY, FIXED_NOW)).toEqual(FALLBACK_FLAVOR);
  });
});

describe('the engine is unaffected', () => {
  it('gives the same seed and modifiers with or without flavor', async () => {
    const plain = (await today(createTestApp(db))).body;
    const other = await createTestDb();
    try {
      const flavored = (await today(createTestApp(other, { flavor: async () => GOOD }))).body;
      expect(flavored.seed).toBe(plain.seed);
      expect(flavored.modifiers).toEqual(plain.modifiers);
    } finally {
      await other.destroy();
    }
  });

  it('verifies the same run to the same result with flavor', async () => {
    const app = createTestApp(db, { flavor: async () => GOOD });
    const { cookie } = await registerUser(app);
    const run = playDay(TODAY);
    const body: SubmitRunRequest = {
      date: TODAY,
      official: true,
      engineVersion: ENGINE_VERSION,
      actions: run.actions,
      claimed: summarize(run.final),
    };
    const res = await request(app).post('/api/runs').set('Cookie', cookie).send(body);
    expect(res.status).toBe(201);
    expect(res.body.run).toMatchObject({ verified: true, ...summarize(run.final) });
  });
});
