// The reward screen (task P2-C4): three offered cards, Take, and Skip.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { applyAction } from '@daily-delve/shared';
import { describe, expect, it, vi } from 'vitest';
import { fixtureMapRun } from '../game/fixtures/index.ts';
import type { GameEngine } from '../game/useGame.ts';
import { PlayScreen } from './PlayScreen.tsx';
import { RewardScreen } from './RewardScreen.tsx';

const rewardState = () =>
  fixtureMapRun((state) => {
    state.phase = 'reward';
    state.rewardOffers = ['pyra', 'nix', 'vex'];
  });

describe('RewardScreen', () => {
  it('shows the three offered cards, each with a Take button', () => {
    render(<RewardScreen state={rewardState()} onPick={vi.fn()} />);
    const offers = within(screen.getByRole('list', { name: 'Offered cards' })).getAllByRole(
      'listitem',
    );
    expect(offers).toHaveLength(3);
    for (const name of ['Pyra, the Ember Witch', 'Nix, the Icebreaker', 'Vex, the Twin Fang']) {
      expect(screen.getByRole('article', { name })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Take ${name}` })).toBeEnabled();
    }
  });

  it('picks an offer by its index', async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(<RewardScreen state={rewardState()} onPick={onPick} />);
    await user.click(screen.getByRole('button', { name: 'Take Nix, the Icebreaker' }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('skips with null', async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    render(<RewardScreen state={rewardState()} onPick={onPick} />);
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(null);
  });

  // Task P3-C7: the empty and refused cases.
  it('with no offers, says so and Skip still returns the run to the map', async () => {
    const onPick = vi.fn();
    const user = userEvent.setup();
    const empty = fixtureMapRun((state) => {
      state.phase = 'reward';
      state.rewardOffers = [];
    });
    render(<RewardScreen state={empty} onPick={onPick} />);
    expect(screen.getByRole('status')).toHaveTextContent('No cards are on offer here.');
    expect(screen.queryByRole('button', { name: /^Take/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('read-only (no onPick): every button is disabled', () => {
    render(<RewardScreen state={rewardState()} />);
    for (const button of screen.getAllByRole('button', { name: /^(Take|Skip)/ })) {
      expect(button).toBeDisabled();
    }
  });

  it('an offer index the engine refuses leaves the run on the reward screen', async () => {
    const engine: GameEngine = {
      start: rewardState,
      applyAction: () => ({ ok: false, error: { code: 'ILLEGAL_ACTION', message: 'no' } }),
    };
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <PlayScreen seed="p3-c7" engine={engine} />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Take Vex, the Twin Fang' }));
    expect(screen.getByRole('heading', { name: 'Choose a card' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deck (10)' })).toBeInTheDocument();
  });

  it('dispatches pickReward through /play, and the engine adds the card', async () => {
    let seen: unknown = null;
    const engine: GameEngine = {
      start: rewardState,
      applyAction: (state, action) => {
        seen = action;
        return applyAction(state, action);
      },
    };
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <PlayScreen seed="p2-c4" engine={engine} />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Take Vex, the Twin Fang' }));
    expect(seen).toEqual({ type: 'pickReward', choice: 2 });
    // Back on the map, with one more card in the deck.
    expect(screen.getByRole('list', { name: 'Sites' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deck (11)' })).toBeInTheDocument();
  });
});
