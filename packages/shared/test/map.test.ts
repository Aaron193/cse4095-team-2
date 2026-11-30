// Task P2-A1: the grid dungeon, checked against every R3 dungeon rule over 500 seeds.
import { describe, expect, it } from 'vitest';
import { MIN_ROUTE_FIGHTS } from '../src/engine/content/balance.ts';
import { generateMap } from '../src/engine/map.ts';
import type { GridMap } from '../src/engine/map.ts';

const SEEDS = Array.from({ length: 500 }, (_, i) => `map-seed-${i}`);
const MAPS = SEEDS.map((seed) => generateMap(seed));

const PITCH_X = 8;
const PITCH_Y = 6;
const GATES = 'B~R';

const tile = (map: GridMap, x: number, y: number): string => map.tiles[y]?.[x] ?? '#';

/** The room a floor tile inside a room belongs to, or null on a room boundary. */
function roomOf(x: number, y: number): number | null {
  if (x % PITCH_X === 0 || y % PITCH_Y === 0) return null;
  return Math.floor(y / PITCH_Y) * 4 + Math.floor(x / PITCH_X);
}

const isCorner = (room: number): boolean => [0, 3, 8, 11].includes(room);

/** A non-wall tile on a room boundary, inside the outer wall. */
const isDoorway = (map: GridMap, x: number, y: number): boolean =>
  roomOf(x, y) === null &&
  x > 0 &&
  y > 0 &&
  x < map.width - 1 &&
  y < map.height - 1 &&
  tile(map, x, y) !== '#';

const STEPS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/**
 * The tiles reachable from the start. Gates are walls unless `gatesOpen`; `blocked` tiles
 * are walls too.
 */
