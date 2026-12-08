// Task O6-A3: the solver gate. CI runs the script itself over 200 seeds
// (`npm run solve -w packages/shared`); these tests check the solver on a sample of those seeds
// and on dungeons built to fail.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateDungeon } from '@daily-delve/shared';
import type { Dungeon } from '@daily-delve/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dailyShapedSeeds, main, solve } from '../scripts/solver.ts';

const SEALED = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../fixtures/solver/sealed-dungeon.json',
);

/** A hand-drawn dungeon: '@' start, 'b' the boss, 'C' a crate; everything else is a tile. */
function draw(rows: string[]): Dungeon {
  const width = rows[0]!.length;
  let start = { x: 0, y: 0 };
  let boss = { x: 0, y: 0 };
  const crates: number[] = [];
  const tiles = rows.map((row, y) =>
    [...row]
      .map((ch, x) => {
        if (ch === '@') start = { x, y };
        else if (ch === 'b') boss = { x, y };
        else if (ch === 'C') crates.push(y * width + x);
        else return ch;
        return '.';
      })
      .join(''),
  );
  return {
    seed: 'drawn',
    width,
    height: rows.length,
    tiles,
    start,
    nodes: [{ id: 'n0', ...boss, type: 'boss' }],
    encounters: { n0: ['gel-slime'] },
    rewards: {},
    crates,
    roamers: [],
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('solver', () => {
  it('finds two routes in each of the first 20 daily-shaped seeds', () => {
    for (const seed of dailyShapedSeeds(20)) {
      const report = solve(generateDungeon(seed));
      expect(report, seed).toMatchObject({ winnable: true, routes: 2, problem: null });
      expect(report.route.length).toBeGreaterThan(1);
    }
  });

  it('makes 200 different seeds', () => {
    expect(new Set(dailyShapedSeeds()).size).toBe(200);
  });

  it('fails the sealed dungeon fixture, and the script exits 1 for it', () => {
    const sealed = JSON.parse(readFileSync(SEALED, 'utf8')) as Dungeon;
    expect(solve(sealed)).toMatchObject({
      winnable: false,
      routes: 0,
      problem: 'no gate-free route reaches the boss',
    });
    // The same dungeon before it was sealed passes.
    expect(solve(generateDungeon(sealed.seed)).problem).toBeNull();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(main([SEALED])).toBe(1);
  });

  it('fails a dungeon with only one route', () => {
    const report = solve(draw(['#######', '#@...b#', '#######']));
    expect(report).toMatchObject({ winnable: true, routes: 1 });
    expect(report.problem).toBe('only one route reaches the boss');
  });

  it('counts a gate only on the second route', () => {
    // The only way through is a gate, so there is no gate-free route.
    expect(solve(draw(['#######', '#@.B.b#', '#######'])).winnable).toBe(false);
  });

  it('walks over spikes, but not through vents or unfilled pits', () => {
    expect(solve(draw(['#######', '#@.^.b#', '#######'])).winnable).toBe(true);
    expect(solve(draw(['#######', '#@.V.b#', '#######'])).winnable).toBe(false);
    expect(solve(draw(['#######', '#@.P.b#', '#######'])).winnable).toBe(false);
  });

  it('pushes a crate into a pit when that is the only way on', () => {
    expect(solve(draw(['########', '#@CP..b#', '########'])).winnable).toBe(true);
    // A crate with another crate behind it will not budge, so the way stays shut.
    expect(solve(draw(['#######', '#@CC.b#', '#######'])).winnable).toBe(false);
  });
});
