// The hand (task P1-C4), drawn as a fan of cards. A card with no legal play is disabled and
// does nothing when clicked. Clicking a playable card either plays it (no target needed) or
// selects it, and the combat screen then plays it on the enemy clicked next (useCardPlay).
//
// Task P3-C2: a card whose `perTagPlayed` tag has been played this turn glows, and every
// damage card whose damage differs from its printed number shows what it would deal now.
// Task O3-C1: the cost gem shows the cost after charms and the day's modifiers.
import type { CSSProperties } from 'react';
import { CARDS, cardCost } from '@daily-delve/shared';
import type { CombatState, RunState } from '@daily-delve/shared';
import { cardDamageNow, comboBonus } from '../game/combat-numbers.ts';
import type { CardPlay } from '../game/useCardPlay.ts';
import { Card } from './Card.tsx';
import './Hand.css';

export interface HandProps {
  hand: readonly string[];
  /** The playable cards, by hand index (from cardPlays of legalActions). */
  plays: ReadonlyMap<number, CardPlay>;
  /** The card waiting for a target, or null. */
  selected: number | null;
  onCardClick: (handIndex: number) => void;
  /** The fight, for combo glows and current damage. Without it the cards are drawn as printed. */
  combat?: CombatState;
  /** The run, for each card's cost after charms and modifiers. Without it, printed costs. */
  run?: RunState;
}

/**
 * Keys that stay with a card when the cards before it leave the hand: the card id and how
 * many copies of it come earlier. So the fan closes up smoothly instead of redrawing.
 */
function handKeys(hand: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return hand.map((id) => {
    const copy = seen.get(id) ?? 0;
    seen.set(id, copy + 1);
    return `${id}#${copy}`;
  });
}

export function Hand({ hand, plays, selected, onCardClick, combat, run }: HandProps) {
  const keys = handKeys(hand);
  const middle = (hand.length - 1) / 2;
  return (
    <ol
      className="hand"
      aria-label="Your hand"
      // --half: cards per row when a narrow screen lays the hand out in two rows (task P4-C1).
      style={
        {
          '--count': hand.length,
          '--half': Math.max(3, Math.ceil(hand.length / 2)),
        } as CSSProperties
      }
    >
      {hand.map((cardId, handIndex) => {
        const card = CARDS[cardId];
        if (!card) return null;
        const play = plays.get(handIndex);
        const offset = handIndex - middle;
        const style = {
          '--offset': offset,
          '--offset-abs': Math.abs(offset),
          zIndex: handIndex + 1,
        } as CSSProperties;
        const classes = ['hand__slot'];
        if (!play) classes.push('hand__slot--unplayable');
        if (selected === handIndex) classes.push('hand__slot--selected');
        const needsTarget = play?.targets !== null && play !== undefined;
        // Task P4-C1: only a card the engine lets you play may glow. A combo glow on an
        // unplayable card (0 energy) hid its grey-out and made it look playable.
        const combo = play !== undefined && combat ? comboBonus(card, combat) > 0 : false;
        if (combo) classes.push('hand__slot--combo');
        const printed = card.effects.find((effect) => effect.kind === 'damage');
        const now = combat ? cardDamageNow(card, combat) : null;
        const changed = printed?.kind === 'damage' && now !== null && now !== printed.amount;
        const damageNote = changed ? ` Deals ${now} damage now.` : '';
        const cost = run ? cardCost(run, card) : card.cost;
        return (
          <li key={keys[handIndex]} className={classes.join(' ')} style={style}>
            <div className="hand__card">
              <Card card={card} cost={cost} />
            </div>
            {changed ? (
              <span
                className={now > (printed?.amount ?? 0) ? 'hand__now hand__now--up' : 'hand__now'}
                data-testid="card-damage-now"
                aria-hidden="true"
              >
                {now}
              </span>
            ) : null}
            <button
              type="button"
              className="hand__hit"
              aria-label={`${card.name}: ${card.text} Cost ${cost}.${damageNote}${combo ? ' Combo!' : ''}`}
              aria-pressed={needsTarget ? selected === handIndex : undefined}
              disabled={!play}
              onClick={() => onCardClick(handIndex)}
            />
          </li>
        );
      })}
    </ol>
  );
}
