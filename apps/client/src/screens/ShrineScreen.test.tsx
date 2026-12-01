// The shrine screen (task P2-C6): Heal with its amount, Remove a chosen card, and Remove
// disabled at the minimum deck size.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { applyAction } from '@daily-delve/shared';
import { describe, expect, it, vi } from 'vitest';
import { fixtureMapRun } from '../game/fixtures/index.ts';
import type { GameEngine } from '../game/useGame.ts';
import { PlayScreen } from './PlayScreen.tsx';
import { healAmount, ShrineScreen } from './ShrineScreen.tsx';

/** At shrine n5 (12, 9), HP 31 of 60, with the ten-card fixture deck. */
const atShrine = (deck?: string[]) =>
  fixtureMapRun((state) => {
    state.phase = 'shrine';
    state.pos = { x: 12, y: 9 };
    state.hp = 31;
    if (deck) state.deck = deck;
  });

describe('ShrineScreen', () => {
  it('shows the heal amount the engine would give: 30 percent of 60 is 18', () => {
    render(<ShrineScreen state={atShrine()} onChoose={vi.fn()} />);
    expect(screen.getByText('Heal 18 HP')).toBeInTheDocument();
    expect(screen.getByText('(31 → 49)')).toBeInTheDocument();
    expect(healAmount(atShrine())).toBe(18);
  });

  it('shows a heal capped at max HP', () => {
    const nearlyFull = atShrine();
    nearlyFull.hp = 55;
    expect(healAmount(nearlyFull)).toBe(5);
  });

  it('heals on Heal', async () => {
    const onChoose = vi.fn();
    const user = userEvent.setup();
    render(<ShrineScreen state={atShrine()} onChoose={onChoose} />);
    await user.click(screen.getByRole('button', { name: 'Heal' }));
    expect(onChoose).toHaveBeenCalledExactlyOnceWith({ choice: 'heal' });
  });

  it('removes the card chosen from the deck', async () => {
    const onChoose = vi.fn();
    const user = userEvent.setup();
    const state = atShrine();
    render(<ShrineScreen state={state} onChoose={onChoose} />);
    await user.click(screen.getByRole('button', { name: 'Remove a card' }));
    const deck = screen.getByRole('list', { name: 'Your deck' });
    expect(within(deck).getAllByRole('button')).toHaveLength(state.deck.length);
    await user.click(within(deck).getByRole('button', { name: 'Nix, the Icebreaker' }));
    expect(onChoose).toHaveBeenCalledExactlyOnceWith({
      choice: 'remove',
      deckIndex: state.deck.indexOf('nix'),
    });
  });

  it('can go back from the card list', async () => {
    const user = userEvent.setup();
    render(<ShrineScreen state={atShrine()} onChoose={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Remove a card' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Heal' })).toBeInTheDocument();
  });

  it('disables Remove at the minimum deck size, and Heal still works', () => {
    render(
      <ShrineScreen state={atShrine(['kip', 'pyra', 'nix', 'vex', 'rook'])} onChoose={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: 'Remove a card' })).toBeDisabled();
    expect(screen.getByText('Your deck is already as small as it can be.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Heal' })).toBeEnabled();
  });

  // Task P3-C7: a read-only shrine offers nothing.
  it('read-only (no onChoose): Heal and Remove are disabled', () => {
    render(<ShrineScreen state={atShrine()} />);
    expect(screen.getByRole('button', { name: 'Heal' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove a card' })).toBeDisabled();
  });

  it('dispatches shrine through /play, and the engine heals and returns to the map', async () => {
    const engine: GameEngine = { start: () => atShrine(), applyAction };
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <PlayScreen seed="p2-c6" engine={engine} />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Heal' }));
    expect(screen.getByText('HP', { selector: 'dt' }).nextElementSibling).toHaveTextContent(
      '49 / 60',
    );
  });
});
