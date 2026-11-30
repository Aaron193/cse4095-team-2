// Enemy definitions: data only (R2 rule 9). Task P1-A7: two normal enemies, each with a
// three-step intent cycle. Task P2-A8: four more normal enemies, a placeholder elite, and a
// placeholder boss, so full runs are possible. The id also picks the enemy's portrait in the
// client.
import type { EnemyDef } from '../types.ts';

export const ENEMIES: Record<string, EnemyDef> = {
  // Slams, hardens, then smothers the player's attacks with clinging gel.
  'gel-slime': {
    id: 'gel-slime',
    name: 'Gel Slime',
    tier: 'normal',
    maxHp: 70,
    intents: [
      { kind: 'attack', damage: 12, hits: 1 },
      { kind: 'block', amount: 10 },
      { kind: 'debuff', status: 'Chill', amount: 3 },
    ],
  },
  // One arrow, then a careful aim that lasts the whole fight, then a volley of three that
  // the aim makes worse every time around.
  'bone-archer': {
    id: 'bone-archer',
    name: 'Bone Archer',
    tier: 'normal',
    maxHp: 56,
    intents: [
      { kind: 'attack', damage: 6, hits: 1 },
      { kind: 'buff', strength: 2 },
      { kind: 'attack', damage: 3, hits: 3 },
    ],
  },
  // Small and fast; comes in pairs.
  'cave-bat': {
    id: 'cave-bat',
    name: 'Cave Bat',
    tier: 'normal',
    maxHp: 26,
    intents: [
      { kind: 'attack', damage: 3, hits: 2 },
      { kind: 'attack', damage: 5, hits: 1 },
      { kind: 'debuff', status: 'Poison', amount: 2 },
    ],
  },
  // Bites to poison, then waits behind its web.
  'rot-spider': {
    id: 'rot-spider',
    name: 'Rot Spider',
    tier: 'normal',
    maxHp: 44,
    intents: [
      { kind: 'debuff', status: 'Poison', amount: 3 },
      { kind: 'attack', damage: 8, hits: 1 },
      { kind: 'block', amount: 6 },
    ],
  },
  // Sets the player alight and grows angrier as the fight goes on.
  'cinder-imp': {
    id: 'cinder-imp',
    name: 'Cinder Imp',
    tier: 'normal',
    maxHp: 40,
    intents: [
      { kind: 'attack', damage: 7, hits: 1 },
      { kind: 'debuff', status: 'Burn', amount: 3 },
      { kind: 'buff', strength: 1 },
    ],
  },
  // Raises its shield, strikes hard, then freezes the player's hands.
  'frost-knight': {
    id: 'frost-knight',
    name: 'Frost Knight',
    tier: 'normal',
    maxHp: 60,
    intents: [
      { kind: 'block', amount: 8 },
      { kind: 'attack', damage: 11, hits: 1 },
      { kind: 'debuff', status: 'Chill', amount: 2 },
    ],
  },
  // Placeholder elite (P3 gives the elites one trait each).
  'stone-warden': {
    id: 'stone-warden',
    name: 'Stone Warden',
    tier: 'elite',
    maxHp: 100,
    intents: [
      { kind: 'attack', damage: 13, hits: 1 },
      { kind: 'block', amount: 12 },
      { kind: 'buff', strength: 3 },
    ],
  },
  // Placeholder boss (P3 gives it a second phase).
  'hollow-king': {
    id: 'hollow-king',
    name: 'The Hollow King',
    tier: 'boss',
    maxHp: 160,
    intents: [
      { kind: 'attack', damage: 7, hits: 2 },
      { kind: 'block', amount: 15 },
      { kind: 'attack', damage: 18, hits: 1 },
    ],
  },
};

/** The enemies `createTestFight` chooses from, by seed. */
export const TEST_FIGHT_ENEMIES: readonly string[] = ['gel-slime', 'bone-archer'];

/** The encounters a fight site chooses from (task P2-A2): enemy ids, in index order. */
export const FIGHT_ENCOUNTERS: readonly (readonly string[])[] = [
  ['gel-slime'],
  ['bone-archer'],
  ['cave-bat', 'cave-bat'],
  ['rot-spider'],
  ['cinder-imp'],
  ['frost-knight'],
];

/** The encounters an elite site chooses from. */
export const ELITE_ENCOUNTERS: readonly (readonly string[])[] = [['stone-warden']];

/** The encounters the boss site chooses from. */
export const BOSS_ENCOUNTERS: readonly (readonly string[])[] = [['hollow-king']];
