// Dungeon hazards and roaming enemies (task O6-A2; TODO.md, Reference R3 "Hazards"), ported
// from the prototype's engine.ts (prototypes/dungeon-puzzle/src/engine/engine.ts) and rewritten
// to R2.
//
// Tiles: a spike trap ('^') can be walked over and hurts while it is up; a gas vent ('V') is a
// wall that hurts the tiles around it while it puffs; a pit ('P') is a wall until a crate is
// pushed into it. Crates are walls the player pushes by walking into them. Two kinds of enemy
// roam the map: a slime chases a nearby player, a bat flies back and forth. Walking into a
// roamer, or a roamer walking into the player, starts a fight with it.
//
// The map ticks once after every accepted move or field-card use that leaves the player on the
// map: the clock goes up, the roamers act, then the hazards hurt. Hazards never take the player
// below 1 HP.
//
// Placement uses the `hazards` stream. A wall-like hazard (vent, pit, crate) never stands on or
// in front of a doorway, and is placed only where its room's floor stays in one piece, every
// site stays reachable from the start with the gates open, and the boss stays reachable with
// every gate closed. So a hazard never seals the dungeon or cuts one of its routes.
import { startCombat } from './combat.ts';
import {
  BATS,
  PITS_MAX,
  PITS_MIN,
  ROAMER_ENEMIES,
  ROAMER_MIN_DISTANCE,
  SLIMES_MAX,
  SLIMES_MIN,
  SLIME_SIGHT,
  SPIKES_MAX,
  SPIKES_MIN,
  SPIKE_CYCLE,
  SPIKE_DAMAGE,
  SPIKE_UP_TICKS,
  VENTS_MAX,
  VENTS_MIN,
  VENT_CYCLE,
  VENT_DAMAGE,
  VENT_ON_TICKS,
} from './content/hazards.ts';
import { ROOM_PITCH_X, ROOM_PITCH_Y } from './content/layout.ts';
import type { Defs } from './defs.ts';
import type { GridMap } from './map.ts';
import { createRng, nextInt, pick, shuffle } from './rng.ts';
import type { RngState } from './rng.ts';
import { FLOOR, gateTag, PIT, SPIKE, VENT, WALL } from './tiles.ts';
import type { Roamer, RunState } from './types.ts';

type Dir = Roamer['dir'];

const STEPS: readonly (readonly [Dir, number, number])[] = [
  ['N', 0, -1],
  ['E', 1, 0],
  ['S', 0, 1],
  ['W', -1, 0],
];

const OPPOSITE: Readonly<Record<Dir, Dir>> = { N: 'S', E: 'W', S: 'N', W: 'E' };

/**
 * Tile indexes reachable from `from` by orthogonal steps onto tiles that `open` accepts.
 * `from` itself is always included.
 */
