// Moving on the dungeon screen (task P2-C2; Docs/screens.md, Dungeon). Which directions are
// open comes from `legalActions`; this file only maps keys and clicks to directions and says
// what a tile is. The engine decides every move.
import { CARDS, legalActions, spikesUp, ventsOn } from '@daily-delve/shared';
import type { Action, RunState, Tag } from '@daily-delve/shared';
import { crateAt, nextClock, roamerAt, siteAt, tileKind } from './render.ts';
import type { TileKind } from './render.ts';

export type Direction = Extract<Action, { type: 'move' }>['dir'];

/**
 * R3 balance constant `GATE_TAG_CARDS`: a gate opens for a deck holding this many cards of its
 * tag. `@daily-delve/shared` does not export the balance constants (R4), so the hint repeats
 * it; keep it equal to `content/balance.ts`. The engine alone decides whether a gate opens.
 */
export const GATE_TAG_CARDS = 4;

/** Arrow keys and WASD, either case. */
export const KEY_DIRECTIONS: Readonly<Record<string, Direction>> = {
  ArrowUp: 'N',
  ArrowRight: 'E',
  ArrowDown: 'S',
  ArrowLeft: 'W',
  w: 'N',
  d: 'E',
  s: 'S',
  a: 'W',
  W: 'N',
  D: 'E',
  S: 'S',
  A: 'W',
};

export const DIRECTION_NAMES: Readonly<Record<Direction, string>> = {
  N: 'North',
  E: 'East',
  S: 'South',
  W: 'West',
};

const STEP: Readonly<Record<Direction, { dx: number; dy: number }>> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

/** The directions `legalActions` allows from here. */
export function legalMoves(state: RunState): Set<Direction> {
  const moves = new Set<Direction>();
  if (state.phase !== 'map') return moves;
  for (const action of legalActions(state)) if (action.type === 'move') moves.add(action.dir);
  return moves;
}

/** The direction from the player's tile to (x, y), when that tile is next to it. */
export function directionTo(pos: { x: number; y: number }, x: number, y: number): Direction | null {
  for (const dir of ['N', 'E', 'S', 'W'] as const) {
    if (pos.x + STEP[dir].dx === x && pos.y + STEP[dir].dy === y) return dir;
  }
  return null;
}

/** How many cards in the deck carry `tag`. A card with two tags counts for both. */
export function tagCount(deck: readonly string[], tag: Tag): number {
  return deck.filter((id) => CARDS[id]?.tags.includes(tag)).length;
}

const GATES: Partial<Record<TileKind, { name: string; tag: Tag }>> = {
  brambles: { name: 'Brambles', tag: 'Fire' },
  water: { name: 'Water', tag: 'Frost' },
  bars: { name: 'Bars', tag: 'Poison' },
};

/** Task O6-C1: what each hazard does, as of the clock after the next move. */
const HAZARD_HINTS: Partial<Record<TileKind, (clock: number) => string>> = {
  spikes: (clock) =>
    `Spike trap, ${spikesUp(clock) ? 'up' : 'down'} after your next move. ` +
    'It is up for 2 moves in 4, and standing on it then costs 2 HP.',
  vent: (clock) =>
    `Gas vent, ${ventsOn(clock) ? 'puffing' : 'quiet'} after your next move. ` +
    'It puffs for 3 moves in 6, costing 1 HP to anyone on the 8 tiles around it.',
  pit: () => 'Pit. Too wide to cross until a crate is pushed in.',
  filledPit: () => 'Filled pit. A crate fills it; safe to walk on.',
};

const SITE_NAMES = {
  fight: 'Fight',
  elite: 'Elite',
  shrine: 'Shrine',
  boss: 'Boss',
  merchant: 'Merchant',
  forge: 'Forge',
} as const;

/** What the tile at (x, y) is, in words, for the hover hint. */
export function describeTile(state: RunState, x: number, y: number): string {
  const { dungeon } = state;
  if (x < 0 || y < 0 || x >= dungeon.width || y >= dungeon.height) return '';
  if (x === state.pos.x && y === state.pos.y) return 'You are here.';
  const site = siteAt(state, x, y);
  if (site) {
    const cleared = state.cleared.includes(site.id);
    return `${SITE_NAMES[site.type]} site ${site.id}${cleared ? ', cleared' : ''}.`;
  }
  const roamer = roamerAt(state, x, y);
  if (roamer?.kind === 'slime') {
    return 'Slime. It creeps toward you when you are near. Touching it starts a fight.';
  }
  if (roamer?.kind === 'bat') return 'Bat. It flies back and forth. Touching it starts a fight.';
  if (crateAt(state, x, y))
    return 'Crate. Walk into it to push it. A crate pushed into a pit fills it.';
  const raw = tileKind({ ...state, openedGates: [] }, x, y);
  const hazard = HAZARD_HINTS[raw];
  if (hazard) return hazard(nextClock(state));
  const gate = GATES[raw];
  if (gate) {
    if (tileKind(state, x, y) === 'floor') return `${gate.name}, opened.`;
    const held = tagCount(state.deck, gate.tag);
    return `${gate.name}. Opens with ${GATE_TAG_CARDS} ${gate.tag} cards. You hold ${held}.`;
  }
  if (raw === 'wall') return 'Wall.';
  if (x === dungeon.start.x && y === dungeon.start.y) return 'The start.';
  return 'Floor.';
}
