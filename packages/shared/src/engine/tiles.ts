// The tile characters of Dungeon.tiles (TODO.md, Reference R4) and the gate rule's tags (R3,
// decision 9): brambles open for Fire, water for Frost, bars for Poison.
import type { Tag } from './types.ts';

export const WALL = '#';
export const FLOOR = '.';

/** The gate tile for each tag. */
export const GATE_TILE: Readonly<Record<Tag, string>> = { Fire: 'B', Frost: '~', Poison: 'R' };

/** The tag that opens a gate tile, or null when the tile is not a gate. */
export function gateTag(tile: string): Tag | null {
  if (tile === GATE_TILE.Fire) return 'Fire';
  if (tile === GATE_TILE.Frost) return 'Frost';
  if (tile === GATE_TILE.Poison) return 'Poison';
  return null;
}

/** Task O6-A2: hazard tiles. A spike trap can be walked over; a vent and an unfilled pit cannot. */
export const SPIKE = '^';
export const VENT = 'V';
export const PIT = 'P';
