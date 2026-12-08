// Task O6-A2: dungeon hazards (spike trap, gas vent, pit, crate) and roaming enemies (slime,
// bat). Rule tests run on small hand-drawn dungeons with the test content; the placement tests
// run on generated dungeons.
import { applyAction, createRun, generateDungeon, legalActions } from '@daily-delve/shared';
import type { Action, Dungeon, MapNode, Roamer, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import {
  ROAMER_ENEMIES,
  ROAMER_MIN_DISTANCE,
  SPIKE_DAMAGE,
  VENT_DAMAGE,
} from '../src/engine/content/hazards.ts';
import { flood } from '../src/engine/hazards.ts';
import { applyActionWith, legalActionsWith } from '../src/engine/run.ts';
import { gateTag } from '../src/engine/tiles.ts';
import { act, combatOf, deepFreeze, makeRun, playId, TEST_DEFS } from './support.ts';

/**
 * A dungeon drawn as rows. '@' is the start, 'C' a crate, 's' a shrine site, 'S' a slime,
 * 'b' a bat flying east; each of those stands on floor. Other characters are tiles.
 */
function draw(rows: string[]): { dungeon: Dungeon; start: { x: number; y: number } } {
  const nodes: MapNode[] = [];
  const crates: number[] = [];
  const roamers: Roamer[] = [];
  let start = { x: 0, y: 0 };
  const width = rows[0]!.length;
  const tiles = rows.map((row, y) =>
    [...row]
      .map((ch, x) => {
        if (ch === '@') start = { x, y };
        else if (ch === 'C') crates.push(y * width + x);
        else if (ch === 's') nodes.push({ id: `n${nodes.length}`, x, y, type: 'shrine' });
        else if (ch === 'S' || ch === 'b') {
          const kind = ch === 'S' ? 'slime' : 'bat';
          roamers.push({ id: `r${roamers.length}`, kind, x, y, dir: 'E' });
        } else return ch;
        return '.';
      })
      .join(''),
  );
  const encounters: Record<string, string[]> = {};
  for (const r of roamers) encounters[r.id] = ['dummy'];
  const dungeon: Dungeon = {
    seed: 'hazards',
    width,
    height: rows.length,
    tiles,
    start,
    nodes,
    encounters,
    rewards: {},
    crates,
    roamers,
  };
  return { dungeon, start };
}

function runOn(rows: string[], overrides: Partial<RunState> = {}): RunState {
  const { dungeon, start } = draw(rows);
  return makeRun({
    dungeon,
    pos: start,
    field: {
      uses: {},
      clock: 0,
      crates: dungeon.crates.slice(),
      filled: [],
      roamers: dungeon.roamers.map((r) => ({ ...r })),
    },
    ...overrides,
  });
}

const go = (dir: 'N' | 'E' | 'S' | 'W'): Action => ({ type: 'move', dir });

function refusal(state: RunState, action: Action): string {
  const result = applyActionWith(deepFreeze(state), action, TEST_DEFS);
  if (result.ok) throw new Error(`expected ${JSON.stringify(action)} to be refused`);
  expect(result.error.code).toBe('ILLEGAL_ACTION');
  return result.error.message;
}

function withClock(state: RunState, clock: number): RunState {
  return { ...state, field: { ...state.field, clock } };
}

describe('the map clock', () => {
  it('ticks once per accepted move and not for a refused one', () => {
    const state = runOn(['#####', '#@..#', '#####']);
    const moved = act(state, go('E'));
    expect(moved.field.clock).toBe(1);
    expect(act(moved, go('E')).field.clock).toBe(2);
    refusal(state, go('N'));
  });
});

describe('spike trap', () => {
  const rows = ['######', '#@^..#', '######'];

  it('can be walked over, and hurts while it is up', () => {
    // The clock reaches 1 on the step: spikes are up on ticks 0 and 1 of every 4.
    const stepped = act(runOn(rows), go('E'));
    expect(stepped.pos).toEqual({ x: 2, y: 1 });
    expect(stepped.hp).toBe(60 - SPIKE_DAMAGE);
  });

  it('does not hurt while it is down', () => {
    const stepped = act(withClock(runOn(rows), 1), go('E'));
    expect(stepped.field.clock).toBe(2);
    expect(stepped.hp).toBe(60);
  });

  it('never takes the player below 1 HP', () => {
    expect(act(runOn(rows, { hp: 2 }), go('E')).hp).toBe(1);
    expect(act(runOn(rows, { hp: 1 }), go('E')).hp).toBe(1);
  });
});

describe('gas vent', () => {
  const rows = ['######', '#@..V#', '#....#', '######'];

  it('is in the way', () => {
    const beside = runOn(rows, { pos: { x: 3, y: 1 } });
    expect(refusal(beside, go('E'))).toMatch(/gas vent/);
    expect(legalActionsWith(beside, TEST_DEFS)).not.toContainEqual(go('E'));
  });

  it('hurts the eight tiles around it while it puffs, diagonals included', () => {
    // From (2, 2) east to (3, 2), diagonal to the vent at (4, 1). Tick 1 is a puff.
    const state = runOn(rows, { pos: { x: 2, y: 2 } });
    expect(act(state, go('E')).hp).toBe(60 - VENT_DAMAGE);
    // Ticks 3 to 5 of every 6 are quiet.
    expect(act(withClock(state, 3), go('E')).hp).toBe(60);
    // Two tiles away it never hurts.
    expect(act(runOn(rows), go('E')).hp).toBe(60);
  });
});

describe('pit and crate', () => {
  const rows = ['#######', '#@CP.s#', '#######'];

  it('a pit is in the way until a crate fills it', () => {
    const state = runOn(['#####', '#@P.#', '#####']);
    expect(refusal(state, go('E'))).toMatch(/pit/);
  });

  it('pushing a crate into a pit fills it, and the pit is floor after', () => {
    const pushed = act(runOn(rows), go('E'));
    expect(pushed.pos).toEqual({ x: 2, y: 1 });
    expect(pushed.field.crates).toEqual([]);
    expect(pushed.field.filled).toEqual([10]);
    const over = act(pushed, go('E'));
    expect(over.pos).toEqual({ x: 3, y: 1 });
    // The dungeon itself is never written.
    expect(pushed.dungeon.tiles[1]).toBe('#..P..#');
  });

  it('a crate slides onto floor', () => {
    const pushed = act(runOn(['######', '#@C..#', '######']), go('E'));
    expect(pushed.field.crates).toEqual([9]);
    expect(pushed.pos).toEqual({ x: 2, y: 1 });
  });

  it('will not budge into a wall, another crate, or a site', () => {
    expect(refusal(runOn(['####', '#@C#', '####']), go('E'))).toMatch(/will not budge/);
    expect(refusal(runOn(['######', '#@CC.#', '######']), go('E'))).toMatch(/will not budge/);
    expect(refusal(runOn(['#####', '#@Cs#', '#####']), go('E'))).toMatch(/will not budge/);
  });

  it('will not budge where it would cut the player off from a site', () => {
    // The shrine at (5, 1) is reachable around the loop; a crate pushed to (4, 1) would seal it.
    const state = runOn(['#######', '##@C.s#', '##.#.##', '##...##', '#######']);
    expect(refusal(state, go('E'))).toMatch(/will not budge/);
    expect(legalActionsWith(state, TEST_DEFS)).not.toContainEqual(go('E'));
  });
});

describe('slime', () => {
  it('moves toward a player within sight on every other tick', () => {
    const state = runOn(['#########', '#@.....S#', '#########']);
    const first = act(state, go('E')); // clock 1: the slime rests
    expect(first.field.roamers[0]).toMatchObject({ x: 7, y: 1 });
    const second = act(first, go('E')); // clock 2: four steps away, it moves
    expect(second.field.roamers[0]).toMatchObject({ x: 6, y: 1 });
  });

  it('stays put when the player is out of sight', () => {
    const state = withClock(runOn(['###########', '#@.......S#', '###########']), 1);
    expect(act(state, go('E')).field.roamers[0]).toMatchObject({ x: 9, y: 1 });
  });

  it('starts a fight when it reaches the player, and is gone once beaten', () => {
    // The player steps east to (2, 1); on tick 2 the slime below steps up onto them.
    const state = withClock(runOn(['####', '#@.#', '#.S#', '####']), 1);
    const fighting = act(state, go('E'));
    expect(fighting.phase).toBe('combat');
    expect(combatOf(fighting).nodeId).toBe('r0');
    expect(fighting.field.roamers[0]).toMatchObject({ x: 2, y: 1 });

    const ready = structuredClone(fighting);
    combatOf(ready).hand = ['strike'];
    combatOf(ready).energy = 3;
    combatOf(ready).enemies[0]!.hp = 1;
    const won = playId(ready, 'strike', 0);
    expect(won.phase).toBe('map');
    expect(won.field.roamers).toEqual([]);
    expect(won.cleared).toEqual([]);
    expect(won.nodesCleared).toBe(0);
    expect(won.gold).toBe(0);
    expect(won.rewardOffers).toBeNull();
  });
});

describe('bat', () => {
  it('flies one tile a tick, over pits, and turns back at a wall', () => {
    // The bat starts at (2, 1) flying east; the player paces the row below.
    let state = runOn(['#######', '#.bP.##', '#@....#', '#######']);
    const path: number[] = [];
    for (const dir of ['E', 'W', 'E', 'W'] as const) {
      state = act(state, go(dir));
      path.push(state.field.roamers[0]!.x);
    }
    expect(path).toEqual([3, 4, 3, 2]);
    expect(state.field.roamers[0]!.dir).toBe('W');
  });

  it('starts a fight when the player walks into it', () => {
    const state = runOn(['######', '#@b..#', '######']);
    const fighting = act(state, go('E'));
    expect(fighting.phase).toBe('combat');
    expect(combatOf(fighting).nodeId).toBe('r0');
    expect(fighting.field.clock).toBe(0);
  });
});

describe('placement (generated dungeons)', () => {
  const SEEDS = Array.from({ length: 100 }, (_, i) => `hazard-seed-${i}`);

  it('places each hazard and both kinds of roamer, the same way for the same seed', () => {
    const totals = { '^': 0, V: 0, P: 0, crates: 0, slime: 0, bat: 0 };
    for (const seed of SEEDS) {
      const dungeon = generateDungeon(seed);
      for (const row of dungeon.tiles) {
        for (const tile of row) if (tile === '^' || tile === 'V' || tile === 'P') totals[tile]++;
      }
      totals.crates += dungeon.crates.length;
      for (const r of dungeon.roamers) totals[r.kind]++;
    }
    for (const count of Object.values(totals)) expect(count).toBeGreaterThanOrEqual(100);
    expect(generateDungeon(SEEDS[0]!)).toEqual(generateDungeon(SEEDS[0]!));
  });

  it('never seals a site, and keeps a gate-free way to the boss', () => {
    for (const seed of SEEDS) {
      const { width, height, tiles, start, nodes, crates } = generateDungeon(seed);
      const open = (gates: boolean) => (x: number, y: number) => {
        const tile = tiles[y]![x]!;
        if ('#VP'.includes(tile) || crates.includes(y * width + x)) return false;
        return gates || gateTag(tile) === null;
      };
      const all = flood(width, height, start, open(true));
      for (const n of nodes) expect(all.has(n.y * width + n.x)).toBe(true);
      const boss = nodes.find((n) => n.type === 'boss')!;
      expect(flood(width, height, start, open(false)).has(boss.y * width + boss.x)).toBe(true);
    }
  });

  it('starts roamers away from the start, each fighting as its own enemy', () => {
    for (const seed of SEEDS) {
      const run = createRun(seed);
      const { start, roamers, encounters } = run.dungeon;
      for (const r of roamers) {
        expect(Math.abs(r.x - start.x) + Math.abs(r.y - start.y)).toBeGreaterThanOrEqual(
          ROAMER_MIN_DISTANCE,
        );
        expect(encounters[r.id]).toEqual([ROAMER_ENEMIES[r.kind]]);
      }
      expect(run.field.roamers).toEqual(roamers);
      expect(run.field.crates).toEqual(run.dungeon.crates);
    }
  });

  it('lists only accepted moves among the legal actions', () => {
    for (const seed of SEEDS.slice(0, 20)) {
      const run = createRun(seed);
      for (const action of legalActions(run)) {
        expect(applyAction(run, action).ok).toBe(true);
      }
    }
  });
});
