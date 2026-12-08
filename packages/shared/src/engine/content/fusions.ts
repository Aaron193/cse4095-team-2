// Forge fusions (task O2-A1): data only (R2 rule 9). A recipe names two tags; two cards fuse
// when one has the first tag and the other the second. Fusion results are cards of their own,
// never offered as rewards or in shops, and never fused again.
import type { CardDef, Tag } from '../types.ts';

export const FUSION_CARDS: Record<string, CardDef> = {
  'steam-burst': {
    id: 'steam-burst',
    name: 'Steam Burst',
    type: 'Attack',
    tags: ['Fire', 'Frost'],
    rarity: 'rare',
    cost: 1,
    effects: [{ kind: 'damage', amount: 8, target: 'allEnemies', ignoreShield: true }],
    text: 'Deal 8 damage to all enemies. Ignores Shield.',
  },
};

export interface Recipe {
  tags: readonly [Tag, Tag];
  result: string;
}

/** Tried in this order; the first that matches is used. */
export const RECIPES: readonly Recipe[] = [{ tags: ['Fire', 'Frost'], result: 'steam-burst' }];
