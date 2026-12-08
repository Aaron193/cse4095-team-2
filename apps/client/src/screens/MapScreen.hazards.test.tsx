// Field cards and hazards on the dungeon screen (task O6-C1): using a field card through the
// real engine, the aim preview, and the hover text of each hazard, crate, and roamer.
import { applyAction } from '@daily-delve/shared';
import type { RunState } from '@daily-delve/shared';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fixtureMapRun } from '../game/fixtures/index.ts';
import { drawDungeon, TILE } from '../game/map/render.ts';
import type { Direction } from '../game/map/moves.ts';
import { MapScreen } from './MapScreen.tsx';

const CINDER = 'Cinder, the Flamedancer';

/** Next to the brambles at (24, 3), with Cinder (a Fire field card) last in the deck. */
const besideBrambles = () =>
  fixtureMapRun((state) => {
    state.pos = { x: 23, y: 3 };
    state.deck.push('cinder');
  });

/** Makes the canvas report a size, so a pixel maps to a tile: 10 pixels per tile. */
function sizeCanvas(canvas: HTMLCanvasElement) {
  canvas.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 330, height: 190, right: 330, bottom: 190 }) as DOMRect;
}
const at = (x: number, y: number) => ({ clientX: x * 10 + 5, clientY: y * 10 + 5 });

/** The map screen on the real engine: a field-card use replaces the state. */
function Played({ start }: { start: RunState }) {
  const [state, setState] = useState(start);
  const use = (deckIndex: number, dir: Direction) => {
    const result = applyAction(state, { type: 'useCard', deckIndex, dir });
    if (result.ok) setState(result.state);
  };
  return <MapScreen state={state} onMove={() => {}} onUseCard={use} />;
}

describe('field cards', () => {
  it('lists each field card in the deck with its charges', () => {
    render(<MapScreen state={besideBrambles()} />);
    const card = screen.getByRole('listitem', { name: CINDER });
    expect(card).toHaveTextContent('2 charges left');
    expect(card).toHaveTextContent('Burns brambles on the next tile.');
  });

  it('shows no panel for a deck without field cards', () => {
    render(<MapScreen state={fixtureMapRun()} />);
    expect(screen.queryByRole('heading', { name: 'Field cards' })).not.toBeInTheDocument();
  });

  it('aims a card, then dispatches the use the engine allows', async () => {
    const onUseCard = vi.fn();
    const user = userEvent.setup();
    const state = besideBrambles();
    render(<MapScreen state={state} onMove={() => {}} onUseCard={onUseCard} />);
    await user.click(screen.getByRole('button', { name: `Aim ${CINDER}` }));
    const aim = screen.getByRole('group', { name: `Use ${CINDER}` });
    // Only east has brambles next to the player.
    expect(within(aim).getAllByRole('button')).toHaveLength(1);
    await user.click(within(aim).getByRole('button', { name: 'Burns the brambles to the East' }));
    expect(onUseCard).toHaveBeenCalledWith(state.deck.length - 1, 'E');
    // Using the card ends the aim.
    expect(screen.queryByRole('group', { name: `Use ${CINDER}` })).not.toBeInTheDocument();
  });

  it('spends a charge and opens the gate on the real engine', async () => {
    const user = userEvent.setup();
    const { container } = render(<Played start={besideBrambles()} />);
    await user.click(screen.getByRole('button', { name: `Aim ${CINDER}` }));
    await user.click(screen.getByRole('button', { name: 'Burns the brambles to the East' }));
    expect(screen.getByRole('listitem', { name: CINDER })).toHaveTextContent('1 charge left');
    const canvas = container.querySelector('canvas')!;
    sizeCanvas(canvas);
    fireEvent.mouseMove(canvas, at(24, 3));
    expect(screen.getByTestId('tile-hint')).toHaveTextContent('Brambles, opened.');
    // Nothing is left to burn here.
    await user.click(screen.getByRole('button', { name: `Aim ${CINDER}` }));
    expect(screen.getByText('No brambles next to you to use it on.')).toBeInTheDocument();
  });

  it('cannot be aimed with no charges left', () => {
    const spent = besideBrambles();
    spent.field.uses = { cinder: 2 };
    render(<MapScreen state={spent} onMove={() => {}} onUseCard={() => {}} />);
    expect(screen.getByRole('listitem', { name: CINDER })).toHaveTextContent('0 charges left');
    expect(screen.getByRole('button', { name: `Aim ${CINDER}` })).toBeDisabled();
  });

  it('outlines the tiles a card is aimed at on the map', () => {
    const strokes: number[][] = [];
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      imageSmoothingEnabled: true,
      fillRect() {},
      strokeRect(x: number, y: number, w: number, h: number) {
        strokes.push([x, y, w, h]);
      },
    } as unknown as CanvasRenderingContext2D;
    drawDungeon(ctx, { ...besideBrambles(), aim: [{ x: 24, y: 3 }] });
    expect(strokes).toContainEqual([24 * TILE + 1, 3 * TILE + 1, TILE - 2, TILE - 2]);
  });
});

