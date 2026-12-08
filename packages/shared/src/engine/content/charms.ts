// Charms (task O1-A3): data only (R2 rule 9). The six charms from the design document that
// need only MVP systems. Where the design document's drawback uses a system the game does not
// have (selling, carried-over Shield), a drawback of the same weight that the game does have
// takes its place.
import type { CharmDef } from '../types.ts';

export const CHARMS: Record<string, CharmDef> = {
  'iron-locket': {
    id: 'iron-locket',
    name: 'Iron Locket',
    price: 20,
    maxHp: 8,
    hooks: { onFightStart: { firstTurnDraw: -1 } },
    text: '+8 max HP.',
    drawback: 'Draw 4 instead of 5 on turn 1.',
  },
  'quick-fuse': {
    id: 'quick-fuse',
    name: 'Quick Fuse',
    price: 18,
    hooks: { onFightStart: { firstTurnEnergy: 1, loseHp: 2 } },
    text: '+1 energy on turn 1.',
    drawback: 'Lose 2 HP when a fight starts (not below 1).',
  },
  'heavy-heart': {
    id: 'heavy-heart',
    name: 'Heavy Heart',
    price: 22,
    hooks: { onCardPlayed: { attackDamage: 1, firstSkillCost: 1 } },
    text: '+1 damage on each hit of an Attack.',
    drawback: 'The first Skill each turn costs 1 more.',
  },
  'glass-charm': {
    id: 'glass-charm',
    name: 'Glass Charm',
    price: 24,
    hooks: { onCardPlayed: { damagePercent: 20 }, onDamageTaken: { percent: 20 } },
    text: '+20% damage dealt.',
    drawback: '+20% damage taken from attacks.',
  },
  'magpie-ring': {
    id: 'magpie-ring',
    name: 'Magpie Ring',
    price: 16,
    hooks: { onGoldGained: { percent: 25 }, onFightStart: { eliteHpPercent: 10 } },
    text: '+25% gold.',
    drawback: 'Elites have +10% HP.',
  },
  'hagglers-tongue': {
    id: 'hagglers-tongue',
    name: "Haggler's Tongue",
    price: 14,
    hooks: { onShopReroll: { cost: -1 }, onShopOpen: { cardPrice: 1 } },
    text: 'Rerolls cost 1 less.',
    drawback: 'Cards at merchants cost 1 more.',
  },
};
