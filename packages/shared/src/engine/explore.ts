// Walking the dungeon (task P2-A3; TODO.md, Reference R3 "Dungeon").
//
// Like combat.ts, every function here changes the working copy of the run state it is given;
// applyAction (run.ts) makes that copy first (R2 rule 6). The dungeon itself is never written:
// cleared sites are listed in `cleared` and opened gates in `openedGates`.
import { startCombat } from './combat.ts';
import type { Defs } from './defs.ts';
import { WALL } from './tiles.ts';
import type { Action, EngineError, MapNode, RunState } from './types.ts';

type Direction = Extract<Action, { type: 'move' }>['dir'];

/** The four moves, in the order legalActions lists them. */
export const DIRECTIONS: readonly Direction[] = ['N', 'E', 'S', 'W'];

const STEP: Readonly<Record<Direction, { dx: number; dy: number }>> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

function illegal(message: string): EngineError {
  return { code: 'ILLEGAL_ACTION', message };
}

/** The site on a tile, cleared or not. */
export function siteAt(state: RunState, x: number, y: number): MapNode | undefined {
  return state.dungeon.nodes.find((node) => node.x === x && node.y === y);
}

/** The tile the player would step onto, or why the move is refused. */
function destination(
  state: RunState,
  dir: unknown,
  _defs: Defs,
): { x: number; y: number } | EngineError {
  if (typeof dir !== 'string' || !(DIRECTIONS as readonly string[]).includes(dir)) {
    return illegal(`Unknown direction "${String(dir)}"`);
  }
  const { dx, dy } = STEP[dir as Direction];
  const x = state.pos.x + dx;
  const y = state.pos.y + dy;
  const { width, height, tiles } = state.dungeon;
  if (x < 0 || y < 0 || x >= width || y >= height) return illegal('That is the edge of the map');
  const tile = (tiles[y] as string)[x];
  if (tile === WALL) return illegal('A wall is in the way');
  if (tile !== '.') return illegal('A gate is in the way');
  return { x, y };
}

/**
 * Moves the player one tile. Onto an uncleared fight, elite, or boss site this starts that
 * fight; onto an uncleared shrine it opens the shrine. A cleared site is plain floor.
 */
export function move(state: RunState, dir: unknown, defs: Defs): EngineError | null {
  const target = destination(state, dir, defs);
  if ('code' in target) return target;
  state.pos = { x: target.x, y: target.y };
  state.stats.steps += 1;
  const site = siteAt(state, target.x, target.y);
  if (!site || state.cleared.includes(site.id)) return null;
  if (site.type === 'shrine') state.phase = 'shrine';
  else startCombat(state, site.id, defs);
  return null;
}

/** Every legal move from the player's tile, in N, E, S, W order. */
export function mapActions(state: RunState, defs: Defs): Action[] {
  return DIRECTIONS.filter((dir) => !('code' in destination(state, dir, defs))).map(
    (dir): Action => ({ type: 'move', dir }),
  );
}
