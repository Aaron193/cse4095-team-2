// The grid dungeon (task P2-A1; TODO.md, Reference R3 "Dungeon").
//
// Ported from the room-grid layout of the prototype's generateCandidate
// (prototypes/dungeon-puzzle/src/engine/generator.ts), rewritten to R2: every random number
// comes from the `map` stream, all numbers are integers, and there is no solver, enemies, or
// hazards.
//
// Layout: a ROOM_COLS by ROOM_ROWS block of rooms joined by one-tile doorways. Route A is a
// random shortest room path from the start room to the boss room in the opposite corner.
// Route B is a second path from the start room to the room before the boss, sharing no room or
// doorway with route A in between; one of its doorways is always a gate, so it is a gated
// alternative. Every room left over becomes a side room joined by one doorway, some of them
// gated. With every gate closed the rooms therefore form a tree, so the only gate-free way to
// the boss is route A, whose doorways hold MIN_ROUTE_FIGHTS fights and, last, the boss.
import { MIN_ROUTE_FIGHTS } from './content/balance.ts';
import {
  ELITES_MAX,
  ELITES_MIN,
  EXTRA_FIGHT_DOOR_PERCENT,
  FIGHTS_MAX,
  FIGHTS_MIN,
  PILLAR_PERCENT,
  ROOM_COLS,
  ROOM_PITCH_X,
  ROOM_PITCH_Y,
  ROOM_ROWS,
  ROUTE_ATTEMPTS,
  FORGES_MAX,
  FORGES_MIN,
  MERCHANTS_MAX,
  MERCHANTS_MIN,
  SHRINES_MAX,
  SHRINES_MIN,
  SIDE_GATE_PERCENT,
} from './content/layout.ts';
import { createRng, nextInt, pick, shuffle } from './rng.ts';
import type { RngState } from './rng.ts';
import { FLOOR, GATE_TILE, WALL } from './tiles.ts';
import type { MapNode, Tag } from './types.ts';

export const MAP_WIDTH = ROOM_COLS * ROOM_PITCH_X + 1;
export const MAP_HEIGHT = ROOM_ROWS * ROOM_PITCH_Y + 1;
const ROOM_COUNT = ROOM_COLS * ROOM_ROWS;
const TAGS: readonly Tag[] = ['Fire', 'Frost', 'Poison'];

/** The generated grid: a Dungeon without its encounters and rewards. */
export interface GridMap {
  seed: string;
  width: number;
  height: number;
  tiles: string[];
  start: { x: number; y: number };
  nodes: MapNode[];
}

interface Door {
  /** The two rooms, a < b. */
  a: number;
  b: number;
  x: number;
  y: number;
  route: 'A' | 'B' | 'side';
}

type SiteType = MapNode['type'];

/** Left edge and top edge (the wall) of a room. Its floor is 1..PITCH-1 inside them. */
const roomX = (room: number): number => (room % ROOM_COLS) * ROOM_PITCH_X;
const roomY = (room: number): number => Math.floor(room / ROOM_COLS) * ROOM_PITCH_Y;

/** The rooms next to `room`, in a fixed order: west, east, north, south. */
function neighbors(room: number): number[] {
  const col = room % ROOM_COLS;
  const out: number[] = [];
  if (col > 0) out.push(room - 1);
  if (col < ROOM_COLS - 1) out.push(room + 1);
  if (room >= ROOM_COLS) out.push(room - ROOM_COLS);
  if (room < ROOM_COLS * (ROOM_ROWS - 1)) out.push(room + ROOM_COLS);
  return out;
}

function roomDistance(a: number, b: number): number {
  return (
    Math.abs((a % ROOM_COLS) - (b % ROOM_COLS)) +
    Math.abs(Math.floor(a / ROOM_COLS) - Math.floor(b / ROOM_COLS))
  );
}

const edgeKey = (a: number, b: number): number => (a < b ? a * ROOM_COUNT + b : b * ROOM_COUNT + a);

function percent(rng: RngState, chance: number): boolean {
  return nextInt(rng, 100) < chance;
}

function between(rng: RngState, min: number, max: number): number {
  return min + nextInt(rng, max - min + 1);
}

/** A random shortest room path from `from` to `to`: each step moves one room closer. */
function shortestWalk(rng: RngState, from: number, to: number): number[] {
  const path = [from];
  let current = from;
  while (current !== to) {
    const closer = neighbors(current).filter(
      (room) => roomDistance(room, to) < roomDistance(current, to),
    );
    current = pick(rng, closer);
    path.push(current);
  }
  return path;
}

/**
 * Breadth-first room path from `from` to `to` that avoids the blocked rooms and edges, trying
 * neighbors in a shuffled order. Null when there is none.
 */
function detour(
  rng: RngState,
  from: number,
  to: number,
  blockedRooms: readonly boolean[],
  blockedEdges: readonly number[],
): number[] | null {
  const previous: number[] = new Array<number>(ROOM_COUNT).fill(-2);
  previous[from] = -1;
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head] as number;
    if (current === to) {
      const path: number[] = [];
      for (let room = current; room !== -1; room = previous[room] as number) path.push(room);
      return path.reverse();
    }
    for (const next of shuffle(rng, neighbors(current))) {
      if (previous[next] !== -2 || blockedRooms[next]) continue;
      if (blockedEdges.includes(edgeKey(current, next))) continue;
      previous[next] = current;
      queue.push(next);
    }
  }
  return null;
}

