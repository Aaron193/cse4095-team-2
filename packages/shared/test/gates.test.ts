// Task P2-A11: gates open for a deck holding GATE_TAG_CARDS cards of their tag (R3, decision 9).
import type { Action, Dungeon, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { GATE_TAG_CARDS } from '../src/engine/content/balance.ts';
import { applyActionWith, legalActionsWith } from '../src/engine/run.ts';
import { act, deepFreeze, makeRun, TEST_DEFS } from './support.ts';

/** A corridor with one gate at (2, 1): start (1, 1), then the gate, then floor and a shrine. */
function gateDungeon(gate: string): Dungeon {
  return {
    seed: 'gates',
    width: 6,
    height: 3,
    tiles: ['######', `#.${gate}..#`, '######'],
    start: { x: 1, y: 1 },
    nodes: [{ id: 'n0', x: 4, y: 1, type: 'shrine' }],
    encounters: {},
    rewards: {},
    crates: [],
    roamers: [],
  };
}

const GATE_INDEX = 1 * 6 + 2;
const east: Action = { type: 'move', dir: 'E' };
const west: Action = { type: 'move', dir: 'W' };

/** Test cards with exactly one tag each. */
const ONE_TAG = { Fire: 'strike', Frost: 'guard', Poison: 'insight' } as const;

function run(gate: string, deck: string[]): RunState {
  return makeRun({ dungeon: gateDungeon(gate), pos: { x: 1, y: 1 }, deck });
}

/** `count` cards of `tag`, padded to ten with cards of a different tag. */
function deckWith(tag: keyof typeof ONE_TAG, count: number): string[] {
  const other = tag === 'Fire' ? 'twinStrike' : 'strike';
  return [...Array<string>(count).fill(ONE_TAG[tag]), ...Array<string>(10 - count).fill(other)];
}

describe('gates', () => {
  it.each([
    ['B', 'Fire'],
    ['~', 'Frost'],
    ['R', 'Poison'],
  ] as const)('%s is refused with one card too few %s cards', (gate, tag) => {
    const state = run(gate, deckWith(tag, GATE_TAG_CARDS - 1));
    const result = applyActionWith(deepFreeze(state), east, TEST_DEFS);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('ILLEGAL_ACTION');
    expect(legalActionsWith(state, TEST_DEFS)).not.toContainEqual(east);
  });

  it.each([
    ['B', 'Fire'],
    ['~', 'Frost'],
    ['R', 'Poison'],
  ] as const)('%s opens for %s cards and the player steps onto it', (gate, tag) => {
    const state = run(gate, deckWith(tag, GATE_TAG_CARDS));
    expect(legalActionsWith(deepFreeze(state), TEST_DEFS)).toContainEqual(east);
    const next = act(state, east);
    expect(next.pos).toEqual({ x: 2, y: 1 });
    expect(next.openedGates).toEqual([GATE_INDEX]);
    expect(next.stats.steps).toBe(1);
    expect(next.dungeon.tiles[1]).toBe(`#.${gate}..#`); // the dungeon itself never changes
  });

  it('counts a card with two tags for both', () => {
    const deck = [...Array<string>(GATE_TAG_CARDS).fill('fireAndIce'), 'twinStrike'];
    expect(act(run('B', deck), east).openedGates).toEqual([GATE_INDEX]);
    expect(act(run('~', deck), east).openedGates).toEqual([GATE_INDEX]);
  });

  it('stays open for the rest of the run, listed once', () => {
    let state = act(run('R', deckWith('Poison', GATE_TAG_CARDS)), east);
    state = act(state, east);
    state = act(state, west);
    state = act(state, west);
    state = act(state, east);
    expect(state.pos).toEqual({ x: 2, y: 1 });
    expect(state.openedGates).toEqual([GATE_INDEX]);
  });

  it('stays open after a shrine removal drops the deck below the count', () => {
    // Open the gate, walk on to the shrine, and remove a Poison card there.
    let state = act(run('R', deckWith('Poison', GATE_TAG_CARDS)), east);
    state = act(state, east);
    state = act(state, east);
    expect(state.phase).toBe('shrine');
    state = act(state, { type: 'shrine', choice: 'remove', deckIndex: 0 });
    expect(state.deck.filter((id) => id === 'insight')).toHaveLength(GATE_TAG_CARDS - 1);
    state = act(state, west);
    state = act(state, west);
    state = act(state, west);
    expect(state.pos).toEqual({ x: 1, y: 1 });
    expect(legalActionsWith(state, TEST_DEFS)).toContainEqual(east);
  });

  it('a closed gate refuses a deck that dropped below the count', () => {
    // Same deck as above, but the gate was never opened before the removal.
    const state = run('R', deckWith('Poison', GATE_TAG_CARDS).slice(1));
    expect(applyActionWith(state, east, TEST_DEFS).ok).toBe(false);
  });
});
