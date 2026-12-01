// Moving through the dungeon (task P2-C2): keys, clicks, and buttons dispatch only the moves
// legalActions allows, and hovering a closed gate says which tag opens it.
import { applyAction } from '@daily-delve/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fixtureMapRun } from '../game/fixtures/index.ts';
import { describeTile, directionTo, legalMoves, tagCount } from '../game/map/moves.ts';
import type { GameEngine } from '../game/useGame.ts';
import { MemoryRouter } from 'react-router';
import { MapScreen } from './MapScreen.tsx';
import { PlayScreen } from './PlayScreen.tsx';

// The fixture player stands at (4, 8) in an open room: every direction is free.
// At (1, 8) the west wall blocks the way.
const open = () => fixtureMapRun();
const byWestWall = () => fixtureMapRun((state) => (state.pos = { x: 1, y: 8 }));

/** Makes the canvas report a size, so a pixel maps to a tile: 10 pixels per tile. */
function sizeCanvas(canvas: HTMLCanvasElement) {
  canvas.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 330, height: 190, right: 330, bottom: 190 }) as DOMRect;
}
const at = (x: number, y: number) => ({ clientX: x * 10 + 5, clientY: y * 10 + 5 });

describe('moving with the keyboard', () => {
  it.each([
    ['ArrowUp', 'N'],
    ['ArrowRight', 'E'],
    ['ArrowDown', 'S'],
    ['ArrowLeft', 'W'],
    ['w', 'N'],
    ['d', 'E'],
    ['s', 'S'],
    ['a', 'W'],
  ])('%s dispatches a legal move %s', async (key, dir) => {
    const onMove = vi.fn();
    const user = userEvent.setup();
    render(<MapScreen state={open()} onMove={onMove} />);
    await user.keyboard(`{${key}}`);
    expect(onMove).toHaveBeenCalledExactlyOnceWith(dir);
  });

  it('does not dispatch a blocked direction', async () => {
    const onMove = vi.fn();
    const user = userEvent.setup();
    render(<MapScreen state={byWestWall()} onMove={onMove} />);
    expect(legalMoves(byWestWall()).has('W')).toBe(false);
    await user.keyboard('{ArrowLeft}{a}');
    expect(onMove).not.toHaveBeenCalled();
    await user.keyboard('{ArrowRight}');
    expect(onMove).toHaveBeenCalledExactlyOnceWith('E');
  });

  it('ignores other keys and keys typed with a modifier', async () => {
    const onMove = vi.fn();
    const user = userEvent.setup();
    render(<MapScreen state={open()} onMove={onMove} />);
    await user.keyboard('{x}{Enter}{Control>}{ArrowUp}{/Control}');
    expect(onMove).not.toHaveBeenCalled();
  });

  it('does nothing on a read-only map', async () => {
    const user = userEvent.setup();
    render(<MapScreen state={open()} />);
    await user.keyboard('{ArrowUp}');
    expect(screen.queryByRole('group', { name: 'Move' })).not.toBeInTheDocument();
  });
});

describe('moving with the buttons and the mouse', () => {
  it('disables the buttons of blocked directions', async () => {
    const onMove = vi.fn();
    const user = userEvent.setup();
    render(<MapScreen state={byWestWall()} onMove={onMove} />);
    expect(screen.getByRole('button', { name: 'West' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'South' }));
    expect(onMove).toHaveBeenCalledExactlyOnceWith('S');
  });

  it('moves on a click on a tile next to the player, and only then', () => {
    const onMove = vi.fn();
    const { container } = render(<MapScreen state={open()} onMove={onMove} />);
    const canvas = container.querySelector('canvas')!;
    sizeCanvas(canvas);
    fireEvent.click(canvas, at(4, 7)); // north of (4, 8)
    expect(onMove).toHaveBeenCalledExactlyOnceWith('N');
    fireEvent.click(canvas, at(6, 8)); // two tiles away
    fireEvent.click(canvas, at(4, 8)); // the player's own tile
    expect(onMove).toHaveBeenCalledTimes(1);
  });

  it('does not move on a click on a blocked neighbor', () => {
    const onMove = vi.fn();
    const { container } = render(<MapScreen state={byWestWall()} onMove={onMove} />);
    const canvas = container.querySelector('canvas')!;
    sizeCanvas(canvas);
    fireEvent.click(canvas, at(0, 8));
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe('the hover hint', () => {
  it('shows the tag and the count for a closed gate', () => {
    const state = open();
    const frost = tagCount(state.deck, 'Frost');
    const { container } = render(<MapScreen state={state} onMove={vi.fn()} />);
    const canvas = container.querySelector('canvas')!;
    sizeCanvas(canvas);
    fireEvent.mouseMove(canvas, at(16, 9)); // water
    expect(screen.getByTestId('tile-hint')).toHaveTextContent(
      `Water. Opens with 4 Frost cards. You hold ${frost}.`,
    );
    fireEvent.mouseLeave(canvas);
    expect(screen.getByTestId('tile-hint')).toHaveTextContent('');
  });

  it('describes walls, floor, sites, opened gates, and the player', () => {
    const state = open();
    expect(describeTile(state, 0, 0)).toBe('Wall.');
    expect(describeTile(state, 5, 8)).toBe('Floor.');
    expect(describeTile(state, 4, 8)).toBe('You are here.');
    expect(describeTile(state, 4, 6)).toBe('Fight site n2, cleared.');
    expect(describeTile(state, 28, 3)).toBe('Elite site n1.');
    expect(describeTile(state, 24, 3)).toMatch(
      /^Brambles\. Opens with 4 Fire cards\. You hold \d+\.$/,
    );
    expect(describeTile(state, 8, 15)).toMatch(/^Bars\. Opens with 4 Poison cards/);
    const opened = fixtureMapRun((s) => (s.openedGates = [9 * s.dungeon.width + 16]));
    expect(describeTile(opened, 16, 9)).toBe('Water, opened.');
    expect(describeTile(state, 99, 0)).toBe('');
  });

  it('finds the direction to a neighboring tile', () => {
    const pos = { x: 4, y: 8 };
    expect(directionTo(pos, 4, 7)).toBe('N');
    expect(directionTo(pos, 5, 8)).toBe('E');
    expect(directionTo(pos, 4, 9)).toBe('S');
    expect(directionTo(pos, 3, 8)).toBe('W');
    expect(directionTo(pos, 5, 9)).toBeNull();
  });
});

// Task P3-C7: the map's main action and a refused move, through /play on the real engine.
describe('moving through /play', () => {
  function renderPlay(start: () => ReturnType<typeof fixtureMapRun>) {
    const engine: GameEngine = { start, applyAction };
    render(
      <MemoryRouter>
        <PlayScreen seed="p3-c7" engine={engine} />
      </MemoryRouter>,
    );
  }

  it('a legal move takes the player one tile', async () => {
    const user = userEvent.setup();
    renderPlay(open);
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('status')).toHaveTextContent('You stand at (5, 8).');
  });

  it('a move into a wall is refused and the player stays put', async () => {
    const user = userEvent.setup();
    renderPlay(byWestWall);
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('status')).toHaveTextContent('You stand at (1, 8).');
  });
});
