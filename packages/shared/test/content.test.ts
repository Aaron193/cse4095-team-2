// The card and enemy tables (tasks P1-A7, P2-A8, P3-A2, P3-A3, and P3-A4; TODO.md, Reference R3 "Cards" and "Content targets").
// The card pool (R3 targets) is content/cards.ts; the public CARDS also holds the forge's
// fusion results (task O2-A1), which fusions.test.ts covers.
import { ENEMIES } from '@daily-delve/shared';
import type { CardDef, Effect, Intent, StatusId, Tag } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { CARDS, STARTER_DECK } from '../src/engine/content/cards.ts';
import {
  BOSS_ENCOUNTERS,
  ELITE_ENCOUNTERS,
  FIGHT_ENCOUNTERS,
  TEST_FIGHT_ENEMIES,
} from '../src/engine/content/enemies.ts';

const TAGS: readonly Tag[] = ['Fire', 'Frost', 'Poison'];
const STATUSES: readonly StatusId[] = ['Burn', 'Chill', 'Poison'];
const TAG_STATUS: Record<Tag, StatusId> = { Fire: 'Burn', Frost: 'Chill', Poison: 'Poison' };

const isInt = (value: unknown, min: number, max = Infinity): boolean =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/** Why an effect is malformed, or null. Kinds the engine does not know are malformed. */
function effectProblem(effect: Effect): string | null {
  switch (effect.kind) {
    case 'damage':
      if (!isInt(effect.amount, 1)) return 'damage amount';
      if (!['enemy', 'allEnemies'].includes(effect.target)) return 'damage target';
      if (effect.hits !== undefined && !isInt(effect.hits, 2)) return 'damage hits';
      if (effect.perTagPlayed) {
        if (!TAGS.includes(effect.perTagPlayed.tag)) return 'perTagPlayed tag';
        if (!isInt(effect.perTagPlayed.bonus, 1)) return 'perTagPlayed bonus';
      }
      return null;
    case 'shield':
    case 'energy':
      return isInt(effect.amount, 1) ? null : `${effect.kind} amount`;
    case 'draw':
      return isInt(effect.count, 1) ? null : 'draw count';
    case 'applyStatus':
      if (!STATUSES.includes(effect.status)) return 'status';
      if (!['enemy', 'allEnemies', 'self'].includes(effect.target)) return 'status target';
      return isInt(effect.amount, 1) ? null : 'status amount';
    case 'shatter':
      return isInt(effect.perStack, 1) ? null : 'shatter perStack';
    case 'power': {
      const power = effect.power;
      if (power.kind === 'damageBonus') {
        if (!TAGS.includes(power.tag)) return 'damageBonus tag';
        return isInt(power.amount, 1) ? null : 'damageBonus amount';
      }
      if (power.kind !== 'turnStart') return 'power kind';
      // A turnStart effect resolves with no target, so it must not need one.
      const inner = power.effect;
      if (inner.kind === 'power' || inner.kind === 'shatter') return 'turnStart effect kind';
      if ((inner.kind === 'damage' || inner.kind === 'applyStatus') && inner.target === 'enemy') {
        return 'turnStart effect target';
      }
      return effectProblem(inner);
    }
    default:
      return `unknown effect kind "${(effect as { kind: string }).kind}"`;
  }
}

/** The numbers an effect puts in play. The card text must show each one. */
function numbersOf(effect: Effect): number[] {
  switch (effect.kind) {
    case 'damage':
      return effect.perTagPlayed ? [effect.amount, effect.perTagPlayed.bonus] : [effect.amount];
    case 'shield':
    case 'energy':
    case 'applyStatus':
      return [effect.amount];
    case 'draw':
      return [effect.count];
    case 'shatter':
      return [effect.perStack];
    case 'power':
      return effect.power.kind === 'damageBonus'
        ? [effect.power.amount]
        : numbersOf(effect.power.effect);
  }
}

const cards = Object.entries(CARDS);
const has = (card: CardDef, kind: Effect['kind']) => card.effects.some((e) => e.kind === kind);

