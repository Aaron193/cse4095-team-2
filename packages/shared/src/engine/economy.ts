// Gold (task O1-A1) and the prices charms change (task O1-A3). Every gold gain goes through
// gainGold, so onGoldGained hooks apply in one place. Like the rest of the rules, these change
// the working copy of the run state that applyAction made.
import { addCapped, adjust } from './calc.ts';
import { GOLD_CAP } from './content/economy.ts';
import { hookTotal } from './hooks.ts';
import type { RunState } from './types.ts';

/**
 * Adds `amount` gold, raised by onGoldGained hooks (rounded down), up to GOLD_CAP. Returns the
 * gold actually gained.
 */
export function gainGold(state: RunState, amount: number): number {
  const percent = hookTotal(state, (h) => h.onGoldGained?.percent);
  const gain = adjust({ base: amount, percent: percent === 0 ? [] : [100 + percent] });
  const before = state.gold;
  state.gold = addCapped(state.gold, gain, GOLD_CAP);
  return state.gold - before;
}

/** A merchant's price for a card whose base price is `base`, after onShopOpen hooks. */
export function shopCardPrice(state: RunState, base: number): number {
  return adjust({ base, add: [hookTotal(state, (h) => h.onShopOpen?.cardPrice)] });
}

/** What a reroll costs when its base cost is `base`, after onShopReroll hooks; never below 0. */
export function shopRerollCost(state: RunState, base: number): number {
  return adjust({ base, add: [hookTotal(state, (h) => h.onShopReroll?.cost)] });
}
