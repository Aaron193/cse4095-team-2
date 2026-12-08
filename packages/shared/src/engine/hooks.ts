// The hook system (task O1-A3): charms, and the day's modifiers (task O3-A1), are data entries
// with hooks (types.ts, Hooks). Rule code asks for the total of one hook field across every
// active source; the totals are plain integer sums, so the order sources were taken in never
// matters. The numbers are then applied through calc.ts like every other change (R2 rule 7).
import { CHARMS } from './content/charms.ts';
import type { CharmDef, Hooks, RunState } from './types.ts';

/** The definition of a charm id. A missing id is a content bug, never a player mistake. */
export function charmDef(id: string): CharmDef {
  const def = CHARMS[id];
  if (!def) throw new Error(`Unknown charm id "${id}"`);
  return def;
}

/** The hooks of every active source: the run's charms, in the order taken. */
export function activeHooks(state: Pick<RunState, 'charms'>): Hooks[] {
  return state.charms.map((id) => charmDef(id).hooks);
}

/** The sum of one hook number across every active source; 0 when none sets it. */
export function hookTotal(
  state: Pick<RunState, 'charms'>,
  read: (hooks: Hooks) => number | undefined,
): number {
  let total = 0;
  for (const hooks of activeHooks(state)) total += read(hooks) ?? 0;
  return total;
}
