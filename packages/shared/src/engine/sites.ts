// The two non-fight choices of a run: picking a reward after a fight (task P2-A4) and using a
// shrine (task P2-A5). TODO.md, Reference R3 "Rewards" and "Shrine".
//
// Like combat.ts, these change the working copy of the run state that applyAction made.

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
