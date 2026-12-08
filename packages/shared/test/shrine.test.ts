// Task P2-A5: the shrine heals or removes a card, then is cleared (R3, Shrine).
import type { Action, Dungeon, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { MIN_DECK_SIZE, SHRINE_HEAL_PERCENT } from '../src/engine/content/balance.ts';
import { applyActionWith, legalActionsWith } from '../src/engine/run.ts';
import { act, deepFreeze, makeRun, TEST_DEFS } from './support.ts';

/** Start (1, 1) next to shrine n0 at (2, 1). */
function shrineDungeon(): Dungeon {
  return {
    seed: 'shrine',
    width: 5,
    height: 3,
    tiles: ['#####', '#...#', '#####'],
    start: { x: 1, y: 1 },
    nodes: [{ id: 'n0', x: 2, y: 1, type: 'shrine' }],
    encounters: {},
    rewards: {},
    crates: [],
    roamers: [],
  };
}

/** A run standing at the shrine, in phase shrine. */
function atShrine(overrides: Partial<RunState> = {}): RunState {
  const state = act(makeRun({ dungeon: shrineDungeon(), ...overrides }), {
    type: 'move',
    dir: 'E',
  });
  expect(state.phase).toBe('shrine');
  return state;
}

const heal: Action = { type: 'shrine', choice: 'heal' };
const remove = (deckIndex: number): Action => ({ type: 'shrine', choice: 'remove', deckIndex });

describe('shrine', () => {
  it(`heals ${SHRINE_HEAL_PERCENT} percent of max HP, rounded down`, () => {
    // 30 percent of 60 is 18; of 55 it is 16.5, rounded down to 16.
    expect(act(atShrine({ hp: 20 }), heal).hp).toBe(38);
    expect(act(atShrine({ hp: 20, maxHp: 55 }), heal).hp).toBe(36);
  });

  it('does not heal above max HP', () => {
    expect(act(atShrine({ hp: 50 }), heal).hp).toBe(60);
    expect(act(atShrine({ hp: 60 }), heal).hp).toBe(60);
  });

  it('removes the card at a deck index', () => {
    const before = atShrine();
    const after = act(before, remove(3));
    expect(after.deck).toEqual([...before.deck.slice(0, 3), ...before.deck.slice(4)]);
    expect(after.hp).toBe(before.hp);
  });

  it('clears the shrine, counts it, and returns to the map', () => {
    for (const action of [heal, remove(0)]) {
      const after = act(atShrine(), action);
      expect(after.phase).toBe('map');
      expect(after.cleared).toEqual(['n0']);
      expect(after.nodesCleared).toBe(1);
      // A cleared shrine is plain floor.
      const back = act(act(after, { type: 'move', dir: 'W' }), { type: 'move', dir: 'E' });
      expect(back.phase).toBe('map');
    }
  });

  it(`refuses a removal at ${MIN_DECK_SIZE} cards, with the state unchanged`, () => {
    const state = deepFreeze(atShrine({ deck: ['strike', 'strike', 'guard', 'guard', 'insight'] }));
    const result = applyActionWith(state, remove(0), TEST_DEFS);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('ILLEGAL_ACTION');
    expect(state.deck).toHaveLength(MIN_DECK_SIZE);
    // Healing is still allowed.
    expect(applyActionWith(state, heal, TEST_DEFS).ok).toBe(true);
  });

  it.each([-1, 10, 1.5, undefined])('refuses deck index %s', (deckIndex) => {
    const action = { type: 'shrine', choice: 'remove', deckIndex } as unknown as Action;
    expect(applyActionWith(deepFreeze(atShrine()), action, TEST_DEFS).ok).toBe(false);
  });

  it('refuses an unknown choice, and shrine actions outside the shrine', () => {
    const odd = { type: 'shrine', choice: 'pray' } as unknown as Action;
    expect(applyActionWith(atShrine(), odd, TEST_DEFS).ok).toBe(false);
    expect(applyActionWith(makeRun({ dungeon: shrineDungeon() }), heal, TEST_DEFS).ok).toBe(false);
  });

  it('legalActions lists heal, then each removable card, exactly what applyAction accepts', () => {
    const state = atShrine();
    const listed = legalActionsWith(deepFreeze(state), TEST_DEFS);
    expect(listed).toEqual([heal, ...state.deck.map((_, i) => remove(i))]);
    for (const action of listed) expect(applyActionWith(state, action, TEST_DEFS).ok).toBe(true);
    const small = atShrine({ deck: ['strike', 'strike', 'guard', 'guard', 'insight'] });
    expect(legalActionsWith(small, TEST_DEFS)).toEqual([heal]);
  });
});
