// Which charms just did something (task O1-C1), so the charm bar can make them glow. Pure
// presentation: it compares the state before and after one action and asks which hook moments
// happened; it never works out what a charm changed (the engine already did that).
import { CHARMS } from '@daily-delve/shared';
import type { Action, Hooks, RunState } from '@daily-delve/shared';

/** The hook moments one action set off. */
export function firedHooks(before: RunState, action: Action, after: RunState): Set<keyof Hooks> {
  const fired = new Set<keyof Hooks>();
  if (before.phase !== 'combat' && after.phase === 'combat') fired.add('onFightStart');
  const turnBefore = before.combat?.turn ?? 0;
  if (after.phase === 'combat' && (after.combat?.turn ?? 0) > turnBefore) fired.add('onTurnStart');
  if (action.type === 'playCard') fired.add('onCardPlayed');
  if (after.hp < before.hp && before.phase === 'combat') fired.add('onDamageTaken');
  if (after.gold > before.gold) fired.add('onGoldGained');
  if (after.phase === 'shop' && before.phase !== 'shop') fired.add('onShopOpen');
  if (action.type === 'rerollShop') fired.add('onShopReroll');
  return fired;
}

/** The held charms with a hook on one of the moments this action set off, in slot order. */
export function charmTriggers(before: RunState, action: Action, after: RunState): string[] {
  const fired = firedHooks(before, action, after);
  return after.charms.filter((id) => {
    const hooks = CHARMS[id]?.hooks ?? {};
    return (Object.keys(hooks) as (keyof Hooks)[]).some((moment) => fired.has(moment));
  });
}
