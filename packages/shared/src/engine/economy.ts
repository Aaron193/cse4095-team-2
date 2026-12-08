// Gold (task O1-A1). Every gold gain goes through gainGold, so charms that change it
// (onGoldGained) apply in one place. Like the rest of the rules, it changes the working copy
// of the run state that applyAction made.
import { addCapped } from './calc.ts';
import { GOLD_CAP } from './content/economy.ts';
import type { RunState } from './types.ts';

/** Adds `amount` gold, up to GOLD_CAP. Returns the gold actually gained. */
export function gainGold(state: RunState, amount: number): number {
  const before = state.gold;
  state.gold = addCapped(state.gold, amount, GOLD_CAP);
  return state.gold - before;
}
