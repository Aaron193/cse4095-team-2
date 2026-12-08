import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CARDS, legalActions } from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';
import { useMemo } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fixtureRun } from '../game/fixtures/index.ts';
import { useCardPlay } from '../game/useCardPlay.ts';
import { Enemy } from './Enemy.tsx';
import { Hand } from './Hand.tsx';

/** The hand and the enemies, wired together the way the combat screen wires them. */
function Board({ state, dispatch }: { state: RunState; dispatch: (action: Action) => void }) {
  const actions = useMemo(() => legalActions(state), [state]);
  const play = useCardPlay(actions, dispatch);
  const combat = state.combat!;
  return (
    <>
      {combat.enemies.map((enemy, index) => (
        <Enemy
          key={index}
          enemy={enemy}
          index={index}
          targetable={play.targets.includes(index)}
          onTarget={play.clickEnemy}
        />
      ))}
      <Hand
        hand={combat.hand}
        plays={play.plays}
        selected={play.selected}
        onCardClick={play.clickCard}
        combat={combat}
      />
    </>
  );
}

function setup(change?: (state: RunState) => void) {
  const dispatch = vi.fn();
  render(<Board state={fixtureRun(change)} dispatch={dispatch} />);
  const card = (name: RegExp) => screen.getByRole('button', { name });
  return { dispatch, card };
}

// The fixture hand: Kip (0), Nix (1), Pyra (1), Halvard (1), Brother Ash (1), with 2 energy.
describe('Hand', () => {
  it('draws every card in the hand', () => {
    setup();
    expect(screen.getAllByRole('article')).toHaveLength(5);
  });

  it('plays a card that needs a target on the enemy clicked next', async () => {
    const { dispatch, card } = setup();
    await userEvent.click(card(/^Pyra, the Ember Witch/));
    expect(dispatch).not.toHaveBeenCalled();
    expect(card(/^Pyra, the Ember Witch/)).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Target Gel Slime' }));
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'playCard', handIndex: 2, target: 1 });
  });

  it('offers only living enemies as targets', async () => {
    const { card } = setup((state) => {
      state.combat!.enemies[0]!.hp = 0;
    });
    await userEvent.click(card(/^Kip, the Matchstick Kid/));
    expect(screen.queryByRole('button', { name: 'Target Bone Archer' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Target Gel Slime' })).toBeInTheDocument();
  });

  it('puts a selected card back when it is clicked again', async () => {
    const { dispatch, card } = setup();
    await userEvent.click(card(/^Kip, the Matchstick Kid/));
    await userEvent.click(card(/^Kip, the Matchstick Kid/));
    expect(card(/^Kip, the Matchstick Kid/)).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: /^Target/ })).toBeNull();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('plays a card that needs no target at once', async () => {
    const { dispatch, card } = setup();
    await userEvent.click(card(/^Halvard, the Icewarden/));
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'playCard', handIndex: 3 });
  });

  it('disables a card that costs more than the energy left, and it dispatches nothing', async () => {
    const { dispatch, card } = setup((state) => {
      state.combat!.energy = 0;
    });
    const nix = card(/^Nix, the Icebreaker/);
    expect(nix).toBeDisabled();
    await userEvent.click(nix);
    expect(dispatch).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /^Target/ })).toBeNull();
    // Kip costs 0, so it can still be played.
    expect(card(/^Kip, the Matchstick Kid/)).toBeEnabled();
  });
});

// Task P3-C2: combo highlighting. Brother Ash: "Deal 6 damage, +3 for each other Fire card
// played this turn."
describe('combo highlighting', () => {
  const slotOf = (name: RegExp) => screen.getByRole('button', { name }).closest('li')!;

  it('after a Fire card was played, the synergy card glows and shows its raised damage', () => {
    setup((state) => {
      state.combat!.tagsPlayedThisTurn.Fire = 1;
      state.combat!.player.statuses.Chill = 0;
    });
    const ash = slotOf(/^Brother Ash/);
    expect(ash).toHaveClass('hand__slot--combo');
    expect(within(ash).getByTestId('card-damage-now')).toHaveTextContent('9');
    expect(screen.getByRole('button', { name: /^Brother Ash/ })).toHaveAccessibleName(
      /Deals 9 damage now\. Combo!$/,
    );
    // Cards without a Fire synergy do not glow.
    expect(slotOf(/^Kip/)).not.toHaveClass('hand__slot--combo');
    expect(slotOf(/^Nix/)).not.toHaveClass('hand__slot--combo');
  });

  it('two Fire cards played raise it twice', () => {
    setup((state) => {
      state.combat!.tagsPlayedThisTurn.Fire = 2;
      state.combat!.player.statuses.Chill = 0;
    });
    expect(within(slotOf(/^Brother Ash/)).getByTestId('card-damage-now')).toHaveTextContent('12');
  });

  it('with no Fire card played, nothing glows and printed numbers stand', () => {
    setup((state) => {
      state.combat!.player.statuses.Chill = 0;
    });
    expect(document.querySelector('.hand__slot--combo')).toBeNull();
    expect(screen.queryByTestId('card-damage-now')).toBeNull();
  });

  // Task P4-C1, demo bug: at 0 energy a combo card kept its glow and looked playable.
  it('at 0 energy every card costing 1 or more is disabled, greyed, and never glows', () => {
    const state = fixtureRun((s) => {
      s.combat!.energy = 0;
      s.combat!.tagsPlayedThisTurn.Fire = 2;
    });
    render(<Board state={state} dispatch={vi.fn()} />);
    const hand = state.combat!.hand.map((id) => CARDS[id]!);
    expect(hand.some((card) => card.cost >= 1)).toBe(true);
    for (const card of hand) {
      const button = screen.getByRole('button', { name: new RegExp(`^${card.name}`) });
      const slot = button.closest('li')!;
      if (card.cost >= 1) {
        expect(button, card.name).toBeDisabled();
        expect(slot, card.name).toHaveClass('hand__slot--unplayable');
        expect(slot, card.name).not.toHaveClass('hand__slot--combo');
        expect(button, card.name).not.toHaveAccessibleName(/Combo!/);
      } else {
        expect(button, card.name).toBeEnabled();
      }
    }
  });

  it("the player's Chill lowers the number shown, without a glow", () => {
    setup(); // the fixture player has Chill 2
    const kip = slotOf(/^Kip/);
    expect(kip).not.toHaveClass('hand__slot--combo');
    expect(within(kip).getByTestId('card-damage-now')).toHaveTextContent('1');
  });
});