export function flood(
  width: number,
  height: number,
  from: { x: number; y: number },
  open: (x: number, y: number) => boolean,
): Set<number> {
  const seen = new Set([from.y * width + from.x]);
  const queue = [from.y * width + from.x];
  for (let head = 0; head < queue.length; head++) {
    const key = queue[head] as number;
    const x = key % width;
    const y = (key - x) / width;
    for (const [, dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const next = ny * width + nx;
      if (seen.has(next) || !open(nx, ny)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

// ---------------------------------------------------------------------------------------------
// Placement

function between(rng: RngState, min: number, max: number): number {
  return min + nextInt(rng, max - min + 1);
}

/** Whether every site is reachable with gates open, and the boss with gates closed. */
function sealsNothing(map: GridMap, rows: string[][], walls: ReadonlySet<number>): boolean {
  const { width, height, start, nodes } = map;
  const open = (gates: boolean) => (x: number, y: number) => {
    const tile = (rows[y] as string[])[x] as string;
    if (tile === WALL || tile === VENT || tile === PIT || walls.has(y * width + x)) return false;
    return gates || gateTag(tile) === null;
  };
  const withGates = flood(width, height, start, open(true));
  if (!nodes.every((n) => withGates.has(n.y * width + n.x))) return false;
  const boss = nodes.find((n) => n.type === 'boss');
  return !boss || flood(width, height, start, open(false)).has(boss.y * width + boss.x);
}

/**
 * Whether the floor of the room holding tile `key` is still in one piece, so every doorway of
 * the room still reaches every other (task O6-A3: a hazard must not cut a route).
 */
function roomWhole(map: GridMap, rows: string[][], walls: ReadonlySet<number>, key: number) {
  const { width } = map;
  const left = Math.floor((key % width) / ROOM_PITCH_X) * ROOM_PITCH_X;
  const top = Math.floor(Math.floor(key / width) / ROOM_PITCH_Y) * ROOM_PITCH_Y;
  const inRoom = (x: number, y: number) =>
    x > left && y > top && x < left + ROOM_PITCH_X && y < top + ROOM_PITCH_Y;
  const open = (x: number, y: number): boolean => {
    const tile = (rows[y] as string[])[x] as string;
    return (
      inRoom(x, y) && tile !== WALL && tile !== VENT && tile !== PIT && !walls.has(y * width + x)
    );
  };
  const tiles: { x: number; y: number }[] = [];
  for (let y = top + 1; y < top + ROOM_PITCH_Y; y++) {
    for (let x = left + 1; x < left + ROOM_PITCH_X; x++) if (open(x, y)) tiles.push({ x, y });
  }
  const first = tiles[0];
  return !first || flood(width, map.height, first, open).size === tiles.length;
}

/** The hazard tiles, crates, and roamers for a grid, from the `hazards` stream of its seed. */
export function placeHazards(map: GridMap): {
  tiles: string[];
  crates: number[];
  roamers: Roamer[];
} {
  const rng = createRng(map.seed, 'hazards');
  const { width, start, nodes } = map;
  const rows = map.tiles.map((row) => row.split(''));
  const crates = new Set<number>();
  const used = new Set<number>([start.y * width + start.x, ...nodes.map((n) => n.y * width + n.x)]);
  // Room floor only: never a doorway (a tile on a room's wall line) or a gate.
  const room = (x: number, y: number): boolean =>
    x % ROOM_PITCH_X !== 0 && y % ROOM_PITCH_Y !== 0 && (rows[y] as string[])[x] === FLOOR;
  const free = (key: number): boolean => {
    if (key < 0 || key >= width * map.height) return false;
    const x = key % width;
    return !used.has(key) && room(x, (key - x) / width);
  };
  // A wall-like hazard (vent, pit, crate) also keeps off the tiles in front of a doorway.
  const doorway = (x: number, y: number): boolean => {
    const tile = (rows[y] as string[] | undefined)?.[x];
    return (
      tile !== undefined && tile !== WALL && (x % ROOM_PITCH_X === 0 || y % ROOM_PITCH_Y === 0)
    );
  };
  const clear = (key: number): boolean => {
    if (!free(key)) return false;
    const x = key % width;
    const y = (key - x) / width;
    return !STEPS.some(([, dx, dy]) => doorway(x + dx, y + dy));
  };
  const keepsWays = (key: number): boolean =>
    sealsNothing(map, rows, crates) && roomWhole(map, rows, crates, key);
  const candidates = (): number[] => {
    const out: number[] = [];
    for (let key = 0; key < width * map.height; key++) if (free(key)) out.push(key);
    return out;
  };
  const set = (key: number, tile: string): void => {
    const x = key % width;
    (rows[(key - x) / width] as string[])[x] = tile;
    used.add(key);
  };

  // Gas vents: walls that hurt the eight tiles around them.
  for (let n = between(rng, VENTS_MIN, VENTS_MAX); n > 0; n--) {
    for (const key of shuffle(rng, candidates().filter(clear))) {
      set(key, VENT);
      if (keepsWays(key)) break;
      set(key, FLOOR);
      used.delete(key);
    }
  }

  // Pits, each with a crate beside it and a floor tile behind the crate to push from.
  for (let n = between(rng, PITS_MIN, PITS_MAX); n > 0; n--) {
    let placed = false;
    for (const pit of shuffle(rng, candidates().filter(clear))) {
      for (const [, dx, dy] of shuffle(rng, STEPS)) {
        const crate = pit - dx - dy * width;
        const behind = crate - dx - dy * width;
        if (!clear(crate) || !free(behind)) continue;
        set(pit, PIT);
        crates.add(crate);
        if (keepsWays(pit)) {
          used.add(crate);
          used.add(behind);
          placed = true;
          break;
        }
        set(pit, FLOOR);
        used.delete(pit);
        crates.delete(crate);
      }
      if (placed) break;
    }
  }

  // Spike traps: floor that hurts while it is up, so any free tile will do.
  for (let n = between(rng, SPIKES_MIN, SPIKES_MAX); n > 0; n--) {
    const options = candidates();
    if (options.length > 0) set(pick(rng, options), SPIKE);
  }

  // Roamers, well away from the start.
  const roamers: Roamer[] = [];
  const kinds: Roamer['kind'][] = [];
  for (let n = between(rng, SLIMES_MIN, SLIMES_MAX); n > 0; n--) kinds.push('slime');
  for (let n = BATS; n > 0; n--) kinds.push('bat');
  for (const kind of kinds) {
    const options = candidates().filter((key) => {
      const x = key % width;
      const y = (key - x) / width;
      return Math.abs(x - start.x) + Math.abs(y - start.y) >= ROAMER_MIN_DISTANCE;
    });
    if (options.length === 0) break;
    const key = pick(rng, options);
    used.add(key);
    const x = key % width;
    roamers.push({
      id: `r${roamers.length}`,
      kind,
      x,
      y: (key - x) / width,
      dir: nextInt(rng, 2) === 0 ? 'E' : 'W',
    });
  }

  return {
    tiles: rows.map((row) => row.join('')),
    crates: [...crates].sort((a, b) => a - b),
    roamers,
  };
}

/** The enemy ids a roamer fights as. */
export function roamerEncounter(roamer: Roamer): string[] {
  return [ROAMER_ENEMIES[roamer.kind]];
}

// ---------------------------------------------------------------------------------------------
// Rules on the map

function tileAt(state: RunState, x: number, y: number): string {
  const { width, height, tiles } = state.dungeon;
  if (x < 0 || y < 0 || x >= width || y >= height) return WALL;
  return (tiles[y] as string)[x] ?? WALL;
}

/** Whether a pit has been filled by a crate, so it is floor. */
export function pitFilled(state: RunState, index: number): boolean {
  return state.field.filled.includes(index);
}

/** The roamer on a tile, if any. */
export function roamerAt(state: RunState, x: number, y: number): Roamer | undefined {
  return state.field.roamers.find((r) => r.x === x && r.y === y);
}

/** Whether a spike trap is up at this clock. */
export function spikesUp(clock: number): boolean {
  return clock % SPIKE_CYCLE < SPIKE_UP_TICKS;
}

/** Whether a gas vent puffs at this clock. */
export function ventsOn(clock: number): boolean {
  return clock % VENT_CYCLE < VENT_ON_TICKS;
}

/** Why a hazard stops the player stepping onto a tile, or null when none does. */
export function hazardBlock(state: RunState, x: number, y: number): string | null {
  const tile = tileAt(state, x, y);
  if (tile === VENT) return 'A gas vent is in the way';
  if (tile === PIT && !pitFilled(state, y * state.dungeon.width + x)) return 'A pit is in the way';
  return null;
}

/**
 * The uncleared sites the player can reach with every gate open, treating `crates` as walls.
 * Roamers do not block: walking into one is a fight.
 */
function reachableSites(state: RunState, crates: readonly number[]): Set<string> {
  const { width, height } = state.dungeon;
  const reach = flood(width, height, state.pos, (x, y) => {
    const tile = tileAt(state, x, y);
    if (tile === WALL || hazardBlock(state, x, y) !== null) return false;
    return !crates.includes(y * width + x);
  });
  return new Set(
    state.dungeon.nodes
      .filter((n) => !state.cleared.includes(n.id) && reach.has(n.y * width + n.x))
      .map((n) => n.id),
  );
}

/**
 * Where the crate at (x, y) goes when pushed one step by (dx, dy): onto floor, or into a pit,
 * which it fills. Null when it will not budge: something is in the way, or the push would cut
 * the player off from a site they can reach now.
 */
export function cratePush(
  state: RunState,
  x: number,
  y: number,
  dx: number,
  dy: number,
): { to: number; fills: boolean } | null {
  const { width } = state.dungeon;
  const tx = x + dx;
  const ty = y + dy;
  const to = ty * width + tx;
  const tile = tileAt(state, tx, ty);
  if (tile === PIT && !pitFilled(state, to)) return { to, fills: true };
  const onto = tile === FLOOR || tile === SPIKE || (tile === PIT && pitFilled(state, to));
  if (!onto || state.field.crates.includes(to) || roamerAt(state, tx, ty)) return null;
  if (state.dungeon.nodes.some((n) => n.x === tx && n.y === ty)) return null;
  // No soft-locks: every site reachable now must stay reachable with the crate moved.
  const from = y * width + x;
  const before = reachableSites(state, state.field.crates);
  const after = reachableSites(
    state,
    state.field.crates.map((c) => (c === from ? to : c)),
  );
  for (const id of before) if (!after.has(id)) return null;
  return { to, fills: false };
}

/** Moves the crate at tile index `from` as cratePush said. */
export function pushCrate(state: RunState, from: number, push: { to: number; fills: boolean }) {
  const crates = state.field.crates.filter((c) => c !== from);
  if (push.fills) state.field.filled.push(push.to);
  else crates.push(push.to);
  state.field.crates = crates.sort((a, b) => a - b);
}

/** Whether a roamer may step onto a tile. Bats fly over pits and spikes; slimes cross spikes. */
function roamerOpen(state: RunState, roamer: Roamer, x: number, y: number): boolean {
  if (x === state.pos.x && y === state.pos.y) return true;
  const tile = tileAt(state, x, y);
  const index = y * state.dungeon.width + x;
  const ground =
    tile === FLOOR ||
    tile === SPIKE ||
    (tile === PIT && (roamer.kind === 'bat' || pitFilled(state, index)));
  if (!ground || state.field.crates.includes(index)) return false;
  if (state.dungeon.nodes.some((n) => n.x === x && n.y === y)) return false;
  return !state.field.roamers.some((r) => r !== roamer && r.x === x && r.y === y);
}

/** A slime's next step toward the player, by a shortest path of at most SLIME_SIGHT steps. */
function slimeStep(state: RunState, slime: Roamer): { x: number; y: number } | null {
  const { width } = state.dungeon;
  const goal = state.pos.y * width + state.pos.x;
  const first = new Map<number, number>();
  const depth = new Map<number, number>([[slime.y * width + slime.x, 0]]);
  const queue = [slime.y * width + slime.x];
  for (let head = 0; head < queue.length; head++) {
    const key = queue[head] as number;
    const d = depth.get(key) as number;
    if (d >= SLIME_SIGHT) continue;
    const x = key % width;
    const y = (key - x) / width;
    for (const [, dx, dy] of STEPS) {
      const next = (y + dy) * width + (x + dx);
      if (depth.has(next) || !roamerOpen(state, slime, x + dx, y + dy)) continue;
      depth.set(next, d + 1);
      first.set(next, first.get(key) ?? next);
      if (next === goal) {
        const step = first.get(next) as number;
        return { x: step % width, y: (step - (step % width)) / width };
      }
      queue.push(next);
    }
  }
  return null;
}

/** Moves the roamers, in id order. Returns the roamer that reached the player, if any. */
function moveRoamers(state: RunState): Roamer | null {
  const clock = state.field.clock;
  for (const [i, roamer] of state.field.roamers.entries()) {
    let to: { x: number; y: number } | null = null;
    if (roamer.kind === 'slime') {
      if ((clock + i) % 2 === 0) to = slimeStep(state, roamer);
    } else {
      for (const dir of [roamer.dir, OPPOSITE[roamer.dir]]) {
        const [, dx, dy] = STEPS.find(([d]) => d === dir) as readonly [Dir, number, number];
        if (roamerOpen(state, roamer, roamer.x + dx, roamer.y + dy)) {
          roamer.dir = dir;
          to = { x: roamer.x + dx, y: roamer.y + dy };
          break;
        }
      }
    }
    if (!to) continue;
    roamer.x = to.x;
    roamer.y = to.y;
    if (to.x === state.pos.x && to.y === state.pos.y) return roamer;
  }
  return null;
}

/** HP the hazards take from the player at this tick: a raised spike, a puffing vent nearby. */
export function hazardDamage(state: RunState): number {
  const { x, y } = state.pos;
  const clock = state.field.clock;
  let damage = 0;
  if (tileAt(state, x, y) === SPIKE && spikesUp(clock)) damage += SPIKE_DAMAGE;
  if (ventsOn(clock)) {
    let near = false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (tileAt(state, x + dx, y + dy) === VENT) near = true;
    }
    if (near) damage += VENT_DAMAGE;
  }
  return damage;
}

/** Starts the fight with a roamer. */
export function fightRoamer(state: RunState, roamer: Roamer, defs: Defs): void {
  startCombat(state, roamer.id, defs);
}

/**
 * One map tick, after an accepted move or field-card use that left the player on the map: the
 * clock goes up, the roamers act, and, unless one of them started a fight, the hazards hurt.
 */
export function tickMap(state: RunState, defs: Defs): void {
  state.field.clock += 1;
  const caught = moveRoamers(state);
  if (caught) {
    fightRoamer(state, caught, defs);
    return;
  }
  const damage = hazardDamage(state);
  if (damage > 0) state.hp = Math.max(Math.min(state.hp, 1), state.hp - damage);
}
