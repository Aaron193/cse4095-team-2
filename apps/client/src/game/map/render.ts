// Draws the dungeon of a RunState onto a canvas (task P2-C1). Pure presentation: it reads the
// state and never changes it. The tile drawing is ported from the grid-dungeon prototype
// (prototypes/dungeon-puzzle/src/client/render.ts), cut down to the R4 tile kinds:
// '#' wall, '.' floor, 'B' brambles (Fire), '~' water (Frost), 'R' bars (Poison), and the
// hazards of task O6-A2: '^' spike trap, 'V' gas vent, 'P' pit. Crates and roamers come from
// `field`. As in the prototype, spikes and vents are drawn as they will be after the next move.
import { spikesUp, ventsOn } from '@daily-delve/shared';
import type { Dungeon, FieldState, MapNode, RunState } from '@daily-delve/shared';
import { drawSprite } from './sprites.ts';

/** What the renderer reads from a run: enough to draw a dungeon before a run starts, too. */
export type MapView = Pick<RunState, 'dungeon' | 'pos' | 'cleared' | 'openedGates'> & {
  /** Crates, filled pits, roamers, and the map clock (task O6-A2). */
  field?: FieldState;
  /** Tiles a field card is aimed at (task O6-C1), outlined. */
  aim?: readonly { x: number; y: number }[];
};

/** A dungeon as it looks at the start of a run, for the Today screen's preview. */
export function startView(dungeon: Dungeon): MapView {
  return {
    dungeon,
    pos: { ...dungeon.start },
    cleared: [],
    openedGates: [],
    field: {
      uses: {},
      clock: 0,
      crates: [...(dungeon.crates ?? [])],
      filled: [],
      roamers: (dungeon.roamers ?? []).map((r) => ({ ...r })),
    },
  };
}

/** The map clock after the next move: what spikes and vents will do then. */
export function nextClock(state: MapView): number {
  return (state.field?.clock ?? 0) + 1;
}

/** One tile is 16 by 16 canvas pixels. */
export const TILE = 16;

export type TileKind =
  'wall' | 'floor' | 'brambles' | 'water' | 'bars' | 'spikes' | 'vent' | 'pit' | 'filledPit';

const KINDS: Record<string, TileKind> = {
  '#': 'wall',
  '.': 'floor',
  B: 'brambles',
  '~': 'water',
  R: 'bars',
  '^': 'spikes',
  V: 'vent',
  P: 'pit',
};

const GATE_KINDS: readonly TileKind[] = ['brambles', 'water', 'bars'];

/**
 * What the tile at (x, y) is now. Off the grid is wall, and an opened gate is floor for the
 * rest of the run (`openedGates` holds tile indexes, y * width + x).
 */
export function tileKind(state: MapView, x: number, y: number): TileKind {
  const { dungeon } = state;
  if (x < 0 || y < 0 || x >= dungeon.width || y >= dungeon.height) return 'wall';
  const kind = KINDS[dungeon.tiles[y]?.[x] ?? '#'] ?? 'wall';
  const index = y * dungeon.width + x;
  if (GATE_KINDS.includes(kind) && state.openedGates.includes(index)) return 'floor';
  if (kind === 'pit' && state.field?.filled.includes(index)) return 'filledPit';
  return kind;
}

/** The site on (x, y), if any. */
export function siteAt(state: MapView, x: number, y: number): MapNode | undefined {
  return state.dungeon.nodes.find((node) => node.x === x && node.y === y);
}

/** A fixed per-tile number, so the floor speckles look the same on every draw. */
const speckle = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

