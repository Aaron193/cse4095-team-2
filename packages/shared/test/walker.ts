// Test helpers that play whole runs on the real content (tasks P2-A7 and P2-A10).
import { applyAction, legalActions } from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';
import { GATE_TAG_CARDS, MAX_ACTIONS } from '../src/engine/content/balance.ts';
import { DEFS } from '../src/engine/defs.ts';
import { tagCount } from '../src/engine/explore.ts';
import { nextInt } from '../src/engine/rng.ts';
import type { RngState } from '../src/engine/rng.ts';
import { gateTag } from '../src/engine/tiles.ts';

const STEPS = [
  ['N', 0, -1],
  ['E', 1, 0],
  ['S', 0, 1],
  ['W', -1, 0],
] as const;

/** Whether the player could stand on a tile, gates and hazards (task O6-A2) included. */
function passable(state: RunState, x: number, y: number): boolean {
  const { width, height, tiles } = state.dungeon;
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const tile = tiles[y]![x]!;
  const index = y * width + x;
  if (tile === '#' || tile === 'V' || state.field.crates.includes(index)) return false;
  if (tile === 'P') return state.field.filled.includes(index);
  const tag = gateTag(tile);
  if (tag === null || state.openedGates.includes(y * width + x)) return true;
  return tagCount(state, tag, DEFS) >= GATE_TAG_CARDS;
}

/** The first move of a shortest path to the nearest uncleared site, or null if none is reachable. */
export function towardNearestSite(state: RunState): Action | null {
  const { width } = state.dungeon;
  const targets = new Set(
    state.dungeon.nodes.filter((n) => !state.cleared.includes(n.id)).map((n) => n.y * width + n.x),
  );
  const first = new Map<number, Action>();
  const seen = new Set([state.pos.y * width + state.pos.x]);
  const queue: [number, number][] = [[state.pos.x, state.pos.y]];
  while (queue.length > 0) {
    const [x, y] = queue.shift()!;
    for (const [dir, dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      const key = ny * width + nx;
      if (seen.has(key) || !passable(state, nx, ny)) continue;
      seen.add(key);
      const move: Action = first.get(y * width + x) ?? { type: 'move', dir };
      first.set(key, move);
      if (targets.has(key)) return move;
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** A simple player: heads for the nearest site, plays the first playable card, takes offer 0. */
export function scriptedAction(state: RunState): Action {
  const legal = legalActions(state);
  switch (state.phase) {
    case 'map':
      return towardNearestSite(state) ?? legal[0]!;
    case 'combat':
      return legal.find((a) => a.type === 'playCard') ?? { type: 'endTurn' };
    case 'reward':
      return { type: 'pickReward', choice: 0 };
    case 'shrine':
      return { type: 'shrine', choice: 'heal' };
    case 'shop':
      return { type: 'leaveShop' };
    case 'forge':
      return { type: 'leaveForge' };
    case 'ended':
      throw new Error('The run has ended');
  }
}

/** A random player: on the map it heads for a site three times in four, else any legal action. */
export function randomAction(state: RunState, rng: RngState): Action {
  const legal = legalActions(state);
  if (state.phase === 'map' && nextInt(rng, 4) !== 0) {
    const toward = towardNearestSite(state);
    if (toward) return toward;
  }
  return legal[nextInt(rng, legal.length)]!;
}

/**
 * Plays a run to its end (or MAX_ACTIONS) with `choose`, returning every state and action.
 * `prepare` runs on each state before it is passed to applyAction, for example to freeze it.
 */
export function playOut(
  start: RunState,
  choose: (state: RunState) => Action,
  prepare: (state: RunState) => RunState = (s) => s,
): { states: RunState[]; actions: Action[] } {
  const states = [start];
  const actions: Action[] = [];
  let state = start;
  while (state.phase !== 'ended' && actions.length < MAX_ACTIONS) {
    const action = choose(state);
    const result = applyAction(prepare(state), action);
    if (!result.ok) throw new Error(`refused ${JSON.stringify(action)}: ${result.error.message}`);
    actions.push(action);
    state = result.state;
    states.push(state);
  }
  return { states, actions };
}