describe('CARDS', () => {
  // R3, Content targets, P3 (final).
  it('has the 28 cards of the final content target', () => {
    expect(cards).toHaveLength(28);
  });

  it.each(TAGS)('has nine cards whose only tag is %s', (tag) => {
    const only = cards.filter(([, card]) => card.tags.length === 1 && card.tags[0] === tag);
    expect(only).toHaveLength(9);
  });

  it('has exactly one card with two tags', () => {
    expect(cards.filter(([, card]) => card.tags.length === 2)).toHaveLength(1);
    expect(cards.filter(([, card]) => card.tags.length > 2)).toHaveLength(0);
  });

  it('has 22 common and 6 rare cards', () => {
    expect(cards.filter(([, card]) => card.rarity === 'common')).toHaveLength(22);
    expect(cards.filter(([, card]) => card.rarity === 'rare')).toHaveLength(6);
  });

  it('has three Powers, one for each tag', () => {
    const powers = cards.map(([, card]) => card).filter((card) => card.type === 'Power');
    expect(powers).toHaveLength(3);
    expect(powers.flatMap((card) => card.tags).sort()).toEqual([...TAGS].sort());
    const kinds = powers.flatMap((card) =>
      card.effects.flatMap((e) => (e.kind === 'power' ? [e.power.kind] : [])),
    );
    expect(kinds).toContain('turnStart');
    expect(kinds).toContain('damageBonus');
  });

  it('has at least two Shatter cards', () => {
    expect(cards.filter(([, card]) => has(card, 'shatter')).length).toBeGreaterThanOrEqual(2);
  });

  describe.each(cards)('%s', (key, card) => {
    it('is filed under its own id and has a name', () => {
      expect(card.id).toBe(key);
      expect(card.name.trim()).not.toBe('');
    });

    it('costs 0 to 3 and has a known type and rarity', () => {
      expect(isInt(card.cost, 0, 3)).toBe(true);
      expect(['Attack', 'Skill', 'Power']).toContain(card.type);
      expect(['common', 'rare']).toContain(card.rarity);
    });

    it('has at least one tag, each known and listed once', () => {
      expect(card.tags.length).toBeGreaterThan(0);
      for (const tag of card.tags) expect(TAGS).toContain(tag);
      expect(new Set(card.tags).size).toBe(card.tags.length);
    });

    it('has at least one effect, each of a known kind and well formed', () => {
      expect(card.effects.length).toBeGreaterThan(0);
      expect(card.effects.map(effectProblem)).toEqual(card.effects.map(() => null));
    });

    it('has short text that shows every number and keyword it uses', () => {
      expect(card.text.trim()).not.toBe('');
      expect(card.text.length).toBeLessThanOrEqual(70);
      for (const n of card.effects.flatMap(numbersOf))
        expect(card.text).toMatch(new RegExp(`\\b${n}\\b`));
      expect(card.text.includes('Exhaust')).toBe(card.exhaust === true);
      if (has(card, 'shatter')) expect(card.text).toContain('Shatter');
      for (const effect of card.effects) {
        if (effect.kind === 'applyStatus') expect(card.text).toContain(effect.status);
      }
    });

    it('is an Attack exactly when it deals damage', () => {
      expect(card.type === 'Attack').toBe(has(card, 'damage'));
    });

    it('is a Power exactly when it has a power effect, and then has only that effect', () => {
      expect(card.type === 'Power').toBe(has(card, 'power'));
      if (card.type === 'Power') {
        expect(card.effects).toHaveLength(1);
        expect(card.text.startsWith('Power:')).toBe(true);
        expect(card.exhaust).toBeUndefined();
      }
    });
  });

  it.each(TAGS)('has a basic attack, a status applier, and a skill for %s', (tag) => {
    const tagged = cards.map(([, card]) => card).filter((card) => card.tags.includes(tag));
    expect(tagged.some((card) => card.type === 'Attack')).toBe(true);
    expect(
      tagged.some((card) =>
        card.effects.some((e) => e.kind === 'applyStatus' && e.status === TAG_STATUS[tag]),
      ),
    ).toBe(true);
    expect(tagged.some((card) => card.type === 'Skill')).toBe(true);
  });

  it('has a tag-synergy attack', () => {
    const synergy = cards.filter(([, card]) =>
      card.effects.some((e) => e.kind === 'damage' && e.perTagPlayed !== undefined),
    );
    expect(synergy.length).toBeGreaterThan(0);
  });

  it('is plain JSON data (R2 rule 5)', () => {
    expect(JSON.parse(JSON.stringify(CARDS))).toEqual(CARDS);
  });
});

