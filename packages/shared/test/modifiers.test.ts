// Task O3-A1: daily modifiers on the charm hook system. Each has a test for its effect, and the
// greedy bot still wins some runs with each one applied.
import { CARDS, MAX_MODIFIERS, MODIFIERS, createRun, simulate } from '@daily-delve/shared';
import type { CardDef, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { cardCost } from '../src/engine/combat.ts';
import { playRun } from '../scripts/bot.ts';
import { act, combatOf, endTurn, makeRun, testDungeon } from './support.ts';

function card(tags: CardDef['tags'], cost = 1): CardDef {
  return {
    id: 'c',
    name: 'C',
    type: 'Attack',
    tags,
    rarity: 'common',
    cost,
    effects: [],
    text: '',
  };
}

/** Steps onto the fight at n0 under `modifiers`, so turn 1 starts. */
function enterFight(modifiers: string[], encounter = ['pacifist']): RunState {
  const state = makeRun({
    dungeon: testDungeon({ n0: encounter }),
    pos: { x: 2, y: 1 },
    modifiers,
  });
  return act(state, { type: 'move', dir: 'E' });
}

describe('modifier data', () => {
  it('has Hot and Cold and Iron Hides, each with a name and effect text', () => {
    expect(Object.keys(MODIFIERS).sort()).toEqual(['hot-and-cold', 'iron-hides']);
    for (const modifier of Object.values(MODIFIERS)) {
      expect(modifier.name.length).toBeGreaterThan(0);
      expect(modifier.text.length).toBeGreaterThan(0);
    }
  });
});

describe('createRun with modifiers', () => {
  it('stores the day modifiers on the run, and none by default', () => {
    expect(createRun('mod-seed').modifiers).toEqual([]);
    expect(createRun('mod-seed', ['iron-hides']).modifiers).toEqual(['iron-hides']);
  });

  it('changes nothing about the dungeon', () => {
    expect(createRun('mod-seed', ['hot-and-cold']).dungeon).toEqual(createRun('mod-seed').dungeon);
  });

  it('refuses unknown, repeated, or too many modifiers', () => {
    expect(() => createRun('s', ['nope'])).toThrow(/Unknown modifier/);
    expect(() => createRun('s', ['iron-hides', 'iron-hides'])).toThrow(/twice/);
    const many = Array.from({ length: MAX_MODIFIERS + 1 }, (_, i) => `m${i}`);
    expect(() => createRun('s', many)).toThrow(/at most/);
  });

  it('is passed through by simulate', () => {
    const sim = simulate('mod-seed', [], ['hot-and-cold']);
    expect(sim.ok && sim.state.modifiers).toEqual(['hot-and-cold']);
  });
});

describe('Hot and Cold', () => {
  const state = makeRun({ modifiers: ['hot-and-cold'] });

  it('makes Fire cards cost 1 less, never below 0', () => {
    expect(cardCost(state, card(['Fire'], 2))).toBe(1);
    expect(cardCost(state, card(['Fire'], 0))).toBe(0);
  });

  it('makes Frost cards cost 1 more', () => {
    expect(cardCost(state, card(['Frost'], 1))).toBe(2);
  });

  it('leaves other cards, and a Fire and Frost card, at their printed cost', () => {
    expect(cardCost(state, card(['Poison'], 1))).toBe(1);
    expect(cardCost(state, card([], 1))).toBe(1);
    expect(cardCost(state, card(['Fire', 'Frost'], 1))).toBe(1);
    expect(cardCost(makeRun(), card(['Fire'], 2))).toBe(2);
  });

  it('applies to the real cards played in a fight', () => {
    const fire = Object.values(CARDS).find((c) => c.tags.includes('Fire') && c.cost > 0)!;
    expect(cardCost(state, fire)).toBe(fire.cost - 1);
  });
});

describe('Iron Hides', () => {
  it('gives every enemy 3 Shield at the start of each turn', () => {
    const plain = enterFight([]);
    const hides = enterFight(['iron-hides']);
    expect(combatOf(hides).enemies[0]!.shield).toBe(combatOf(plain).enemies[0]!.shield + 3);
    expect(combatOf(endTurn(hides)).enemies[0]!.shield).toBe(
      combatOf(endTurn(plain)).enemies[0]!.shield + 3,
    );
  });

  it('stacks with a second modifier', () => {
    const both = enterFight(['hot-and-cold', 'iron-hides']);
    expect(combatOf(both).enemies[0]!.shield).toBe(combatOf(enterFight([])).enemies[0]!.shield + 3);
  });
});

describe('the greedy bot under each modifier', () => {
  for (const id of Object.keys(MODIFIERS)) {
    it(`still wins some runs with ${id}`, () => {
      let wins = 0;
      for (let i = 0; i < 30 && wins === 0; i++) {
        const run = playRun(`modifier-${i}`, 'greedy', 'bot', { modifiers: [id] });
        expect(run.final.modifiers).toEqual([id]);
        if (run.result.outcome === 'won') wins++;
      }
      expect(wins).toBeGreaterThan(0);
    });
  }
});
