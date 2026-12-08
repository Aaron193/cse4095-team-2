// Task P4-C2: a played card flies to its target, unless the player asked for reduced motion.
// Task P4-C3: How to play opens over the fight.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureRun } from '../game/fixtures/index.ts';
import { stubMotion } from '../game/motion.test-utils.ts';
import type { Game } from '../game/useGame.ts';
import { CombatScreen } from './CombatScreen.tsx';

function renderFight() {
  const dispatch = vi.fn();
  const game: Game = {
    seed: 'fixture',
    actions: [],
    state: fixtureRun(),
    error: null,
    dispatch,
    restart: vi.fn(),
  };
  render(<CombatScreen game={game} />);
  return { dispatch };
}

// Halvard plays without a target (see Hand.test.tsx).
const halvard = () => screen.getByRole('button', { name: /^Halvard, the Icewarden/ });

afterEach(() => vi.unstubAllGlobals());

describe('combat animations', () => {
  it('a played card flies from the hand, and the play is dispatched at once', async () => {
    stubMotion(false);
    const { dispatch } = renderFight();
    await userEvent.click(halvard());
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'playCard', handIndex: 3 });
    expect(screen.getByTestId('card-flight')).toBeInTheDocument();
  });

  it('are off under reduced motion', async () => {
    stubMotion(true);
    const { dispatch } = renderFight();
    await userEvent.click(halvard());
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'playCard', handIndex: 3 });
    expect(screen.queryByTestId('card-flight')).toBeNull();
  });
});

describe('How to play in a fight', () => {
  it('opens over the fight with all six topics, and Escape closes it', async () => {
    const user = userEvent.setup();
    renderFight();
    await user.click(screen.getByRole('button', { name: 'How to play' }));
    const dialog = screen.getByRole('dialog', { name: 'How to play' });
    expect(within(dialog).getAllByRole('heading', { level: 3 })).toHaveLength(6);
    expect(within(dialog).getByRole('heading', { name: 'Energy and cards' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'How to play' })).toBeNull();
  });
});
