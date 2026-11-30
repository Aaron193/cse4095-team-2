// The two non-fight choices of a run: picking a reward after a fight (task P2-A4) and using a
// shrine (task P2-A5). TODO.md, Reference R3 "Rewards" and "Shrine".
//
// Like combat.ts, these change the working copy of the run state that applyAction made.

import { MIN_DECK_SIZE, SHRINE_HEAL_PERCENT } from './content/balance.ts';
import { siteAt } from './explore.ts';
import type { Action, EngineError, RunState } from './types.ts';

function illegal(message: string): EngineError {
  return { code: 'ILLEGAL_ACTION', message };
}

function isIndex(value: unknown, length: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < length;
}

/** Adds the offered card at `choice` to the deck, or skips with `null`; then back to the map. */
export function pickReward(state: RunState, choice: unknown): EngineError | null {
  const offers = state.rewardOffers ?? [];
  if (choice !== null && !isIndex(choice, offers.length)) {
    return illegal(`There is no reward at index ${String(choice)}`);
  }
  if (choice !== null) state.deck.push(offers[choice] as string);
  state.rewardOffers = null;
  state.phase = 'map';
  return null;
}

/** Each offer by index, then the skip. */
export function rewardActions(state: RunState): Action[] {
  const actions: Action[] = (state.rewardOffers ?? []).map((_, choice): Action => ({
    type: 'pickReward',
    choice,
  }));
  actions.push({ type: 'pickReward', choice: null });
  return actions;
}

/** The uncleared shrine the player is standing on. Rule code calls this only in phase shrine. */
function currentShrine(state: RunState): string {
  const site = siteAt(state, state.pos.x, state.pos.y);
  if (!site || site.type !== 'shrine') throw new Error('The player is not at a shrine');
  return site.id;
}

/**
 * Uses the shrine (R3, Shrine): `heal` restores SHRINE_HEAL_PERCENT of max HP, rounded down and
 * not above max HP; `remove` takes the card at `deckIndex` out of the deck, refused when the deck
 * is already at MIN_DECK_SIZE. Either way the shrine is cleared and the run returns to the map.
 */
export function useShrine(state: RunState, action: unknown): EngineError | null {
  const { choice, deckIndex } = action as { choice?: unknown; deckIndex?: unknown };
  if (choice === 'heal') {
    const heal = Math.floor((state.maxHp * SHRINE_HEAL_PERCENT) / 100);
    state.hp = Math.min(state.maxHp, state.hp + heal);
  } else if (choice === 'remove') {
    if (state.deck.length <= MIN_DECK_SIZE) {
      return illegal(`The deck cannot go below ${MIN_DECK_SIZE} cards`);
    }
    if (!isIndex(deckIndex, state.deck.length)) {
      return illegal(`There is no card at deck index ${String(deckIndex)}`);
    }
    state.deck.splice(deckIndex, 1);
  } else {
    return illegal(`Unknown shrine choice "${String(choice)}"`);
  }
  state.cleared.push(currentShrine(state));
  state.nodesCleared += 1;
  state.phase = 'map';
  return null;
}

/** Heal, then each card the shrine may remove, in deck order. */
export function shrineActions(state: RunState): Action[] {
  const actions: Action[] = [{ type: 'shrine', choice: 'heal' }];
  if (state.deck.length > MIN_DECK_SIZE) {
    state.deck.forEach((_, deckIndex) => {
      actions.push({ type: 'shrine', choice: 'remove', deckIndex });
    });
  }
  return actions;
}
