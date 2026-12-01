// Plays a whole run on the real engine for server tests (tasks P2-B2 and P2-B3).
import { applyAction, createRun, legalActions } from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';

/** Plays a run to its end: first site-ward move on the map, first playable card in combat. */
export function playRun(seed: string): { actions: Action[]; final: RunState } {
  let state = createRun(seed);
  const actions: Action[] = [];
  while (state.phase !== 'ended') {
    const legal = legalActions(state);
    let action: Action;
    if (state.phase === 'combat') {
      action = legal.find((a) => a.type === 'playCard') ?? { type: 'endTurn' };
    } else if (state.phase === 'map') {
      action = towardSite(state) ?? legal[0]!;
    } else {
      action = legal[0]!; // reward: offer 0; shrine: heal
    }
    const result = applyAction(state, action);
    if (!result.ok) throw new Error(result.error.message);
    actions.push(action);
    state = result.state;
  }
  return { actions, final: state };
}

/** The first move of a shortest walk to the nearest uncleared site, gates treated as walls. */
function towardSite(state: RunState): Action | null {
  const { width, tiles, nodes } = state.dungeon;
  const goals = new Set(
    nodes.filter((n) => !state.cleared.includes(n.id)).map((n) => n.y * width + n.x),
  );
  const steps = [
    ['N', 0, -1],
    ['E', 1, 0],
    ['S', 0, 1],
    ['W', -1, 0],
  ] as const;
  const first = new Map<number, Action>();
  const seen = new Set([state.pos.y * width + state.pos.x]);
  const queue = [[state.pos.x, state.pos.y] as const];
  while (queue.length > 0) {
    const [x, y] = queue.shift()!;
    for (const [dir, dx, dy] of steps) {
      const nx = x + dx;
      const ny = y + dy;
      const key = ny * width + nx;
      const tile = tiles[ny]?.[nx];
      const open = tile === '.' || state.openedGates.includes(key);
      if (!open || seen.has(key)) continue;
      seen.add(key);
      const move: Action = first.get(y * width + x) ?? { type: 'move', dir };
      first.set(key, move);
      if (goals.has(key)) return move;
      queue.push([nx, ny]);
    }
  }
  return null;
}
