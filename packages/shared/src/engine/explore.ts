// Walking the dungeon and opening gates (tasks P2-A3 and P2-A11; TODO.md, Reference R3
// "Dungeon" and decision 9).
//
// Like combat.ts, every function here changes the working copy of the run state it is given;
// applyAction (run.ts) makes that copy first (R2 rule 6). The dungeon itself is never written:
// cleared sites are listed in `cleared` and opened gates in `openedGates`.
import { startCombat } from './combat.ts';
import { openShop } from './shop.ts';
import { GATE_TAG_CARDS } from './content/balance.ts';
import { cardDef } from './defs.ts';
import type { Defs } from './defs.ts';
import { gateTag, WALL } from './tiles.ts';
import type { Action, EngineError, MapNode, RunState, Tag } from './types.ts';

type Direction = Extract<Action, { type: 'move' }>['dir'];

/** The four moves, in the order legalActions lists them. */
export const DIRECTIONS: readonly Direction[] = ['N', 'E', 'S', 'W'];

export const STEP: Readonly<Record<Direction, { dx: number; dy: number }>> = {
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

/** How many cards in the deck carry `tag`. A card with two tags counts for both. */
export function tagCount(state: RunState, tag: Tag, defs: Defs): number {
  return state.deck.filter((id) => cardDef(defs, id).tags.includes(tag)).length;
}

/**
 * The tile the player would step onto, or why the move is refused. `gate` is the tile index of
 * a closed gate the move opens, or null.
 */
function destination(
  state: RunState,
  dir: unknown,
  defs: Defs,
): { x: number; y: number; gate: number | null } | EngineError {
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
  const tag = tile === undefined ? null : gateTag(tile);
  const index = y * width + x;
  if (tag === null || state.openedGates.includes(index)) return { x, y, gate: null };
  // R3 decision 9: a gate opens, at no cost, for a deck holding GATE_TAG_CARDS cards of its tag.
  const held = tagCount(state, tag, defs);
  if (held < GATE_TAG_CARDS) {
    return illegal(`This gate opens for ${GATE_TAG_CARDS} ${tag} cards; the deck holds ${held}`);
  }
  return { x, y, gate: index };
}

/**
 * Moves the player one tile. Into a closed gate this is legal only when the deck holds
 * GATE_TAG_CARDS cards of the gate's tag; the gate then opens for good and the player steps on.
 * Onto an uncleared fight, elite, or boss site this starts that fight; onto an uncleared shrine
 * it opens the shrine. A cleared site is plain floor.
 */
export function move(state: RunState, dir: unknown, defs: Defs): EngineError | null {
  const target = destination(state, dir, defs);
  if ('code' in target) return target;
  // An opened gate is floor for the rest of the run.
  if (target.gate !== null) state.openedGates.push(target.gate);
  state.pos = { x: target.x, y: target.y };
  state.stats.steps += 1;
  const site = siteAt(state, target.x, target.y);
  if (!site || state.cleared.includes(site.id)) return null;
  if (site.type === 'shrine') state.phase = 'shrine';
  else if (site.type === 'merchant') openShop(state, site.id);
  else if (site.type === 'forge') state.phase = 'forge';
  else startCombat(state, site.id, defs);
  return null;
}

/** Every legal move from the player's tile, in N, E, S, W order. */
export function mapActions(state: RunState, defs: Defs): Action[] {
  return DIRECTIONS.filter((dir) => !('code' in destination(state, dir, defs))).map(
    (dir): Action => ({ type: 'move', dir }),
  );
}