function flood(map: GridMap, gatesOpen: boolean, blocked: (x: number, y: number) => boolean) {
  const seen = new Set<number>([map.start.y * map.width + map.start.x]);
  const queue = [map.start];
  while (queue.length > 0) {
    const { x, y } = queue.shift()!;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      const t = tile(map, nx, ny);
      if (t === '#' || (!gatesOpen && GATES.includes(t)) || blocked(nx, ny)) continue;
      if (seen.has(ny * map.width + nx)) continue;
      seen.add(ny * map.width + nx);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/**
 * The fewest doorway fight sites any gate-free route from the start to the boss steps on
 * (0-1 breadth-first search). Infinity when the boss cannot be reached.
 */
function fewestRouteFights(map: GridMap): number {
  const fightAt = new Set(
    map.nodes
      .filter((n) => n.type === 'fight' && isDoorway(map, n.x, n.y))
      .map((n) => n.y * map.width + n.x),
  );
  const boss = map.nodes.find((n) => n.type === 'boss')!;
  const cost = new Map<number, number>([[map.start.y * map.width + map.start.x, 0]]);
  const deque: [number, number][] = [[map.start.x, map.start.y]];
  while (deque.length > 0) {
    const [x, y] = deque.shift()!;
    const here = cost.get(y * map.width + x)!;
    if (x === boss.x && y === boss.y) return here;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      const t = tile(map, nx, ny);
      if (t === '#' || GATES.includes(t)) continue;
      const key = ny * map.width + nx;
      const step = fightAt.has(key) ? 1 : 0;
      if ((cost.get(key) ?? Infinity) <= here + step) continue;
      cost.set(key, here + step);
      if (step === 0) deque.unshift([nx, ny]);
      else deque.push([nx, ny]);
    }
  }
  return Infinity;
}

const bossOf = (map: GridMap) => map.nodes.find((n) => n.type === 'boss')!;
const bossReachable = (map: GridMap, blocked: (x: number, y: number) => boolean) => {
  const boss = bossOf(map);
  return flood(map, false, blocked).has(boss.y * map.width + boss.x);
};

/** True when a site is in a side room or behind a gate (R3, Dungeon). */
function offTheRoute(map: GridMap, x: number, y: number): boolean {
  if (!flood(map, false, () => false).has(y * map.width + x)) return true; // behind a gate
  const room = roomOf(x, y);
  if (room === null) return false;
  // A side room: the boss stays reachable with every gate closed and the whole room walled up.
  return bossReachable(map, (tx, ty) => roomOf(tx, ty) === room);
}

describe('generateMap over 500 seeds', () => {
  it('is a 33 by 19 grid of the five tile kinds with a solid outer wall', () => {
    for (const map of MAPS) {
      expect(map.width).toBe(33);
      expect(map.height).toBe(19);
      expect(map.tiles).toHaveLength(19);
      for (const row of map.tiles) expect(row).toMatch(/^[#.B~R]{33}$/);
      expect(map.tiles[0]).toBe('#'.repeat(33));
      expect(map.tiles[18]).toBe('#'.repeat(33));
      for (const row of map.tiles) expect(row[0] + row[32]!).toBe('##');
    }
  });

  it('joins rooms only through one-tile doorways, and puts gates only in doorways', () => {
    for (const map of MAPS) {
      for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
          if (roomOf(x, y) !== null) continue;
          const t = tile(map, x, y);
          if (t === '#') continue;
          expect(x % PITCH_X === 0 && y % PITCH_Y === 0).toBe(false); // never a corner post
          if (x % PITCH_X === 0) {
            expect(tile(map, x, y - 1) + tile(map, x, y + 1)).toBe('##');
          } else {
            expect(tile(map, x - 1, y) + tile(map, x + 1, y)).toBe('##');
          }
        }
      }
      for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
          if (GATES.includes(tile(map, x, y))) expect(isDoorway(map, x, y)).toBe(true);
        }
      }
    }
  });

  it('has 1 boss, 6 to 9 fights, 1 or 2 elites, and 2 or 3 shrines', () => {
    for (const map of MAPS) {
      const count = (type: string) => map.nodes.filter((n) => n.type === type).length;
      expect(count('boss')).toBe(1);
      expect(count('fight')).toBeGreaterThanOrEqual(6);
      expect(count('fight')).toBeLessThanOrEqual(9);
      expect(count('elite')).toBeGreaterThanOrEqual(1);
      expect(count('elite')).toBeLessThanOrEqual(2);
      expect(count('shrine')).toBeGreaterThanOrEqual(2);
      expect(count('shrine')).toBeLessThanOrEqual(3);
    }
  });

  it('numbers sites n0, n1, ... in reading order, each on its own floor tile, not the start', () => {
    for (const map of MAPS) {
      map.nodes.forEach((node, i) => {
        expect(node.id).toBe(`n${i}`);
        expect(tile(map, node.x, node.y)).toBe('.');
        expect(node.x === map.start.x && node.y === map.start.y).toBe(false);
        const before = map.nodes[i - 1];
        if (before)
          expect(before.y < node.y || (before.y === node.y && before.x < node.x)).toBe(true);
      });
    }
  });

  it('puts the start and the boss in opposite corner rooms', () => {
    for (const map of MAPS) {
      const startRoom = roomOf(map.start.x, map.start.y)!;
      expect(tile(map, map.start.x, map.start.y)).toBe('.');
      expect(isCorner(startRoom)).toBe(true);
      // The boss stands in a doorway; its room is the corner room opposite the start.
      expect(bossRoom(map)).toBe(11 - startRoom);
    }
  });

  it('stands the boss in the only doorway of its room', () => {
    for (const map of MAPS) {
      const room = bossRoom(map);
      const boss = bossOf(map);
      expect(isDoorway(map, boss.x, boss.y)).toBe(true);
      expect(doorwaysOf(map, room)).toEqual([[boss.x, boss.y]]);
    }
  });

  it('reaches the boss from the start with every gate closed', () => {
    for (const map of MAPS) expect(bossReachable(map, () => false)).toBe(true);
  });

  it(`crosses at least ${MIN_ROUTE_FIGHTS} doorway fights on every gate-free route to the boss`, () => {
    for (const map of MAPS) expect(fewestRouteFights(map)).toBeGreaterThanOrEqual(MIN_ROUTE_FIGHTS);
  });

  it('puts every elite and at least one shrine in a side room or behind a gate', () => {
    for (const map of MAPS) {
      for (const elite of map.nodes.filter((n) => n.type === 'elite')) {
        expect(offTheRoute(map, elite.x, elite.y)).toBe(true);
      }
      const shrines = map.nodes.filter((n) => n.type === 'shrine');
      expect(shrines.some((s) => offTheRoute(map, s.x, s.y))).toBe(true);
    }
  });

  it('can reach every site once the gates are open', () => {
    for (const map of MAPS) {
      const reach = flood(map, true, () => false);
      for (const node of map.nodes) expect(reach.has(node.y * map.width + node.x)).toBe(true);
    }
  });

  it('uses all three gate kinds across the seeds', () => {
    const all = MAPS.map((map) => map.tiles.join('')).join('');
    for (const gate of GATES) expect(all).toContain(gate);
  });
});

/** The non-wall tiles on the boundary of `room`. */
function doorwaysOf(map: GridMap, room: number): [number, number][] {
  const left = (room % 4) * PITCH_X;
  const top = Math.floor(room / 4) * PITCH_Y;
  const out: [number, number][] = [];
  for (let y = top; y <= top + PITCH_Y; y++) {
    for (let x = left; x <= left + PITCH_X; x++) {
      const onEdge = x === left || x === left + PITCH_X || y === top || y === top + PITCH_Y;
      if (onEdge && tile(map, x, y) !== '#') out.push([x, y]);
    }
  }
  return out;
}

/** The corner room the boss's doorway leads into: the one with no other doorway. */
function bossRoom(map: GridMap): number {
  const boss = bossOf(map);
  const rooms = [0, 3, 8, 11].filter((room) =>
    doorwaysOf(map, room).some(([x, y]) => x === boss.x && y === boss.y),
  );
  expect(rooms).toHaveLength(1);
  return rooms[0]!;
}

describe('generateMap determinism', () => {
  it('gives a deep-equal map for the same seed', () => {
    expect(generateMap('2026-11-20')).toEqual(generateMap('2026-11-20'));
    expect(generateMap(SEEDS[7]!)).toEqual(MAPS[7]);
  });

  it('gives different maps for different seeds', () => {
    const layouts = new Set(MAPS.map((map) => map.tiles.join('\n')));
    expect(layouts.size).toBeGreaterThan(450);
  });

  it('is plain JSON data', () => {
    expect(JSON.parse(JSON.stringify(MAPS[0]))).toEqual(MAPS[0]);
  });
});
