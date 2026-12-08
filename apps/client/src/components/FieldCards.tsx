// Field cards on the dungeon screen (task O6-C1). Lists the deck's field cards with the
// charges each has left. Aiming one shows, on the map and in words, which next tiles it would
// work on; only the uses `legalActions` allows can be dispatched, so the engine decides.
import { CARDS, fieldCharges, legalActions } from '@daily-delve/shared';
import type { Action, CardDef, FieldEffect, RunState } from '@daily-delve/shared';
import { DIRECTION_NAMES } from '../game/map/moves.ts';
import type { Direction } from '../game/map/moves.ts';
import { Button } from './ui/Button.tsx';
import './FieldCards.css';

type UseCard = Extract<Action, { type: 'useCard' }>;

const EFFECTS: Record<FieldEffect, { verb: string; target: string }> = {
  burn: { verb: 'Burns', target: 'brambles' },
  freeze: { verb: 'Freezes', target: 'water' },
  acid: { verb: 'Dissolves', target: 'bars' },
};

const STEP: Record<Direction, { dx: number; dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

/** One entry per field card id in the deck: its first deck index and the card. */
export function fieldCardsIn(state: RunState): { deckIndex: number; card: CardDef }[] {
  const seen = new Set<string>();
  const out: { deckIndex: number; card: CardDef }[] = [];
  state.deck.forEach((id, deckIndex) => {
    const card = CARDS[id];
    if (!card?.field || seen.has(id)) return;
    seen.add(id);
    out.push({ deckIndex, card });
  });
  return out;
}

/** The uses of a card id that legalActions allows, one per direction. */
export function aimedUses(state: RunState, cardId: string): UseCard[] {
  if (state.phase !== 'map') return [];
  const uses = new Map<Direction, UseCard>();
  for (const action of legalActions(state)) {
    if (action.type !== 'useCard' || state.deck[action.deckIndex] !== cardId) continue;
    if (!uses.has(action.dir)) uses.set(action.dir, action);
  }
  return [...uses.values()];
}

/** The tile a use in `dir` is aimed at. */
export function aimTile(state: RunState, dir: Direction): { x: number; y: number } {
  return { x: state.pos.x + STEP[dir].dx, y: state.pos.y + STEP[dir].dy };
}

export interface FieldCardsProps {
  state: RunState;
  /** The card id being aimed, or null. */
  aiming: string | null;
  onAim: (cardId: string | null) => void;
  /** Uses a field card. Left out, the list is read-only. */
  onUse?: (deckIndex: number, dir: Direction) => void;
}

export function FieldCards({ state, aiming, onAim, onUse }: FieldCardsProps) {
  const cards = fieldCardsIn(state);
  if (cards.length === 0) return null;
  return (
    <section className="field-cards" aria-labelledby="field-cards-title">
      <h2 className="field-cards__title" id="field-cards-title">
        Field cards
      </h2>
      <ul className="field-cards__list">
        {cards.map(({ card }) => {
          const left = fieldCharges(state, card);
          const effect = EFFECTS[card.field!.effect];
          const aimed = aiming === card.id;
          const uses = aimed ? aimedUses(state, card.id) : [];
          return (
            <li key={card.id} className="field-cards__card" aria-label={card.name}>
              <div className="field-cards__head">
                <span className="field-cards__name">{card.name}</span>
                <span className="field-cards__charges">
                  {left} {left === 1 ? 'charge' : 'charges'} left
                </span>
              </div>
              <p className="field-cards__text">
                {effect.verb} {effect.target} on the next tile.
              </p>
              {onUse ? (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-pressed={aimed}
                  disabled={left === 0}
                  onClick={() => onAim(aimed ? null : card.id)}
                >
                  {aimed ? 'Cancel' : `Aim ${card.name}`}
                </Button>
              ) : null}
              {aimed ? (
                <div className="field-cards__aim" role="group" aria-label={`Use ${card.name}`}>
                  {uses.length === 0 ? (
                    <p className="field-cards__preview">
                      No {effect.target} next to you to use it on.
                    </p>
                  ) : (
                    uses.map((use) => (
                      <Button
                        key={use.dir}
                        size="sm"
                        onClick={() => {
                          onUse?.(use.deckIndex, use.dir);
                          onAim(null);
                        }}
                      >
                        {effect.verb} the {effect.target} to the {DIRECTION_NAMES[use.dir]}
                      </Button>
                    ))
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
