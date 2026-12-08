// The dungeon screen (task P2-C1; Docs/screens.md, Dungeon). It draws `state.dungeon` on a
// canvas, and lists every site with its type and state as text beside it, so the screen can
// be read and tested without the canvas. Moving (task P2-C2): the arrow keys, WASD, a click on
// a tile next to the player, or the direction buttons dispatch `move`, but only for directions
// `legalActions` allows. Hovering a tile says what it is. Field cards (task O6-C1) are listed
// with their charges; aiming one outlines the tiles it would work on.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import type { MapNode, RunState } from '@daily-delve/shared';
import { CharmBar } from '../components/CharmBar.tsx';
import { DeckButton } from '../components/DeckViewer.tsx';
import { aimedUses, aimTile, FieldCards } from '../components/FieldCards.tsx';
import { Button } from '../components/ui/Button.tsx';
import {
  describeTile,
  DIRECTION_NAMES,
  directionTo,
  KEY_DIRECTIONS,
  legalMoves,
} from '../game/map/moves.ts';
import type { Direction } from '../game/map/moves.ts';
import { drawDungeon, TILE } from '../game/map/render.ts';
import type { MapView } from '../game/map/render.ts';
import './MapScreen.css';

export const SITE_LABELS: Record<MapNode['type'], string> = {
  fight: 'Fight',
  elite: 'Elite',
  shrine: 'Shrine',
  boss: 'Boss',
  merchant: 'Merchant',
  forge: 'Forge',
};

/** "(4, 8)": a tile, as x then y, counted from the top-left corner. */
export function tileName({ x, y }: { x: number; y: number }): string {
  return `(${x}, ${y})`;
}

export interface DungeonCanvasProps {
  state: MapView;
  /** A click on the tile at (x, y). */
  onTileClick?: (x: number, y: number) => void;
  /** The pointer is over the tile at (x, y), or has left the canvas (null). */
  onTileHover?: (tile: { x: number; y: number } | null) => void;
}

/** The tile under a mouse event on the canvas, from its drawn size. */
function tileUnder(event: MouseEvent<HTMLCanvasElement>, width: number, height: number) {
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * width);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * height);
  return x >= 0 && y >= 0 && x < width && y < height ? { x, y } : null;
}

/** The dungeon drawn on a canvas, scaled to its box with square pixels. */
export function DungeonCanvas({ state, onTileClick, onTileHover }: DungeonCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) drawDungeon(ctx, state);
  }, [state]);
  const { width, height } = state.dungeon;
  return (
    <canvas
      ref={canvas}
      className="map__canvas"
      width={width * TILE}
      height={height * TILE}
      style={
        {
          aspectRatio: `${width} / ${height}`,
          '--map-w': width,
          '--map-h': height,
        } as CSSProperties
      }
      aria-hidden="true"
      onClick={
        onTileClick
          ? (event) => {
              const tile = tileUnder(event, width, height);
              if (tile) onTileClick(tile.x, tile.y);
            }
          : undefined
      }
      onMouseMove={
        onTileHover ? (event) => onTileHover(tileUnder(event, width, height)) : undefined
      }
      onMouseLeave={onTileHover ? () => onTileHover(null) : undefined}
    />
  );
}

export interface MapScreenProps {
  state: RunState;
  /** The place shown at the top of the screen. */
  place?: string;
  /** More buttons for the status bar, beside the Deck button. */
  tools?: ReactNode;
  /** Moves the player. Left out, the map is read-only. */
  onMove?: (dir: Direction) => void;
  /** Charms that just triggered (task O1-C1). */
  glowing?: readonly string[];
  /** Uses the field card at `deckIndex` toward `dir` (task O6-C1). */
  onUseCard?: (deckIndex: number, dir: Direction) => void;
}

