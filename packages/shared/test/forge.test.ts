// Task O2-A1: forge sites and fusion. A Fire card and a Frost card fuse into Steam Burst, which
// hits every enemy through Shield; a pair with no recipe is refused; forge placement is fixed
// by the seed.
import {
  applyAction,
  CARDS,
  createRun,
  FUSION_CARDS,
  generateDungeon,
  legalActions,
} from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { FORGES_MAX, FORGES_MIN } from '../src/engine/content/layout.ts';
import { DEFS } from '../src/engine/defs.ts';
import { fusionResult } from '../src/engine/forge.ts';
import { applyActionWith } from '../src/engine/run.ts';
import { combatOf, deepFreeze, fight, TEST_CARDS, TEST_ENEMIES } from './support.ts';

/** A run on `seed` standing on its forge, with `deck`. */
function atForge(deck: string[], seed = 'forge-seed'): RunState {
  const run = createRun(seed);
  const forge = run.dungeon.nodes.find((n) => n.type === 'forge')!;
  return { ...run, pos: { x: forge.x, y: forge.y }, phase: 'forge', deck };
}

function apply(state: RunState, action: Action) {
  return applyAction(deepFreeze(state), action);
}

const DECK = ['kip', 'pyra', 'nix', 'bryn', 'vex', 'rook', 'sera'];

describe('forge placement', () => {
  it(`puts ${FORGES_MIN} to ${FORGES_MAX} forges on every map, the same for one seed`, () => {
    for (let i = 0; i < 100; i++) {
      const seed = `forges-${i}`;
      const forges = generateDungeon(seed).nodes.filter((n) => n.type === 'forge');
      expect(forges.length).toBeGreaterThanOrEqual(FORGES_MIN);
      expect(forges.length).toBeLessThanOrEqual(FORGES_MAX);
      expect(generateDungeon(seed).nodes.filter((n) => n.type === 'forge')).toEqual(forges);
    }
  });

  it('opens the forge when the player steps onto it', () => {
    const run = createRun('forge-seed');
    const forge = run.dungeon.nodes.find((n) => n.type === 'forge')!;
    const steps = [
      ['N', 0, -1],
      ['E', 1, 0],
      ['S', 0, 1],
      ['W', -1, 0],
    ] as const;
    const [dir, dx, dy] = steps.find(([, dx, dy]) => {
      const x = forge.x - dx;
      const y = forge.y - dy;
      return (
        run.dungeon.tiles[y]?.[x] === '.' && !run.dungeon.nodes.some((n) => n.x === x && n.y === y)
      );
    })!;
    const result = apply(
      { ...run, pos: { x: forge.x - dx, y: forge.y - dy } },
      { type: 'move', dir },
    );
    expect(result.ok && result.state.phase).toBe('forge');
  });
});

describe('fusion', () => {
  it('fuses a Fire card and a Frost card into Steam Burst, in either order', () => {
    expect(CARDS.kip!.tags).toContain('Fire');
    expect(CARDS.nix!.tags).toContain('Frost');
    expect(fusionResult(DEFS, 'kip', 'nix')).toBe('steam-burst');
    expect(fusionResult(DEFS, 'nix', 'kip')).toBe('steam-burst');
  });

  it('replaces the two cards with the result and clears the forge', () => {
    const state = atForge(DECK);
    const result = apply(state, { type: 'fuse', first: 0, second: 2 }); // kip + nix
    if (!result.ok) throw new Error(result.error.message);
    expect(result.state.deck).toEqual(['pyra', 'bryn', 'vex', 'rook', 'sera', 'steam-burst']);
    expect(result.state.phase).toBe('map');
    expect(result.state.nodesCleared).toBe(1);
    expect(result.state.cleared).toHaveLength(1);
  });

  it('refuses a pair with no recipe', () => {
    expect(fusionResult(DEFS, 'kip', 'pyra')).toBeNull(); // Fire + Fire
    const result = apply(atForge(DECK), { type: 'fuse', first: 0, second: 1 });
    expect(result).toMatchObject({
      ok: false,
      error: { message: 'No recipe fuses those two cards' },
    });
    expect(legalActions(atForge(DECK))).not.toContainEqual({ type: 'fuse', first: 0, second: 1 });
  });

  it('never fuses a fusion result again', () => {
    expect(fusionResult(DEFS, 'steam-burst', 'nix')).toBeNull();
  });

  it('refuses cards not in the deck, a reversed pair, and a deck at its minimum', () => {
    expect(apply(atForge(DECK), { type: 'fuse', first: 0, second: 9 }).ok).toBe(false);
    expect(apply(atForge(DECK), { type: 'fuse', first: 2, second: 0 }).ok).toBe(false);
    const small = atForge(['kip', 'nix', 'bryn', 'vex', 'rook']);
    expect(apply(small, { type: 'fuse', first: 0, second: 1 })).toMatchObject({ ok: false });
    expect(legalActions(small)).toEqual([{ type: 'leaveForge' }]);
  });

  it('can leave without fusing', () => {
    const result = apply(atForge(DECK), { type: 'leaveForge' });
    expect(result.ok && result.state.deck).toEqual(DECK);
    expect(result.ok && result.state.phase).toBe('map');
  });

  it('lists only fusions it accepts', () => {
    const state = atForge(DECK);
    for (const action of legalActions(state)) expect(apply(state, action).ok).toBe(true);
  });
});

describe('Steam Burst', () => {
  it('is a fusion card, not in the reward pool', () => {
    expect(Object.keys(FUSION_CARDS)).toEqual(['steam-burst']);
    for (let i = 0; i < 30; i++) {
      for (const offer of Object.values(generateDungeon(`pool-${i}`).rewards)) {
        expect(offer).not.toContain('steam-burst');
      }
    }
  });

  it('damages every enemy, ignoring Shield', () => {
    const steam = FUSION_CARDS['steam-burst']!;
    const defs = { cards: { ...TEST_CARDS, [steam.id]: steam }, enemies: TEST_ENEMIES };
    // The turtle starts with 12 Shield, which a plain 8 would only dent.
    const state = fight({ encounter: ['turtle', 'dummy'], combat: { hand: [steam.id] } });
    expect(combatOf(state).enemies[0]!.shield).toBe(12);
    const result = applyActionWith(state, { type: 'playCard', handIndex: 0 }, defs);
    if (!result.ok) throw new Error(result.error.message);
    const [turtle, dummy] = combatOf(result.state).enemies;
    expect(turtle).toMatchObject({ hp: 40 - 8, shield: 12 });
    expect(dummy!.hp).toBe(30 - 8);
  });
});