/** Builds the day's grid from the `map` stream of `seed`. */
export function generateMap(seed: string): GridMap {
  const rng = createRng(seed, 'map');
  const grid: string[][] = [];
  for (let y = 0; y < MAP_HEIGHT; y++) grid.push(new Array<string>(MAP_WIDTH).fill(WALL));
  for (let room = 0; room < ROOM_COUNT; room++) {
    for (let y = 1; y < ROOM_PITCH_Y; y++) {
      for (let x = 1; x < ROOM_PITCH_X; x++) {
        (grid[roomY(room) + y] as string[])[roomX(room) + x] = FLOOR;
      }
    }
  }
  const set = (x: number, y: number, tile: string): void => {
    (grid[y] as string[])[x] = tile;
  };
  const tileAt = (x: number, y: number): string => (grid[y] as string[])[x] as string;
  /** Tiles no site may use: the start, doorways, the floor in front of doorways, pillars. */
  const used: boolean[] = new Array<boolean>(MAP_WIDTH * MAP_HEIGHT).fill(false);
  const reserve = (x: number, y: number): void => {
    used[y * MAP_WIDTH + x] = true;
  };

  // ----- rooms: start and boss in opposite corners -----
  const startCol = pick(rng, [0, ROOM_COLS - 1]);
  const startRow = pick(rng, [0, ROOM_ROWS - 1]);
  const startRoom = startRow * ROOM_COLS + startCol;
  const bossRoom = (ROOM_ROWS - 1 - startRow) * ROOM_COLS + (ROOM_COLS - 1 - startCol);

  const edgesOf = (path: readonly number[]): number[] =>
    path.slice(1).map((room, i) => edgeKey(path[i] as number, room));

  // Route B: start room to the room before the boss, around route A's middle rooms. Some
  // route A walks leave no way around, so route A is drawn again until route B exists
  // (task O6-A3: every dungeon has two routes to the boss).
  let routeA: number[] = [];
  let routeB: number[] | null = null;
  for (let attempt = 0; attempt < ROUTE_ATTEMPTS && routeB === null; attempt++) {
    routeA = shortestWalk(rng, startRoom, bossRoom);
    const blocked: boolean[] = new Array<boolean>(ROOM_COUNT).fill(false);
    for (const room of routeA.slice(1, -2)) blocked[room] = true;
    blocked[bossRoom] = true;
    const beforeBoss = routeA[routeA.length - 2] as number;
    routeB = detour(rng, startRoom, beforeBoss, blocked, edgesOf(routeA));
  }

  const doors: Door[] = [];
  const connected: boolean[] = new Array<boolean>(ROOM_COUNT).fill(false);
  const addDoor = (r1: number, r2: number, route: Door['route']): void => {
    const a = Math.min(r1, r2);
    const b = Math.max(r1, r2);
    if (doors.some((door) => door.a === a && door.b === b)) return;
    let x: number;
    let y: number;
    if (b === a + 1) {
      x = roomX(b);
      y = roomY(a) + 2 + nextInt(rng, ROOM_PITCH_Y - 3);
      reserve(x - 1, y);
      reserve(x + 1, y);
    } else {
      y = roomY(b);
      x = roomX(a) + pick(rng, [2, 3, ROOM_PITCH_X - 3, ROOM_PITCH_X - 2]);
      reserve(x, y - 1);
      reserve(x, y + 1);
    }
    set(x, y, FLOOR);
    reserve(x, y);
    doors.push({ a, b, x, y, route });
    connected[a] = true;
    connected[b] = true;
  };
  routeA.slice(1).forEach((room, i) => addDoor(routeA[i] as number, room, 'A'));
  const routeBDoors: Door[] = [];
  if (routeB) {
    routeB.slice(1).forEach((room, i) => {
      const before = doors.length;
      addDoor(routeB[i] as number, room, 'B');
      if (doors.length > before) routeBDoors.push(doors[doors.length - 1] as Door);
    });
  }

  // Side rooms: each joins the rooms already connected through one doorway, never the boss's.
  for (;;) {
    const open: number[] = [];
    for (let room = 0; room < ROOM_COUNT; room++) {
      if (connected[room]) continue;
      if (neighbors(room).some((next) => connected[next] && next !== bossRoom)) open.push(room);
    }
    if (open.length === 0) break;
    const room = pick(rng, open);
    const to = pick(
      rng,
      neighbors(room).filter((next) => connected[next] && next !== bossRoom),
    );
    addDoor(room, to, 'side');
  }

  // ----- gates: one on route B, and some side doorways -----
  const gate = (door: Door): void => set(door.x, door.y, GATE_TILE[pick(rng, TAGS)]);
  const gated: Door[] = [];
  if (routeBDoors.length > 0) {
    const door = pick(rng, routeBDoors);
    gate(door);
    gated.push(door);
  }
  for (const door of doors) {
    if (door.route === 'side' && percent(rng, SIDE_GATE_PERCENT)) {
      gate(door);
      gated.push(door);
    }
  }

  // ----- the start, and pillars in some rooms -----
  const start = {
    x: roomX(startRoom) + Math.floor(ROOM_PITCH_X / 2),
    y: roomY(startRoom) + Math.floor(ROOM_PITCH_Y / 2),
  };
  reserve(start.x, start.y);
  for (let room = 0; room < ROOM_COUNT; room++) {
    if (room === startRoom || room === bossRoom || !percent(rng, PILLAR_PERCENT)) continue;
    for (const [px, py] of [
      [2, 2],
      [ROOM_PITCH_X - 2, 2],
      [2, ROOM_PITCH_Y - 2],
      [ROOM_PITCH_X - 2, ROOM_PITCH_Y - 2],
    ] as const) {
      const x = roomX(room) + px;
      const y = roomY(room) + py;
      if (used[y * MAP_WIDTH + x]) continue;
      set(x, y, WALL);
      reserve(x, y);
    }
  }

  // ----- sites -----
  const sites: { x: number; y: number; type: SiteType }[] = [];
  const placeAt = (x: number, y: number, type: SiteType): void => {
    sites.push({ x, y, type });
    reserve(x, y);
  };
  /** A free floor tile inside `room`, chosen evenly from all of them. */
  const placeInRoom = (room: number, type: SiteType): void => {
    const free: [number, number][] = [];
    for (let y = roomY(room) + 1; y < roomY(room) + ROOM_PITCH_Y; y++) {
      for (let x = roomX(room) + 1; x < roomX(room) + ROOM_PITCH_X; x++) {
        if (!used[y * MAP_WIDTH + x] && tileAt(x, y) === FLOOR) free.push([x, y]);
      }
    }
    const [x, y] = pick(rng, free);
    placeAt(x, y, type);
  };

  // Route A's doorways: a fight in each, and the boss in the last (the boss room's only one).
  const routeADoors = doors.filter((door) => door.route === 'A');
  if (routeADoors.length - 1 < MIN_ROUTE_FIGHTS) {
    throw new Error('The room grid is too small for MIN_ROUTE_FIGHTS route fights');
  }
  routeADoors.forEach((door, i) => {
    placeAt(door.x, door.y, i === routeADoors.length - 1 ? 'boss' : 'fight');
  });

  // Elites and one shrine go in rooms off route A, which are side rooms or behind a gate.
  const offRoute = shuffle(
    rng,
    Array.from({ length: ROOM_COUNT }, (_, room) => room).filter((room) => !routeA.includes(room)),
  );
  const elites = between(rng, ELITES_MIN, ELITES_MAX);
  for (let i = 0; i < elites; i++) placeInRoom(offRoute[i % offRoute.length] as number, 'elite');
  placeInRoom(offRoute[elites % offRoute.length] as number, 'shrine');

  const anyRoom = Array.from({ length: ROOM_COUNT }, (_, room) => room).filter(
    (room) => room !== bossRoom,
  );
  const shrines = between(rng, SHRINES_MIN, SHRINES_MAX);
  for (let i = 1; i < shrines; i++) placeInRoom(pick(rng, anyRoom), 'shrine');

  // Extra fights: in open doorways off route A, or inside rooms.
  const openDoors = shuffle(
    rng,
    doors.filter((door) => door.route !== 'A' && !gated.includes(door)),
  );
  const fights = between(rng, FIGHTS_MIN, FIGHTS_MAX);
  for (let i = MIN_ROUTE_FIGHTS; i < fights; i++) {
    const door =
      openDoors.length > 0 && percent(rng, EXTRA_FIGHT_DOOR_PERCENT)
        ? openDoors.shift()
        : undefined;
    if (door) placeAt(door.x, door.y, 'fight');
    else placeInRoom(pick(rng, anyRoom), 'fight');
  }

  // Task O1-A2: one or two merchants, inside rooms other than the boss's. The first stands in
  // route A's second room, so every player can reach a merchant without opening a gate after
  // one fight (task O1-D1).
  const merchants = between(rng, MERCHANTS_MIN, MERCHANTS_MAX);
  placeInRoom(routeA[1] as number, 'merchant');
  for (let i = 1; i < merchants; i++) placeInRoom(pick(rng, anyRoom), 'merchant');

  // Task O2-A1: forges, inside rooms other than the boss's.
  const forges = between(rng, FORGES_MIN, FORGES_MAX);
  for (let i = 0; i < forges; i++) placeInRoom(pick(rng, anyRoom), 'forge');

  // Reading order: top row first, left to right. Tiles are distinct, so no two compare equal.
  sites.sort((p, q) => (p.y !== q.y ? p.y - q.y : p.x - q.x));
  return {
    seed,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    tiles: grid.map((row) => row.join('')),
    start,
    nodes: sites.map((site, i) => ({ id: `n${i}`, x: site.x, y: site.y, type: site.type })),
  };
}