export function MapScreen({
  state,
  place = 'The Sunken Halls',
  tools,
  onMove,
  glowing,
  onUseCard,
}: MapScreenProps) {
  const { dungeon } = state;
  const here = dungeon.nodes.find((node) => node.x === state.pos.x && node.y === state.pos.y);
  const moves = useMemo(() => legalMoves(state), [state]);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [aiming, setAiming] = useState<string | null>(null);
  const view = useMemo(
    () => ({
      ...state,
      aim: aiming ? aimedUses(state, aiming).map((use) => aimTile(state, use.dir)) : [],
    }),
    [state, aiming],
  );

  const tryMove = (dir: Direction | null) => {
    if (onMove && dir && moves.has(dir)) onMove(dir);
  };

  // Arrow keys and WASD, unless the player is typing somewhere or holds a modifier.
  useEffect(() => {
    if (!onMove) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')) {
        return;
      }
      const dir = KEY_DIRECTIONS[event.key];
      if (!dir) return;
      event.preventDefault();
      if (moves.has(dir)) onMove(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moves, onMove]);

  const hint = hover ? describeTile(state, hover.x, hover.y) : '';

  return (
    <div className="map">
      <header className="map__bar">
        <h1 className="map__place">{place}</h1>
        <dl className="map__stats">
          <div className="map__stat">
            <dt>HP</dt>
            <dd>
              {state.hp} / {state.maxHp}
            </dd>
          </div>
          <div className="map__stat">
            <dt>Gold</dt>
            <dd>{state.gold}</dd>
          </div>
          <div className="map__stat">
            <dt>Sites</dt>
            <dd>
              {state.nodesCleared} / {dungeon.nodes.length}
            </dd>
          </div>
          <div className="map__stat">
            <dt>Steps</dt>
            <dd>{state.stats.steps}</dd>
          </div>
        </dl>
        <CharmBar charms={state.charms} glowing={glowing} />
        <div className="map__tools">
          {tools}
          <DeckButton deck={state.deck} />
        </div>
      </header>

      <div className="map__body">
        <figure className="map__board">
          <DungeonCanvas
            state={view}
            onTileClick={onMove ? (x, y) => tryMove(directionTo(state.pos, x, y)) : undefined}
            onTileHover={setHover}
          />
          <figcaption className="map__legend">
            <span>
              <i className="map__swatch map__swatch--start" /> Start
            </span>
            <span>
              <i className="map__swatch map__swatch--brambles" /> Brambles (Fire)
            </span>
            <span>
              <i className="map__swatch map__swatch--water" /> Water (Frost)
            </span>
            <span>
              <i className="map__swatch map__swatch--bars" /> Bars (Poison)
            </span>
            <span>
              <i className="map__swatch map__swatch--spikes" /> Spike trap
            </span>
            <span>
              <i className="map__swatch map__swatch--vent" /> Gas vent
            </span>
            <span>
              <i className="map__swatch map__swatch--pit" /> Pit
            </span>
            <span>
              <i className="map__swatch map__swatch--crate" /> Crate
            </span>
          </figcaption>
        </figure>

        <aside className="map__side">
          <p className="map__position" role="status">
            You stand at <strong>{tileName(state.pos)}</strong>
            {here ? ` on the ${SITE_LABELS[here.type].toLowerCase()} site ${here.id}` : ''}.
          </p>
          <p className="map__hint" aria-live="polite" data-testid="tile-hint">
            {hint}
          </p>
          {onMove ? (
            <div className="map__moves" role="group" aria-label="Move">
              {(['N', 'W', 'E', 'S'] as const).map((dir) => (
                <Button
                  key={dir}
                  size="sm"
                  variant="secondary"
                  className={`map__move map__move--${dir}`}
                  disabled={!moves.has(dir)}
                  onClick={() => tryMove(dir)}
                >
                  {DIRECTION_NAMES[dir]}
                </Button>
              ))}
              <p className="map__help">Move with the arrow keys, WASD, or a click on a tile.</p>
            </div>
          ) : null}
          <FieldCards state={state} aiming={aiming} onAim={setAiming} onUse={onUseCard} />
          <h2 className="map__sites-title" id="map-sites">
            Sites
          </h2>
          <ol className="map__sites" aria-labelledby="map-sites">
            {dungeon.nodes.map((node) => {
              const cleared = state.cleared.includes(node.id);
              return (
                <li
                  key={node.id}
                  className={`map__site map__site--${node.type}${cleared ? ' map__site--cleared' : ''}`}
                  aria-label={`${node.id}: ${SITE_LABELS[node.type]} at ${tileName(node)}, ${cleared ? 'cleared' : 'not cleared'}`}
                >
                  <span className="map__site-id">{node.id}</span>
                  <span className="map__site-type">{SITE_LABELS[node.type]}</span>
                  <span className="map__site-tile">{tileName(node)}</span>
                  <span className="map__site-state">{cleared ? 'Cleared' : ''}</span>
                </li>
              );
            })}
          </ol>
        </aside>
      </div>
    </div>
  );
}
