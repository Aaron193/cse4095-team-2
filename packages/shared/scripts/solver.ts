// The solver gate for generated dungeons (task O6-A3), ported from the prototype's search
// (prototypes/dungeon-puzzle/src/engine/solver.ts). It is a script, not engine code.
//
// It proves the map side of a dungeon: that the boss can be reached by at least two different
// routes under the real tile rules, hazards included. Two routes are different when the second
// avoids a doorway the first goes through. Combat is not searched (the bot's win rate covers
// it), and a roamer is a fight to take, not a wall, so roamers are ignored.
//
// - Route 1 must be gate-free: a run can always take it, whatever cards it finds.
// - Route 2 may go through gates: each one opens by the count rule or a field card.
// - Vents, unfilled pits, and walls block. Spike traps only hurt, and never below 1 HP.
// - Crates block where they stand. When no route exists that way, the search pushes crates by
//   the engine's rule (onto floor, or into a pit, which fills it) to find one.
//
// `npm run solve -w packages/shared` checks 200 daily-shaped seeds and exits 1 if any fails.
// `npm run solve -w packages/shared -- path/to/dungeon.json` checks one Dungeon file.
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { generateDungeon } from '@daily-delve/shared';
import type { Dungeon } from '@daily-delve/shared';
import { ROOM_PITCH_X, ROOM_PITCH_Y } from '../src/engine/content/layout.ts';
import { gateTag } from '../src/engine/tiles.ts';

/** States searched before a crate-pushing search gives up. */
export const SEARCH_LIMIT = 200_000;

export interface SolverReport {
  seed: string;
  /** A gate-free route to the boss exists. */
  winnable: boolean;
  /** How many different routes were found: 0, 1, or 2 (the search stops at 2). */
  routes: number;
  /** The tiles of route 1, start first, boss last; empty when there is none. */
  route: number[];
  /** Why the dungeon fails, or null when it passes. */
  problem: string | null;
}

const STEPS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

interface Rules {
  /** Gates may be walked through (route 2) or are walls (route 1). */
  gates: boolean;
  /** A tile no route may use. */
  banned: number | null;
}

/** A search state: the player's tile, then crates and filled pits, sorted. */
interface Node {
  pos: number;
  crates: number[];
  filled: number[];
  parent: Node | null;
}

/**
 * A shortest route from the start to the boss under `rules`, as tile indexes, or null when
 * none is found. Crates are pushed only when `push` is true.
 */
function search(dungeon: Dungeon, rules: Rules, push: boolean): number[] | null {
  const { width, height, tiles, start, nodes } = dungeon;
  const boss = nodes.find((n) => n.type === 'boss');
  if (!boss) return null;
  const goal = boss.y * width + boss.x;
  const sites = new Set(nodes.map((n) => n.y * width + n.x));
  const tile = (i: number) => (tiles[Math.floor(i / width)] as string)[i % width] as string;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;
  /** Whether the player may stand on tile `i`, ignoring crates. */
  const ground = (i: number, filled: readonly number[]): boolean => {
    if (i === rules.banned) return false;
    const t = tile(i);
    if (t === '#' || t === 'V') return false;
    if (t === 'P') return filled.includes(i);
    return rules.gates || gateTag(t) === null;
  };

  const first: Node = {
    pos: start.y * width + start.x,
    crates: [...dungeon.crates].sort((a, b) => a - b),
    filled: [],
    parent: null,
  };
  const keyOf = (n: Node) =>
    push ? `${n.pos}|${n.crates.join(',')}|${n.filled.join(',')}` : `${n.pos}`;
  const seen = new Set([keyOf(first)]);
  const queue = [first];
  for (let head = 0; head < queue.length; head++) {
    if (head >= SEARCH_LIMIT) return null;
    const node = queue[head] as Node;
    if (node.pos === goal) {
      const route: number[] = [];
      for (let n: Node | null = node; n; n = n.parent) route.push(n.pos);
      return route.reverse();
    }
    const x = node.pos % width;
    const y = (node.pos - x) / width;
    for (const [dx, dy] of STEPS) {
      if (!inside(x + dx, y + dy)) continue;
      const to = (y + dy) * width + (x + dx);
      if (!ground(to, node.filled)) continue;
      let next: Node = { pos: to, crates: node.crates, filled: node.filled, parent: node };
      if (node.crates.includes(to)) {
        if (!push || !inside(x + 2 * dx, y + 2 * dy)) continue;
        const beyond = (y + 2 * dy) * width + (x + 2 * dx);
        const t = tile(beyond);
        const crates = node.crates.filter((c) => c !== to);
        if (t === 'P' && !node.filled.includes(beyond)) {
          next = { ...next, crates, filled: [...node.filled, beyond].sort((a, b) => a - b) };
        } else {
          const onto = t === '.' || t === '^' || (t === 'P' && node.filled.includes(beyond));
          if (!onto || node.crates.includes(beyond) || sites.has(beyond)) continue;
          next = { ...next, crates: [...crates, beyond].sort((a, b) => a - b) };
        }
      }
      const key = keyOf(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return null;
}

/** A route under `rules`: crates standing still first, then crates pushed. */
function route(dungeon: Dungeon, rules: Rules): number[] | null {
  return search(dungeon, rules, false) ?? search(dungeon, rules, true);
}

/** Whether a tile is a doorway: floor on a room wall line, joining two rooms. */
function isDoorway(i: number, width: number): boolean {
  const x = i % width;
  const y = (i - x) / width;
  return x % ROOM_PITCH_X === 0 || y % ROOM_PITCH_Y === 0;
}

/** Checks one dungeon: a gate-free route to the boss, and a second route that differs from it. */
export function solve(dungeon: Dungeon): SolverReport {
  const report = { seed: dungeon.seed, winnable: false, routes: 0, route: [] as number[] };
  const main = route(dungeon, { gates: false, banned: null });
  if (!main) return { ...report, problem: 'no gate-free route reaches the boss' };
  const boss = main[main.length - 1];
  const doors = main.filter((i) => i !== boss && isDoorway(i, dungeon.width));
  const other = doors.some((door) => route(dungeon, { gates: true, banned: door }) !== null);
  return {
    ...report,
    winnable: true,
    routes: other ? 2 : 1,
    route: main,
    problem: other ? null : 'only one route reaches the boss',
  };
}

/** 200 seeds made the way the server makes a day's seed (an HMAC of the date). */
export function dailyShapedSeeds(count = 200): string[] {
  const day = Date.UTC(2027, 0, 1);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(day + i * 86_400_000).toISOString().slice(0, 10);
    return createHmac('sha256', 'solver-gate').update(date).digest('hex').slice(0, 16);
  });
}

/** Checks the Dungeon files named, or the 200 seeds when none is; returns the exit code. */
export function main(args: string[]): number {
  const dungeons =
    args.length > 0
      ? args.map((file) => JSON.parse(readFileSync(file, 'utf8')) as Dungeon)
      : dailyShapedSeeds().map((seed) => generateDungeon(seed));
  const failed = dungeons.map(solve).filter((r) => r.problem !== null);
  for (const r of failed) console.error(`FAIL ${r.seed}: ${r.problem}`);
  console.log(`${dungeons.length - failed.length} of ${dungeons.length} dungeons have two routes`);
  return failed.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = main(process.argv.slice(2));
}
