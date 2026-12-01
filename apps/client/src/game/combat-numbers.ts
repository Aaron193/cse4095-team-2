// Numbers the combat screen shows that depend on the board, not just on the content (tasks
// P3-C2 and P3-C6). These only label what the engine will do; the engine still decides every
// result (Docs/screens.md). They follow R3 "Attack damage": base, plus additive changes, then
// the floor of 0.
import type { CardDef, CombatState, EnemyState, Intent, PowerDef } from '@daily-delve/shared';

type DamageEffect = Extract<CardDef['effects'][number], { kind: 'damage' }>;

/** The card's first damage effect, if it deals damage. */
function damageEffect(card: CardDef): DamageEffect | null {
  return (card.effects.find((effect) => effect.kind === 'damage') as DamageEffect) ?? null;
}

/** The `perTagPlayed` bonus of the card's damage this turn: 0 when no card of its tag was played. */
export function comboBonus(card: CardDef, combat: CombatState): number {
  const synergy = damageEffect(card)?.perTagPlayed;
  return synergy ? synergy.bonus * combat.tagsPlayedThisTurn[synergy.tag] : 0;
}

/** Sum of the player's `damageBonus` powers that match one of the card's tags. */
function powerBonus(card: CardDef, powers: readonly PowerDef[]): number {
  let bonus = 0;
  for (const power of powers) {
    if (power.kind === 'damageBonus' && card.tags.includes(power.tag)) bonus += power.amount;
  }
  return bonus;
}

/**
 * The damage each hit of the card would deal if played now: its base, plus the tag bonus,
 * plus power bonuses, minus the player's Chill, not below 0. Null for a card that deals none.
 */
export function cardDamageNow(card: CardDef, combat: CombatState): number | null {
  const effect = damageEffect(card);
  if (!effect) return null;
  const value =
    effect.amount +
    comboBonus(card, combat) +
    powerBonus(card, combat.player.powers) -
    combat.player.statuses.Chill;
  return Math.max(0, value);
}

/** The damage each hit of an attack intent will deal: plus strength, minus the enemy's Chill. */
export function intentHitDamage(
  intent: Extract<Intent, { kind: 'attack' }>,
  enemy: EnemyState,
): number {
  return Math.max(0, intent.damage + enemy.strength - enemy.statuses.Chill);
}

/**
 * The intent's label with the numbers it will actually have: "Attack 7", "Attack 9 (3 x3)",
 * "Block 10", "Strength +2", "Chill 3".
 */
export function adjustedIntentLabel(intent: Intent, enemy: EnemyState): string {
  if (intent.kind !== 'attack') return intentText(intent);
  const hit = intentHitDamage(intent, enemy);
  return intent.hits > 1 ? `Attack ${hit * intent.hits} (${hit} x${intent.hits})` : `Attack ${hit}`;
}

function intentText(intent: Exclude<Intent, { kind: 'attack' }>): string {
  switch (intent.kind) {
    case 'block':
      return `Block ${intent.amount}`;
    case 'buff':
      return `Strength +${intent.strength}`;
    case 'debuff':
      return `${intent.status} ${intent.amount}`;
  }
}