describe('hazard hover text', () => {
  // In the player's room: spikes at (2, 8), a vent at (6, 10), a pit at (2, 10), a filled pit
  // at (5, 11), a crate at (6, 8), a slime at (1, 7), and a bat at (7, 7).
  const hazards = (clock = 0) =>
    fixtureMapRun((state) => {
      const put = (x: number, y: number, tile: string) => {
        const row = state.dungeon.tiles[y]!;
        state.dungeon.tiles[y] = row.slice(0, x) + tile + row.slice(x + 1);
      };
      put(2, 8, '^');
      put(6, 10, 'V');
      put(2, 10, 'P');
      put(5, 11, 'P');
      const width = state.dungeon.width;
      state.field = {
        uses: {},
        clock,
        crates: [8 * width + 6],
        filled: [11 * width + 5],
        roamers: [
          { id: 'r0', kind: 'slime', x: 1, y: 7, dir: 'E' },
          { id: 'r1', kind: 'bat', x: 7, y: 7, dir: 'W' },
        ],
      };
    });

  function hint(state: RunState, x: number, y: number): string {
    const { container, unmount } = render(<MapScreen state={state} />);
    const canvas = container.querySelector('canvas')!;
    sizeCanvas(canvas);
    fireEvent.mouseMove(canvas, at(x, y));
    const text = screen.getByTestId('tile-hint').textContent ?? '';
    unmount();
    return text;
  }

  it.each([
    [2, 8, 'Spike trap, up after your next move. It is up for 2 moves in 4'],
    [6, 10, 'Gas vent, puffing after your next move. It puffs for 3 moves in 6'],
    [2, 10, 'Pit. Too wide to cross until a crate is pushed in.'],
    [5, 11, 'Filled pit. A crate fills it; safe to walk on.'],
    [6, 8, 'Crate. Walk into it to push it. A crate pushed into a pit fills it.'],
    [1, 7, 'Slime. It creeps toward you when you are near. Touching it starts a fight.'],
    [7, 7, 'Bat. It flies back and forth. Touching it starts a fight.'],
  ])('at (%i, %i) says "%s"', (x, y, text) => {
    expect(hint(hazards(), x, y)).toContain(text);
  });

  it('says when spikes are down and a vent is quiet after the next move', () => {
    // Spikes are up on ticks 0 and 1 of every 4, so from clock 1 the next tick (2) is down.
    // Vents puff on ticks 0 to 2 of every 6, so from clock 3 the next tick (4) is quiet.
    expect(hint(hazards(1), 2, 8)).toContain('Spike trap, down after your next move.');
    expect(hint(hazards(3), 6, 10)).toContain('Gas vent, quiet after your next move.');
  });

  it('lists the hazards in the legend', () => {
    render(<MapScreen state={hazards()} />);
    for (const name of ['Spike trap', 'Gas vent', 'Pit', 'Crate']) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
  });
});
