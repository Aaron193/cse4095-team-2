// Daily modifiers (task O3-A1): data only (R2 rule 9), on the same hook system as charms. The
// server picks at most MAX_MODIFIERS of them for each day from the seed, and every player of
// that day plays with the same ones.
import type { ModifierDef } from '../types.ts';

/** The most modifiers one day has. */
export const MAX_MODIFIERS = 2;

export const MODIFIERS: Record<string, ModifierDef> = {
  'hot-and-cold': {
    id: 'hot-and-cold',
    name: 'Hot and Cold',
    hooks: { onCardPlayed: { tagCost: { Fire: -1, Frost: 1 } } },
    text: 'Fire cards cost 1 less. Frost cards cost 1 more.',
  },
  'iron-hides': {
    id: 'iron-hides',
    name: 'Iron Hides',
    hooks: { onTurnStart: { enemyShield: 3 } },
    text: 'Enemies gain 3 Shield at the start of each turn.',
  },
};
