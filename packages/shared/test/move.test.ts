// Task P2-A3: starting a run and walking the dungeon one tile at a time.
import { createRun, generateDungeon, legalActions } from '@daily-delve/shared';
import type { Action, Dungeon, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { PLAYER_MAX_HP } from '../src/engine/content/balance.ts';
import { STARTER_DECK } from '../src/engine/content/cards.ts';
import { applyActionWith, legalActionsWith } from '../src/engine/run.ts';
import { act, deepFreeze, makeRun, TEST_DEFS } from './support.ts';

/**
 *   x 012345678
 * y0  #########
 * y1  #@..R..s#     start (1,1), bars (Poison gate) at (4,1), shrine n0 at (7,1)
 * y2  #.#.#.#.#
 * y3  #.f..e.b#     fight n1 at (2,3), elite n2 at (5,3), boss n3 at (7,3)
 * y4  #########
 */
function walkDungeon(): Dungeon {
  return {
    seed: 'walk',
    width: 9,
    height: 5,
    tiles: ['#########', '#...R...#', '#.#.#.#.#', '#.......#', '#########'],
    start: { x: 1, y: 1 },
    nodes: [
      { id: 'n0', x: 7, y: 1, type: 'shrine' },
      { id: 'n1', x: 2, y: 3, type: 'fight' },
      { id: 'n2', x: 5, y: 3, type: 'elite' },
      { id: 'n3', x: 7, y: 3, type: 'boss' },
    ],
    encounters: { n1: ['dummy'], n2: ['brute'], n3: ['pacifist'] },
    rewards: { n1: ['strike', 'guard', 'insight'], n2: ['heavy', 'guard', 'insight'] },
    crates: [],
    roamers: [],
  };
}

function walker(overrides: Partial<RunState> = {}): RunState {
  return makeRun({ dungeon: walkDungeon(), pos: { x: 1, y: 1 }, ...overrides });
}

const go = (dir: 'N' | 'E' | 'S' | 'W'): Action => ({ type: 'move', dir });

function refused(state: RunState, action: Action) {
  const frozen = deepFreeze(state);
  const result = applyActionWith(frozen, action, TEST_DEFS);
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe('ILLEGAL_ACTION');
}

describe('createRun', () => {
  it('starts on the start tile of the seed dungeon, at full HP with the starter deck', () => {
    const run = createRun('2026-11-20');
    expect(run.phase).toBe('map');
    expect(run.outcome).toBeNull();
    expect(run.dungeon).toEqual(generateDungeon('2026-11-20'));
    expect(run.pos).toEqual(run.dungeon.start);
    expect(run.hp).toBe(PLAYER_MAX_HP);
    expect(run.maxHp).toBe(PLAYER_MAX_HP);
    expect(run.deck).toEqual([...STARTER_DECK]);
    expect(run.cleared).toEqual([]);
    expect(run.openedGates).toEqual([]);
    expect(run.nodesCleared).toBe(0);
    expect(run.combat).toBeNull();
    expect(run.stats).toEqual({ turns: 0, comboTriggers: 0, steps: 0 });
  });

  it('gives a deep-equal run for the same seed, and lists at least one move', () => {
    expect(createRun('abc')).toEqual(createRun('abc'));
    expect(legalActions(createRun('abc')).length).toBeGreaterThan(0);
  });
});

describe('move', () => {
  it('steps one tile and counts the step', () => {
    let state = act(walker(), go('E'));
    expect(state.pos).toEqual({ x: 2, y: 1 });
    expect(state.phase).toBe('map');
    expect(state.stats.steps).toBe(1);
    state = act(state, go('W'));
    state = act(state, go('S'));
    expect(state.pos).toEqual({ x: 1, y: 2 });
    expect(state.stats.steps).toBe(3);
  });

  it('refuses a wall, a closed gate, an unknown direction, and the edge of the grid', () => {
    refused(walker(), go('N'));
    refused(walker(), go('W'));
    refused(walker({ pos: { x: 3, y: 1 } }), go('E')); // Poison bars; the deck has 2 Poison cards
    refused(walker(), { type: 'move', dir: 'NE' } as unknown as Action);
    const open: Dungeon = { ...walkDungeon(), width: 3, height: 1, tiles: ['...'] };
    refused(makeRun({ dungeon: open, pos: { x: 0, y: 0 } }), go('W'));
    refused(makeRun({ dungeon: open, pos: { x: 2, y: 0 } }), go('E'));
    refused(makeRun({ dungeon: open, pos: { x: 1, y: 0 } }), go('N'));
  });

  it('leaves the state and step count alone when refused', () => {
    const state = walker();
    const result = applyActionWith(deepFreeze(state), go('N'), TEST_DEFS);
    expect(result.ok).toBe(false);
    expect(state.stats.steps).toBe(0);
    expect(state.pos).toEqual({ x: 1, y: 1 });
  });

  it('is refused outside the map phase', () => {
    refused(walker({ phase: 'shrine' }), go('E'));
    refused(walker({ phase: 'reward', rewardOffers: ['strike'] }), go('E'));
  });

  it('starts the fight on an uncleared fight site', () => {
    const state = act(walker({ pos: { x: 1, y: 3 } }), go('E'));
    expect(state.phase).toBe('combat');
    expect(state.combat?.nodeId).toBe('n1');
    expect(state.combat?.enemies.map((e) => e.defId)).toEqual(['dummy']);
    expect(state.combat?.turn).toBe(1);
    expect(state.pos).toEqual({ x: 2, y: 3 });
  });

  it('starts the elite and the boss fights on their sites', () => {
    const elite = act(walker({ pos: { x: 4, y: 3 } }), go('E'));
    expect(elite.phase).toBe('combat');
    expect(elite.combat?.nodeId).toBe('n2');
    const boss = act(walker({ pos: { x: 7, y: 2 } }), go('S'));
    expect(boss.phase).toBe('combat');
    expect(boss.combat?.nodeId).toBe('n3');
  });

  it('opens the shrine on an uncleared shrine site', () => {
    const state = act(walker({ pos: { x: 7, y: 2 } }), go('N'));
    expect(state.phase).toBe('shrine');
    expect(state.combat).toBeNull();
    expect(state.pos).toEqual({ x: 7, y: 1 });
  });

  it('treats a cleared site as plain floor', () => {
    const fightDone = act(walker({ pos: { x: 1, y: 3 }, cleared: ['n1'] }), go('E'));
    expect(fightDone.phase).toBe('map');
    expect(fightDone.combat).toBeNull();
    const shrineDone = act(walker({ pos: { x: 7, y: 2 }, cleared: ['n0'] }), go('N'));
    expect(shrineDone.phase).toBe('map');
  });
});

describe('legalActions on the map', () => {
  it('lists each open direction in N, E, S, W order', () => {
    expect(legalActionsWith(deepFreeze(walker()), TEST_DEFS)).toEqual([go('E'), go('S')]);
    expect(legalActionsWith(deepFreeze(walker({ pos: { x: 3, y: 3 } })), TEST_DEFS)).toEqual([
      go('N'),
      go('E'),
      go('W'),
    ]);
  });

  it('lists exactly the moves applyAction accepts', () => {
    for (let y = 1; y <= 3; y++) {
      for (let x = 1; x <= 7; x++) {
        const state = walker({ pos: { x, y } });
        if (walkDungeon().tiles[y]![x] !== '.') continue;
        const listed = legalActionsWith(deepFreeze(state), TEST_DEFS);
        for (const dir of ['N', 'E', 'S', 'W'] as const) {
          const ok = applyActionWith(state, go(dir), TEST_DEFS).ok;
          expect(listed.some((a) => a.type === 'move' && a.dir === dir)).toBe(ok);
        }
      }
    }
  });
});
