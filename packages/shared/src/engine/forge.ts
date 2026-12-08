// The forge (task O2-A1). Moving onto an uncleared forge opens it. `fuse` replaces two deck cards
// with the result of a tag-pair recipe (content/fusions.ts); `leaveForge` walks away. Either
// clears the site and returns to the map. Like the other rule files, these change the working
// copy of the run state.
import { MIN_DECK_SIZE } from './content/balance.ts';
import { FUSION_CARDS, RECIPES } from './content/fusions.ts';
import { cardDef } from './defs.ts';
import type { Defs } from './defs.ts';
import { siteAt } from './explore.ts';
import type { Action, EngineError, RunState } from './types.ts';

function illegal(message: string): EngineError {
  return { code: 'ILLEGAL_ACTION', message };
}

function isIndex(value: unknown, length: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < length;
}

/** The card two cards fuse into, or null when no recipe takes them. Order does not matter. */
export function fusionResult(defs: Defs, first: string, second: string): string | null {
  if (FUSION_CARDS[first] || FUSION_CARDS[second]) return null;
  const a = cardDef(defs, first).tags;
  const b = cardDef(defs, second).tags;
  for (const { tags, result } of RECIPES) {
    const [x, y] = tags;
    if ((a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x))) return result;
  }
  return null;
}

/** The uncleared forge the player is standing on. Rule code calls this only in phase forge. */
function currentForge(state: RunState): string {
  const site = siteAt(state, state.pos.x, state.pos.y);
  if (!site || site.type !== 'forge') throw new Error('The player is not at a forge');
  return site.id;
}

function leave(state: RunState): void {
  state.cleared.push(currentForge(state));
  state.nodesCleared += 1;
  state.phase = 'map';
}

/**
 * Fuses the deck cards at `first` and `second` (first < second): both leave the deck and the
 * recipe's result joins it. Refused for a bad pair of indexes, a pair with no recipe, or a deck
 * that would fall below MIN_DECK_SIZE.
 */
export function fuse(
  state: RunState,
  first: unknown,
  second: unknown,
  defs: Defs,
): EngineError | null {
  if (!isIndex(first, state.deck.length) || !isIndex(second, state.deck.length)) {
    return illegal('Both cards must be in the deck');
  }
  if (first >= second) return illegal('Name the two cards in deck order, first < second');
  if (state.deck.length - 1 < MIN_DECK_SIZE) {
    return illegal(`The deck cannot go below ${MIN_DECK_SIZE} cards`);
  }
  const result = fusionResult(defs, state.deck[first] as string, state.deck[second] as string);
  if (result === null) return illegal('No recipe fuses those two cards');
  state.deck.splice(second, 1);
  state.deck.splice(first, 1);
  state.deck.push(result);
  leave(state);
  return null;
}

/** Leaves the forge without fusing. */
export function leaveForge(state: RunState): EngineError | null {
  leave(state);
  return null;
}

/** Every pair the forge can fuse, in deck order, then leaving. */
export function forgeActions(state: RunState, defs: Defs): Action[] {
  const actions: Action[] = [];
  if (state.deck.length - 1 >= MIN_DECK_SIZE) {
    for (let first = 0; first < state.deck.length; first++) {
      for (let second = first + 1; second < state.deck.length; second++) {
        const a = state.deck[first] as string;
        const b = state.deck[second] as string;
        if (fusionResult(defs, a, b) !== null) actions.push({ type: 'fuse', first, second });
      }
    }
  }
  actions.push({ type: 'leaveForge' });
  return actions;
}
