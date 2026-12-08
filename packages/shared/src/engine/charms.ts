// Taking a charm (task O1-A3): three slots, no duplicates. A charm with `maxHp` raises max HP
// and heals by the same amount when taken. Changes the working copy of the run state.
import { CHARM_SLOTS } from './content/economy.ts';
import { charmDef } from './hooks.ts';
import type { EngineError, RunState } from './types.ts';

/** Why the run cannot take this charm now, or null when it can. */
export function charmRefusal(state: RunState, id: string): EngineError | null {
  if (state.charms.includes(id)) {
    return { code: 'ILLEGAL_ACTION', message: `${charmDef(id).name} is already held` };
  }
  if (state.charms.length >= CHARM_SLOTS) {
    return { code: 'ILLEGAL_ACTION', message: `All ${CHARM_SLOTS} charm slots are full` };
  }
  return null;
}

/** Takes the charm `id`, or returns why it cannot. */
export function addCharm(state: RunState, id: string): EngineError | null {
  const refusal = charmRefusal(state, id);
  if (refusal) return refusal;
  const def = charmDef(id);
  state.charms.push(id);
  if (def.maxHp) {
    state.maxHp += def.maxHp;
    state.hp += def.maxHp;
  }
  return null;
}
