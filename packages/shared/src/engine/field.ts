// Field cards (task O6-A1; TODO.md, Reference R3 "Field cards"). A card with a `field` effect
// can be used on the map, aimed at the tile next to the player: Fire burns brambles, Frost
// freezes water, Poison acid dissolves bars. A gate opened this way is open for the rest of the
// run, as one opened by the R3 count rule is. Each card id has its `charges` for the whole run,
// shared by its copies. A use that would change nothing is refused and costs no charge.
//
// Like the other rule files, these functions change the working copy applyAction made.
import { cardDef } from './defs.ts';
import type { Defs } from './defs.ts';
import { DIRECTIONS, STEP } from './explore.ts';
import { gateTag } from './tiles.ts';
import type { Action, CardDef, EngineError, FieldEffect, RunState, Tag } from './types.ts';

type UseCard = Extract<Action, { type: 'useCard' }>;

/** The gate each field effect opens. */
const OPENS: Readonly<Record<FieldEffect, Tag>> = { burn: 'Fire', freeze: 'Frost', acid: 'Poison' };

function illegal(message: string): EngineError {
  return { code: 'ILLEGAL_ACTION', message };
}

/** Uses left this run for a field card; 0 for a card with no field effect. */
export function fieldCharges(state: RunState, card: CardDef): number {
  if (!card.field) return 0;
  return Math.max(0, card.field.charges - (state.field.uses[card.id] ?? 0));
}

/** What a use would change: the tile index of a closed gate it opens, or why it is refused. */
function fieldTarget(state: RunState, card: CardDef, dir: unknown): { gate: number } | EngineError {
  if (!card.field) return illegal(`${card.name} cannot be used on the map`);
  if (typeof dir !== 'string' || !(DIRECTIONS as readonly string[]).includes(dir)) {
    return illegal(`Unknown direction "${String(dir)}"`);
  }
  if (fieldCharges(state, card) === 0) return illegal(`${card.name} has no charges left`);
  const { dx, dy } = STEP[dir as UseCard['dir']];
  const x = state.pos.x + dx;
  const y = state.pos.y + dy;
  const { width, height, tiles } = state.dungeon;
  const tile = x >= 0 && y >= 0 && x < width && y < height ? (tiles[y] as string)[x] : undefined;
  const index = y * width + x;
  const tag = tile === undefined ? null : gateTag(tile);
  if (tag === OPENS[card.field.effect] && !state.openedGates.includes(index)) {
    return { gate: index };
  }
  return illegal(`${card.name} would do nothing there`);
}

/** The card at a deck index, or why there is none. */
function deckCard(state: RunState, deckIndex: unknown, defs: Defs): CardDef | EngineError {
  if (typeof deckIndex !== 'number' || !Number.isInteger(deckIndex)) {
    return illegal('deckIndex must be a whole number');
  }
  const id = state.deck[deckIndex];
  if (id === undefined) return illegal(`There is no card at deck index ${deckIndex}`);
  return cardDef(defs, id);
}

/** Uses the field card at `deckIndex` on the tile in `dir`. */
export function useCard(
  state: RunState,
  deckIndex: unknown,
  dir: unknown,
  defs: Defs,
): EngineError | null {
  const card = deckCard(state, deckIndex, defs);
  if ('code' in card) return card;
  const target = fieldTarget(state, card, dir);
  if ('code' in target) return target;
  state.openedGates.push(target.gate);
  state.field.uses[card.id] = (state.field.uses[card.id] ?? 0) + 1;
  return null;
}

/** Every accepted field-card use, by deck index, then direction N, E, S, W. */
export function fieldActions(state: RunState, defs: Defs): Action[] {
  const actions: Action[] = [];
  state.deck.forEach((id, deckIndex) => {
    const card = cardDef(defs, id);
    if (!card.field) return;
    for (const dir of DIRECTIONS) {
      if (!('code' in fieldTarget(state, card, dir)))
        actions.push({ type: 'useCard', deckIndex, dir });
    }
  });
  return actions;
}
