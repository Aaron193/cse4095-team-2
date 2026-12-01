// Caps audit (task P3-A5; TODO.md, Reference R3 "Constants"): STATUS_CAP, SHIELD_CAP,
// MAX_HAND, and ENERGY_CAP hold after every action, and every fight ends by FIGHT_TURN_CAP,
// even with a deliberately degenerate deck played at random.
import { createRng, createRun, nextInt } from '@daily-delve/shared';
import type { RunState, Statuses } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import {
  ENERGY_CAP,
  FIGHT_TURN_CAP,
  MAX_HAND,
  SHIELD_CAP,
  STATUS_CAP,
} from '../src/engine/content/balance.ts';
import { startCombat } from '../src/engine/combat.ts';
import { DEFS } from '../src/engine/defs.ts';
import type { Defs } from '../src/engine/defs.ts';
import { applyActionWith, legalActionsWith } from '../src/engine/run.ts';
import { fight, TEST_DEFS } from './support.ts';

function statusesWithinCap(statuses: Statuses): boolean {
  return Object.values(statuses).every((n) => Number.isInteger(n) && n >= 0 && n <= STATUS_CAP);
}

/** Every cap that must hold in any state, as a list of broken ones (empty when all hold). */
function brokenCaps(state: RunState): string[] {
  const combat = state.combat;
  if (!combat) return [];
  const broken: string[] = [];
  if (combat.hand.length > MAX_HAND) broken.push(`hand ${combat.hand.length}`);
  if (combat.energy < 0 || combat.energy > ENERGY_CAP) broken.push(`energy ${combat.energy}`);
  if (combat.player.shield > SHIELD_CAP) broken.push(`player shield ${combat.player.shield}`);
  if (!statusesWithinCap(combat.player.statuses)) broken.push('player statuses');
  for (const enemy of combat.enemies) {
    if (enemy.shield > SHIELD_CAP) broken.push(`${enemy.defId} shield ${enemy.shield}`);
    if (!statusesWithinCap(enemy.statuses)) broken.push(`${enemy.defId} statuses`);
  }
  if (combat.turn > FIGHT_TURN_CAP) broken.push(`turn ${combat.turn}`);
  return broken;
}

/**
 * Plays the fight out with random legal actions, preferring cards over ending the turn three
 * times out of four, and checks the caps after every action. Returns the last state.
 */
function playOut(start: RunState, defs: Defs, seed: string): RunState {
  const rng = createRng(seed, 'caps');
  let state = start;
  let actions = 0;
  while (state.phase === 'combat') {
    const legal = legalActionsWith(state, defs);
    const cards = legal.filter((action) => action.type === 'playCard');
    const action =
      cards.length > 0 && nextInt(rng, 4) > 0
        ? cards[nextInt(rng, cards.length)]!
        : { type: 'endTurn' as const };
    const result = applyActionWith(state, action, defs);
    if (!result.ok) throw new Error(result.error.message);
    state = result.state;
    expect(brokenCaps(state)).toEqual([]);
    actions++;
    if (actions > 5000) throw new Error('the fight never ended');
  }
  return state;
}

// Energy far past the cap, Shield far past the cap, endless draw, huge statuses on both sides,
// and stacking powers.
const TEST_DECK = [
  'overload',
  'overload',
  'surge',
  'bulwark',
  'bulwark',
  'insight',
  'insight',
  'insight',
  'insight',
  'hugeVenom',
  'hugeVenom',
  'selfBurn',
  'frostNova',
  'frostNova',
  'iceArmor',
  'iceArmor',
  'iceArmor',
  'thornField',
  'fireMastery',
  'kindle',
];

describe('caps with a degenerate deck', () => {
  it.each(Array.from({ length: 12 }, (_, i) => `caps-${i}`))(
    'test content, seed %s: no cap is ever exceeded and the fight ends by the turn cap',
    (seed) => {
      const start = fight({ encounter: ['pacifist', 'hexer', 'berserker'] });
      start.deck = TEST_DECK.slice();
      start.combat = null;
      startCombat(start, 'n0', TEST_DEFS);
      expect(brokenCaps(start)).toEqual([]);
      const end = playOut(start, TEST_DEFS, seed);
      expect(end.stats.turns).toBeLessThanOrEqual(FIGHT_TURN_CAP);
    },
  );

  it('a fight nobody can win is lost at exactly FIGHT_TURN_CAP turns', () => {
    const start = fight({ encounter: ['pacifist'] });
    start.deck = ['bulwark', 'bulwark', 'bulwark', 'bulwark', 'bulwark'];
    start.combat = null;
    startCombat(start, 'n0', TEST_DEFS);
    const end = playOut(start, TEST_DEFS, 'stalemate');
    expect(end).toMatchObject({ phase: 'ended', outcome: 'lost' });
    expect(end.combat?.turn).toBe(FIGHT_TURN_CAP);
  });

  // The real cards: every energy, draw, Shield, and status card, and both turnStart powers
  // several times over, against the real boss.
  const REAL_DECK = [
    'sera',
    'sera',
    'sera',
    'lumi',
    'lumi',
    'lumi',
    'rook',
    'rook',
    'orsa',
    'orsa',
    'halvard',
    'glacia',
    'glacia',
    'glacia',
    'morrow',
    'morrow',
    'ignis',
    'ignis',
    'bryn',
    'bryn',
    'bog-witch',
    'sable',
    'sable',
    'pyra',
    'wick',
  ];

  it.each(Array.from({ length: 12 }, (_, i) => `real-caps-${i}`))(
    'real content against the boss, seed %s: no cap is ever exceeded',
    (seed) => {
      const start = createRun(seed);
      const boss = start.dungeon.nodes.find((node) => node.type === 'boss')!;
      start.pos = { x: boss.x, y: boss.y };
      start.deck = REAL_DECK.slice();
      start.hp = 999;
      startCombat(start, boss.id, DEFS);
      const end = playOut(start, DEFS, seed);
      expect(end.phase).toBe('ended');
      expect(end.stats.turns).toBeLessThanOrEqual(FIGHT_TURN_CAP);
    },
  );
});