function drawTile(ctx: CanvasRenderingContext2D, state: MapView, tx: number, ty: number) {
  const x = tx * TILE;
  const y = ty * TILE;
  const h = speckle(tx, ty);
  const r = (dx: number, dy: number, w: number, hh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x + dx, y + dy, w, hh);
  };
  const floor = () => {
    r(0, 0, 16, 16, '#2b2536');
    r(h % 13, (h >> 4) % 13, 2, 2, '#342d42');
    r((h >> 8) % 14, (h >> 12) % 14, 2, 1, '#241f2e');
  };
  const kind = tileKind(state, tx, ty);
  switch (kind) {
    case 'wall':
      r(0, 0, 16, 16, '#5b5270');
      r(0, 0, 16, 1, '#766c8c');
      r(0, 7, 16, 1, '#3d3650');
      r(0, 15, 16, 1, '#3d3650');
      r(h % 2 ? 4 : 10, 0, 1, 7, '#3d3650');
      r(h % 2 ? 11 : 5, 8, 1, 7, '#3d3650');
      break;
    case 'water':
      r(0, 0, 16, 16, '#24539b');
      r((tx * 4) % 16, 4, 5, 1, '#3f7fd0');
      r((tx * 4 + 8) % 16, 11, 5, 1, '#3f7fd0');
      r((tx * 4 + 3) % 16, 8, 2, 1, '#7fb4f0');
      break;
    case 'brambles':
      floor();
      r(1, 2, 14, 12, '#2f7a3a');
      r(3, 1, 4, 2, '#2f7a3a');
      r(9, 13, 5, 2, '#2f7a3a');
      r(3, 4, 3, 2, '#5fbf4f');
      r(9, 6, 4, 2, '#5fbf4f');
      r(5, 10, 3, 2, '#5fbf4f');
      r(7, 3, 1, 1, '#1d4d25');
      r(2, 8, 1, 1, '#1d4d25');
      r(12, 10, 1, 1, '#1d4d25');
      r(8, 8, 1, 1, '#e8e4d0');
      r(4, 12, 1, 1, '#e8e4d0');
      r(12, 4, 1, 1, '#e8e4d0');
      break;
    case 'bars':
      floor();
      for (let k = 1; k < 16; k += 4) {
        r(k, 0, 2, 16, '#8a6a4a');
        r(k, 0, 1, 16, '#b08a5a');
      }
      r(0, 3, 16, 2, '#6b4a30');
      r(0, 11, 16, 2, '#6b4a30');
      break;
    case 'floor':
      floor();
      break;
    case 'spikes': {
      floor();
      const up = spikesUp(nextClock(state));
      r(2, 12, 12, 2, '#3d3650');
      for (let k = 2; k < 14; k += 4) {
        if (up) {
          r(k + 1, 4, 2, 8, '#d0d4e0');
          r(k + 1, 3, 2, 1, '#ffffff');
        } else r(k + 1, 10, 2, 2, '#8a8ea0');
      }
      break;
    }
    case 'vent':
      floor();
      r(3, 3, 10, 10, '#15121c');
      for (let k = 4; k < 12; k += 3) r(k, 3, 1, 10, '#6a6480');
      r(3, 7, 10, 1, '#6a6480');
      r(6, 6, 4, 4, '#8ad43a');
      break;
    case 'pit':
      r(0, 0, 16, 16, '#08060c');
      r(0, 0, 16, 2, '#1a1524');
      r(0, 0, 1, 16, '#120f1a');
      r(15, 0, 1, 16, '#120f1a');
      break;
    case 'filledPit':
      floor();
      r(1, 1, 14, 14, '#5d4526');
      r(2, 4, 12, 1, '#8a6a3a');
      r(2, 10, 12, 1, '#8a6a3a');
      break;
  }
  // A darker front face under walls gives the rooms some depth.
  if (kind !== 'wall' && tileKind(state, tx, ty - 1) === 'wall') {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(x, y, 16, 3);
  }
}

/** The whole dungeon: tiles, then every site (cleared ones dimmed), then the player. */
export function drawDungeon(ctx: CanvasRenderingContext2D, state: MapView): void {
  const { dungeon } = state;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < dungeon.height; y++) {
    for (let x = 0; x < dungeon.width; x++) drawTile(ctx, state, x, y);
  }
  // The start tile is marked with a faint gold square.
  ctx.strokeStyle = 'rgba(232,163,61,0.55)';
  ctx.strokeRect(dungeon.start.x * TILE + 1.5, dungeon.start.y * TILE + 1.5, TILE - 3, TILE - 3);

  // Gas over the tiles around a vent that will puff after the next move.
  if (ventsOn(nextClock(state))) {
    ctx.fillStyle = 'rgba(138,212,58,0.22)';
    for (let y = 0; y < dungeon.height; y++) {
      for (let x = 0; x < dungeon.width; x++) {
        if (tileKind(state, x, y) === 'vent')
          ctx.fillRect((x - 1) * TILE, (y - 1) * TILE, TILE * 3, TILE * 3);
      }
    }
  }

  for (const node of dungeon.nodes) {
    const cleared = state.cleared.includes(node.id);
    ctx.globalAlpha = cleared ? 0.3 : 1;
    drawSprite(ctx, node.type, node.x * TILE, node.y * TILE);
    ctx.globalAlpha = 1;
  }
  for (const crate of state.field?.crates ?? []) {
    drawSprite(
      ctx,
      'crate',
      (crate % dungeon.width) * TILE,
      Math.floor(crate / dungeon.width) * TILE,
    );
  }
  for (const roamer of state.field?.roamers ?? []) {
    drawSprite(ctx, roamer.kind, roamer.x * TILE, roamer.y * TILE);
  }
  drawSprite(ctx, 'player', state.pos.x * TILE, state.pos.y * TILE);
  // The tiles a field card is aimed at.
  ctx.strokeStyle = 'rgba(255,224,96,0.9)';
  ctx.lineWidth = 2;
  for (const tile of state.aim ?? []) {
    ctx.strokeRect(tile.x * TILE + 1, tile.y * TILE + 1, TILE - 2, TILE - 2);
  }
  ctx.lineWidth = 1;
}

/** The crate on (x, y), if any (task O6-A2). */
export function crateAt(state: MapView, x: number, y: number): boolean {
  return state.field?.crates.includes(y * state.dungeon.width + x) ?? false;
}

/** The roamer on (x, y), if any (task O6-A2). */
export function roamerAt(state: MapView, x: number, y: number) {
  return state.field?.roamers.find((r) => r.x === x && r.y === y);
}