describe('STARTER_DECK', () => {
  it('holds ten known cards: one each of the first ten', () => {
    expect(STARTER_DECK).toHaveLength(10);
    for (const id of STARTER_DECK) expect(CARDS).toHaveProperty([id]);
    expect([...STARTER_DECK]).toEqual(Object.keys(CARDS).slice(0, 10));
  });
});

/** Why an intent is malformed, or null. */
function intentProblem(intent: Intent): string | null {
  switch (intent.kind) {
    case 'attack':
      return isInt(intent.damage, 1) && isInt(intent.hits, 1) ? null : 'attack';
    case 'block':
      return isInt(intent.amount, 1) ? null : 'block';
    case 'buff':
      return isInt(intent.strength, 1) ? null : 'buff';
    case 'debuff':
      return STATUSES.includes(intent.status) && isInt(intent.amount, 1) ? null : 'debuff';
    default:
      return `unknown intent kind "${(intent as { kind: string }).kind}"`;
  }
}

describe('ENEMIES', () => {
  const enemies = Object.entries(ENEMIES);

  it('has the six normal enemies, three elites, and one boss of the final content target', () => {
    const tiers = enemies.map(([, enemy]) => enemy.tier);
    expect(tiers.filter((tier) => tier === 'normal')).toHaveLength(6);
    expect(tiers.filter((tier) => tier === 'elite')).toHaveLength(3);
    expect(tiers.filter((tier) => tier === 'boss')).toHaveLength(1);
  });

  it('gives traits only to elites (one each) and a second phase only to the boss', () => {
    for (const [, enemy] of enemies) {
      expect(enemy.traits?.length ?? 0).toBe(enemy.tier === 'elite' ? 1 : 0);
      expect(enemy.phase2 !== undefined).toBe(enemy.tier === 'boss');
    }
  });

  it.each([
    ['fight', FIGHT_ENCOUNTERS, 'normal'],
    ['elite', ELITE_ENCOUNTERS, 'elite'],
    ['boss', BOSS_ENCOUNTERS, 'boss'],
  ] as const)('%s encounters name only existing %s enemies', (_site, pool, tier) => {
    expect(pool.length).toBeGreaterThan(0);
    for (const encounter of pool) {
      expect(encounter.length).toBeGreaterThan(0);
      for (const id of encounter) expect(ENEMIES[id]?.tier).toBe(tier);
    }
  });

  describe.each(enemies)('%s', (key, enemy) => {
    it('is filed under its own id, with a name and a whole number of HP', () => {
      expect(enemy.id).toBe(key);
      expect(enemy.name.trim()).not.toBe('');
      expect(isInt(enemy.maxHp, 1)).toBe(true);
    });

    it('has a three-step intent cycle of well-formed intents, at least one an attack', () => {
      expect(enemy.intents).toHaveLength(3);
      expect(enemy.intents.map(intentProblem)).toEqual([null, null, null]);
      expect(enemy.intents.some((intent) => intent.kind === 'attack')).toBe(true);
    });

    it('has well-formed traits and second phase, if any', () => {
      for (const trait of enemy.traits ?? []) {
        if (trait.kind === 'immune') expect(STATUSES).toContain(trait.status);
        else if (trait.kind === 'startShield') expect(isInt(trait.amount, 1)).toBe(true);
        else expect(isInt(trait.everyTurns, 1) && isInt(trait.strength, 1)).toBe(true);
      }
      if (enemy.phase2) {
        expect(isInt(enemy.phase2.atOrBelowHpPercent, 1, 99)).toBe(true);
        expect(enemy.phase2.intents.length).toBeGreaterThan(0);
        expect(enemy.phase2.intents.map(intentProblem)).toEqual(
          enemy.phase2.intents.map(() => null),
        );
      }
    });
  });

  it('the test fight chooses only from the normal enemies', () => {
    expect(TEST_FIGHT_ENEMIES.length).toBeGreaterThan(0);
    for (const id of TEST_FIGHT_ENEMIES) expect(ENEMIES[id]?.tier).toBe('normal');
  });

  it('is plain JSON data (R2 rule 5)', () => {
    expect(JSON.parse(JSON.stringify(ENEMIES))).toEqual(ENEMIES);
  });
});
