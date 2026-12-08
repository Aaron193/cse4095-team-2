// Task O1-A3: the six charms. Each has a test for its effect and one for its drawback, and the
// run holds at most three charms with no duplicates.
import { CHARMS } from '@daily-delve/shared';
import type { RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { addCharm } from '../src/engine/charms.ts';
import { GOLD_PER_FIGHT } from '../src/engine/content/economy.ts';
import { shopCardPrice, shopRerollCost } from '../src/engine/economy.ts';
import { legalActionsWith } from '../src/engine/run.ts';
import { act, combatOf, endTurn, makeRun, playId, TEST_DEFS, testDungeon } from './support.ts';

/** Steps onto the fight at n0 holding `charms`, so the onFightStart hooks run. */
function enterFight(
  charms: string[],
  options: { encounter?: string[]; elite?: boolean; run?: Partial<RunState> } = {},
): RunState {
  const dungeon = testDungeon({ n0: options.encounter ?? ['dummy'] });
  if (options.elite) {
    dungeon.nodes = dungeon.nodes.map((n) => (n.id === 'n0' ? { ...n, type: 'elite' } : n));
  }
  const state = makeRun({ dungeon, pos: { x: 2, y: 1 }, charms, ...options.run });
  return act(state, { type: 'move', dir: 'E' });
}

/** The same fight with a chosen hand and enough energy to test costs and damage. */
function withHand(state: RunState, hand: string[], energy?: number): RunState {
  const combat = { ...combatOf(state), hand };
  if (energy !== undefined) combat.energy = energy;
  return { ...state, combat };
}

describe('charm data', () => {
  it('has the six charms, each with a price, an effect, and a drawback', () => {
    expect(Object.keys(CHARMS).sort()).toEqual([
      'glass-charm',
      'hagglers-tongue',
      'heavy-heart',
      'iron-locket',
      'magpie-ring',
      'quick-fuse',
    ]);
    for (const charm of Object.values(CHARMS)) {
      expect(Number.isInteger(charm.price) && charm.price > 0).toBe(true);
      expect(charm.text.length).toBeGreaterThan(0);
      expect(charm.drawback.length).toBeGreaterThan(0);
    }
  });
});

describe('slots', () => {
  it('holds three charms and refuses a fourth', () => {
    const state = makeRun();
    expect(addCharm(state, 'quick-fuse')).toBeNull();
    expect(addCharm(state, 'heavy-heart')).toBeNull();
    expect(addCharm(state, 'glass-charm')).toBeNull();
    expect(addCharm(state, 'magpie-ring')?.message).toMatch(/slots are full/);
    expect(state.charms).toEqual(['quick-fuse', 'heavy-heart', 'glass-charm']);
  });

  it('refuses a duplicate', () => {
    const state = makeRun({ charms: ['magpie-ring'] });
    expect(addCharm(state, 'magpie-ring')?.message).toMatch(/already held/);
    expect(state.charms).toEqual(['magpie-ring']);
  });
});

describe('Iron Locket', () => {
  it('effect: +8 max HP, healed when taken', () => {
    const state = makeRun({ hp: 50 });
    addCharm(state, 'iron-locket');
    expect(state.maxHp).toBe(68);
    expect(state.hp).toBe(58);
  });

  it('drawback: draws 4 instead of 5 on turn 1 only', () => {
    const state = enterFight(['iron-locket'], { encounter: ['pacifist'] });
    expect(combatOf(state).hand).toHaveLength(4);
    expect(combatOf(endTurn(state)).hand).toHaveLength(5);
    expect(combatOf(enterFight([], { encounter: ['pacifist'] })).hand).toHaveLength(5);
  });
});

describe('Quick Fuse', () => {
  it('effect: +1 energy on turn 1 only', () => {
    const state = enterFight(['quick-fuse'], { encounter: ['pacifist'] });
    expect(combatOf(state).energy).toBe(4);
    expect(combatOf(endTurn(state)).energy).toBe(3);
  });

  it('drawback: loses 2 HP when a fight starts, never below 1', () => {
    expect(enterFight(['quick-fuse']).hp).toBe(58);
    expect(enterFight(['quick-fuse'], { run: { hp: 2 } }).hp).toBe(1);
    expect(enterFight(['quick-fuse'], { run: { hp: 1 } }).hp).toBe(1);
  });
});

describe('Heavy Heart', () => {
  it('effect: +1 damage on each hit of an Attack', () => {
    const plain = playId(withHand(enterFight([]), ['strike']), 'strike', 0);
    const heavy = playId(withHand(enterFight(['heavy-heart']), ['strike']), 'strike', 0);
    expect(combatOf(plain).enemies[0]!.hp).toBe(30 - 6);
    expect(combatOf(heavy).enemies[0]!.hp).toBe(30 - 7);
  });

  it('drawback: the first Skill each turn costs 1 more', () => {
    let state = withHand(enterFight(['heavy-heart']), ['guard', 'guard'], 3);
    state = playId(state, 'guard');
    expect(combatOf(state).energy).toBe(1); // 1 + 1
    state = playId(state, 'guard');
    expect(combatOf(state).energy).toBe(0); // the second Skill costs 1

    // With 1 energy at the start of a turn, the first Skill cannot be played at all.
    const poor = withHand(enterFight(['heavy-heart']), ['guard'], 1);
    expect(legalActionsWith(poor, TEST_DEFS)).toEqual([{ type: 'endTurn' }]);
  });
});

describe('Glass Charm', () => {
  it('effect: +20% damage dealt, rounded down', () => {
    const state = playId(withHand(enterFight(['glass-charm']), ['strike']), 'strike', 0);
    expect(combatOf(state).enemies[0]!.hp).toBe(30 - 7); // 6 x 120% = 7.2
  });

  it('drawback: +20% damage taken from attacks', () => {
    // The dummy opens with an attack of 5: 5 x 120% = 6.
    expect(endTurn(enterFight(['glass-charm'])).hp).toBe(54);
    expect(endTurn(enterFight([])).hp).toBe(55);
  });
});

describe('Magpie Ring', () => {
  it('effect: +25% gold, rounded down', () => {
    const state = withHand(enterFight(['magpie-ring'], { encounter: ['weakling'] }), ['strike']);
    const won = playId(state, 'strike', 0);
    expect(won.gold).toBe(GOLD_PER_FIGHT + Math.floor((GOLD_PER_FIGHT * 25) / 100));
  });

  it('drawback: elites have +10% HP; normal fights do not', () => {
    expect(combatOf(enterFight(['magpie-ring'], { elite: true })).enemies[0]).toMatchObject({
      hp: 33,
      maxHp: 33,
    });
    expect(combatOf(enterFight(['magpie-ring'])).enemies[0]!.maxHp).toBe(30);
  });
});

describe("Haggler's Tongue", () => {
  it('effect: rerolls cost 1 less, never below 0', () => {
    const state = makeRun({ charms: ['hagglers-tongue'] });
    expect(shopRerollCost(state, 3)).toBe(2);
    expect(shopRerollCost(state, 0)).toBe(0);
    expect(shopRerollCost(makeRun(), 3)).toBe(3);
  });

  it('drawback: cards at merchants cost 1 more', () => {
    expect(shopCardPrice(makeRun({ charms: ['hagglers-tongue'] }), 8)).toBe(9);
    expect(shopCardPrice(makeRun(), 8)).toBe(8);
  });
});
