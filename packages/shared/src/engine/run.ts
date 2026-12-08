// The run: the public entry points that turn a seed and a list of actions into game states
// (TODO.md, Reference R4).
import { combatActions, endTurn, playCard, startCombat } from './combat.ts';
import { TEST_FIGHT_ENEMIES } from './content/enemies.ts';
import { MAX_ACTIONS } from './content/balance.ts';
import { DEFS } from './defs.ts';
import { generateDungeon } from './dungeon.ts';
import { mapActions, move } from './explore.ts';
import { summarize } from './score.ts';
import { pickReward, rewardActions, shrineActions, useShrine } from './sites.ts';
import type { Defs } from './defs.ts';
import { createRng, pick } from './rng.ts';
import { fieldActions, useCard } from './field.ts';
import { tickMap } from './hazards.ts';
import { forgeActions, fuse, leaveForge } from './forge.ts';
import { buyCard, buyCharm, leaveShop, rerollShop, shopActions } from './shop.ts';
import { checkModifiers } from './hooks.ts';
import { cloneRun, newRun } from './state.ts';
import type { Action, ApplyResult, EngineError, RunState, SimResult } from './types.ts';

/**
 * Starts a run of the dungeon generated from `seed`, under the day's `modifiers` (task O3-A1).
 * Throws on an unknown or repeated modifier id, or more than MAX_MODIFIERS of them.
 */
export function createRun(seed: string, modifiers: readonly string[] = []): RunState {
  checkModifiers(modifiers);
  return newRun(seed, generateDungeon(seed), modifiers.slice());
}

/** The test fight's only site. */
const TEST_FIGHT_NODE = 'n0';

/**
 * Phase 1 helper: a run already in combat against one enemy, chosen by the seed on the
 * site's `encounters` stream. The dungeon is one floor tile holding a boss site, with the
 * player standing on it, so winning the fight wins the run. The rest is a new run: full HP,
 * the starter deck shuffled on the `shuffle` stream, and turn 1 dealt.
 */
export function createTestFight(seed: string): RunState {
  const enemyId = pick(createRng(seed, `encounters:${TEST_FIGHT_NODE}`), TEST_FIGHT_ENEMIES);
  const state = newRun(seed, {
    seed,
    width: 3,
    height: 3,
    tiles: ['###', '#.#', '###'],
    start: { x: 1, y: 1 },
    nodes: [{ id: TEST_FIGHT_NODE, x: 1, y: 1, type: 'boss' }],
    encounters: { [TEST_FIGHT_NODE]: [enemyId] },
    rewards: {},
    crates: [],
    roamers: [],
  });
  startCombat(state, TEST_FIGHT_NODE, DEFS);
  return state;
}

/** Every action that `applyAction` would accept in this state. */
export function legalActions(state: RunState): Action[] {
  return legalActionsWith(state, DEFS);
}

/** `legalActions` with the content tables passed in, as for `applyActionWith`. */
export function legalActionsWith(state: RunState, defs: Defs): Action[] {
  switch (state.phase) {
    case 'ended':
      return [];
    case 'combat':
      return combatActions(state, defs);
    case 'map':
      return [...mapActions(state, defs), ...fieldActions(state, defs)];
    case 'reward':
      return rewardActions(state);
    case 'shrine':
      return shrineActions(state);
    case 'shop':
      return shopActions(state);
    case 'forge':
      return forgeActions(state, defs);
  }
}

/** Applies one action. Never changes `state`; returns a new state or an error. */
export function applyAction(state: RunState, action: Action): ApplyResult {
  return applyActionWith(state, action, DEFS);
}

/**
 * `applyAction` with the content tables passed in. The public API always uses the real
 * content; rule tests pass small tables of their own.
 */
export function applyActionWith(state: RunState, action: Action, defs: Defs): ApplyResult {
  if (state.phase === 'ended') {
    return { ok: false, error: { code: 'RUN_ENDED', message: 'The run is over' } };
  }
  const next = cloneRun(state);
  const error = dispatch(next, action, defs);
  return error ? { ok: false, error } : { ok: true, state: next };
}

/** Changes `state` (a copy) by one action, or returns why the action is refused. */
function dispatch(state: RunState, action: Action, defs: Defs): EngineError | null {
  if (typeof action !== 'object' || action === null) return refuse('An action must be an object');
  switch (action.type) {
    case 'playCard':
      if (state.phase !== 'combat') return wrongPhase(action.type, state);
      return playCard(state, action.handIndex, action.target, defs);
    case 'endTurn':
      if (state.phase !== 'combat') return wrongPhase(action.type, state);
      return endTurn(state, defs);
    case 'move':
      if (state.phase !== 'map') return wrongPhase(action.type, state);
      return afterMapAction(state, move(state, action.dir, defs), defs);
    case 'useCard':
      if (state.phase !== 'map') return wrongPhase(action.type, state);
      return afterMapAction(state, useCard(state, action.deckIndex, action.dir, defs), defs);
    case 'pickReward':
      if (state.phase !== 'reward') return wrongPhase(action.type, state);
      return pickReward(state, action.choice);
    case 'shrine':
      if (state.phase !== 'shrine') return wrongPhase(action.type, state);
      return useShrine(state, action);
    case 'buyCard':
      if (state.phase !== 'shop') return wrongPhase(action.type, state);
      return buyCard(state, action.index);
    case 'buyCharm':
      if (state.phase !== 'shop') return wrongPhase(action.type, state);
      return buyCharm(state, action.index);
    case 'rerollShop':
      if (state.phase !== 'shop') return wrongPhase(action.type, state);
      return rerollShop(state);
    case 'leaveShop':
      if (state.phase !== 'shop') return wrongPhase(action.type, state);
      return leaveShop(state);
    case 'fuse':
      if (state.phase !== 'forge') return wrongPhase(action.type, state);
      return fuse(state, action.first, action.second, defs);
    case 'leaveForge':
      if (state.phase !== 'forge') return wrongPhase(action.type, state);
      return leaveForge(state);
    default:
      return refuse(`Unknown action type "${String((action as { type?: unknown }).type)}"`);
  }
}

/** Task O6-A2: an accepted map action that leaves the player on the map ticks the map. */
function afterMapAction(state: RunState, error: EngineError | null, defs: Defs) {
  if (error === null && state.phase === 'map') tickMap(state, defs);
  return error;
}

function refuse(message: string): EngineError {
  return { code: 'ILLEGAL_ACTION', message };
}

function wrongPhase(type: Action['type'], state: RunState): EngineError {
  return refuse(`"${type}" is not allowed in the ${state.phase} phase`);
}

/**
 * Replays a whole run from its seed and action list (task P2-A7): creates the run and applies
 * each action in order. Stops at the first refused action, or at index MAX_ACTIONS when there
 * are more actions than that, with `ok: false` and the index. Otherwise returns the final state
 * and, if the run has ended, its result. `modifiers` are the day's, as for createRun.
 */
export function simulate(
  seed: string,
  actions: Action[],
  modifiers: readonly string[] = [],
): SimResult {
  let state = createRun(seed, modifiers);
  for (let index = 0; index < actions.length; index++) {
    if (index >= MAX_ACTIONS) {
      const message = `A run has at most ${MAX_ACTIONS} actions`;
      return { ok: false, error: { code: 'TOO_MANY_ACTIONS', message }, atIndex: index };
    }
    const result = applyAction(state, actions[index] as Action);
    if (!result.ok) return { ok: false, error: result.error, atIndex: index };
    state = result.state;
  }
  return { ok: true, state, result: state.phase === 'ended' ? summarize(state) : null };
}
