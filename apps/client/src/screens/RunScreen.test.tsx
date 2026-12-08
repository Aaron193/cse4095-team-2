// /play renders by state.phase (task P2-C3). A fake engine starts the run in each phase.
import { CARDS, MODIFIERS, applyAction } from '@daily-delve/shared';
import type { RunState } from '@daily-delve/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { fixtureMapRun, fixtureRun } from '../game/fixtures/index.ts';
import type { GameEngine } from '../game/useGame.ts';
import { utcDay } from '../game/save.ts';
import type { Game } from '../game/useGame.ts';
import { PlayScreen, seedFromLocation } from './PlayScreen.tsx';
import { RunScreen } from './RunScreen.tsx';

/** A game sitting in `state`, whose actions do nothing. */
function gameIn(state: RunState): Game {
  return { seed: 'p3-c1', state, actions: [], error: null, dispatch: () => {}, restart: () => {} };
}

/** An engine whose run starts in `state`. */
const startingIn = (state: RunState): GameEngine => ({ start: () => state, applyAction });

function renderPlay(state: RunState) {
  render(
    <MemoryRouter>
      <PlayScreen seed="p2-c3" engine={startingIn(state)} />
    </MemoryRouter>,
  );
}

describe('/play by phase', () => {
  it('map: the dungeon screen', () => {
    renderPlay(fixtureMapRun());
    expect(screen.getByRole('list', { name: 'Sites' })).toBeInTheDocument();
  });

  it('combat: the combat screen', () => {
    renderPlay(fixtureRun());
    expect(screen.getByLabelText('Turn 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /end turn/i })).toBeInTheDocument();
  });

  it("combat: the day's modifiers, and costs after them (task O3-C1)", () => {
    renderPlay(
      fixtureRun((state) => {
        state.modifiers = ['hot-and-cold', 'iron-hides'];
      }),
    );
    const list = screen.getByRole('list', { name: "Today's modifiers" });
    for (const id of ['hot-and-cold', 'iron-hides']) {
      expect(list).toHaveTextContent(MODIFIERS[id]!.name);
      expect(list).toHaveTextContent(MODIFIERS[id]!.text);
    }
    // Kip is a Fire card: Hot and Cold takes 1 off its cost. Nix is Frost: 1 more.
    const kip = CARDS.kip!;
    const nix = CARDS.nix!;
    expect(screen.getByRole('button', { name: new RegExp(`^${kip.name}:`) })).toHaveAccessibleName(
      expect.stringContaining(`Cost ${Math.max(0, kip.cost - 1)}.`),
    );
    expect(screen.getByRole('button', { name: new RegExp(`^${nix.name}:`) })).toHaveAccessibleName(
      expect.stringContaining(`Cost ${nix.cost + 1}.`),
    );
  });

  it('reward: the reward screen with the offers', () => {
    renderPlay(
      fixtureMapRun((state) => {
        state.phase = 'reward';
        state.rewardOffers = ['pyra', 'nix', 'vex'];
      }),
    );
    expect(screen.getByRole('heading', { name: 'Choose a card' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Offered cards' })).toHaveTextContent(
      'Pyra, the Ember Witch',
    );
  });

  it('shrine: the shrine screen', () => {
    renderPlay(
      fixtureMapRun((state) => {
        state.phase = 'shrine';
        state.pos = { x: 12, y: 9 }; // shrine n5
      }),
    );
    expect(screen.getByRole('heading', { name: 'A quiet shrine' })).toBeInTheDocument();
  });

  it('ended: the run summary, won or lost', () => {
    renderPlay(
      fixtureMapRun((state) => {
        state.phase = 'ended';
        state.outcome = 'won';
        state.nodesCleared = 10;
      }),
    );
    expect(screen.getByRole('heading', { name: 'Dungeon cleared!' })).toBeInTheDocument();
    expect(screen.getByText('Sites cleared').nextElementSibling).toHaveTextContent('10 / 10');
  });

  it('ended and lost', () => {
    renderPlay(
      fixtureMapRun((state) => {
        state.phase = 'ended';
        state.outcome = 'lost';
      }),
    );
    expect(screen.getByRole('heading', { name: 'You fell' })).toBeInTheDocument();
  });

  it('follows the phase when an action changes it', async () => {
    // The fixture fight on a fake engine whose endTurn wins it and returns to the map.
    const engine: GameEngine = {
      start: () => fixtureRun(),
      applyAction: () => ({ ok: true, state: fixtureMapRun() }),
    };
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <PlayScreen seed="p2-c3" engine={engine} />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: /end turn/i }));
    expect(screen.getByRole('list', { name: 'Sites' })).toBeInTheDocument();
  });
});

// Task P3-C1: the run's mode is shown on every screen of the run.
describe('the Official or Practice badge', () => {
  const phases: [string, RunState][] = [
    ['map', fixtureMapRun()],
    ['combat', fixtureRun()],
    [
      'reward',
      fixtureMapRun((state) => {
        state.phase = 'reward';
        state.rewardOffers = ['pyra', 'nix', 'vex'];
      }),
    ],
    [
      'shrine',
      fixtureMapRun((state) => {
        state.phase = 'shrine';
        state.pos = { x: 12, y: 9 };
      }),
    ],
  ];

  it.each(phases)('an official run shows "Official run" in the %s phase', (_phase, state) => {
    render(
      <MemoryRouter>
        <RunScreen game={gameIn(state)} run={{ date: '2026-11-30', mode: 'official' }} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('run-mode')).toHaveTextContent('Official run');
  });

  it.each(phases)('a practice run shows "Practice run" in the %s phase', (_phase, state) => {
    render(
      <MemoryRouter>
        <RunScreen game={gameIn(state)} run={{ date: '2026-11-30', mode: 'practice' }} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('run-mode')).toHaveTextContent('Practice run');
  });

  it('stays the same after an action changes the phase', async () => {
    const engine: GameEngine = {
      start: () => fixtureRun(),
      applyAction: () => ({ ok: true, state: fixtureMapRun() }),
    };
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <PlayScreen seed="p3-c1" date={utcDay(new Date())} mode="official" engine={engine} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('run-mode')).toHaveTextContent('Official run');
    await user.click(screen.getByRole('button', { name: /end turn/i }));
    expect(screen.getByRole('list', { name: 'Sites' })).toBeInTheDocument();
    expect(screen.getByTestId('run-mode')).toHaveTextContent('Official run');
  });
});

describe('/play without a run', () => {
  it('sends the player to Today when no seed was passed', () => {
    render(
      <MemoryRouter>
        <PlayScreen engine={startingIn(fixtureMapRun())} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'No run in progress' })).toBeInTheDocument();
  });

  it('reads the seed from the location state', () => {
    expect(seedFromLocation({ seed: 'abc', date: '2026-11-23', mode: 'practice' })).toBe('abc');
    expect(seedFromLocation(null)).toBeNull();
    expect(seedFromLocation({ seed: '' })).toBeNull();
    expect(seedFromLocation('abc')).toBeNull();
  });

  it('shows a message when the engine cannot start the run', () => {
    const broken: GameEngine = {
      start: () => {
        throw new Error('not implemented: createRun (task P2-A3)');
      },
      applyAction,
    };
    // React logs the caught error; keep the test output quiet.
    const original = console.error;
    console.error = () => {};
    try {
      render(
        <MemoryRouter>
          <PlayScreen seed="p2-c3" engine={broken} />
        </MemoryRouter>,
      );
    } finally {
      console.error = original;
    }
    expect(screen.getByRole('alert')).toHaveTextContent('This run could not be started.');
  });
});
