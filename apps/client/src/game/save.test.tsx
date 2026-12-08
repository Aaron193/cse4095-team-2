// Save and resume (task P2-C7): every action is saved to `dd.run.v1`, a reload mid-fight
// rebuilds the same state with simulate, and a stale save is discarded.
import {
  applyAction,
  createRun,
  ENGINE_VERSION,
  hashState,
  legalActions,
} from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PlayScreen } from '../screens/PlayScreen.tsx';
import { readSave, resumeSave, SAVE_KEY, writeSave } from './save.ts';
import type { RunSave } from './save.ts';

const SEED = 'p2-c7-seed';
const DATE = '2026-11-29';
const now = () => new Date(`${DATE}T15:00:00.000Z`);

/** The moves from the start to the first site on a shortest gate-free path. */
function walkToFirstSite(start: RunState): Action[] {
  const { width, height, tiles, nodes } = start.dungeon;
  const goals = new Set(nodes.map((n) => n.y * width + n.x));
  const steps = [
    ['N', 0, -1],
    ['E', 1, 0],
    ['S', 0, 1],
    ['W', -1, 0],
  ] as const;
  const path = new Map<number, Action[]>([[start.pos.y * width + start.pos.x, []]]);
  const queue = [[start.pos.x, start.pos.y] as const];
  while (queue.length > 0) {
    const [x, y] = queue.shift()!;
    for (const [dir, dx, dy] of steps) {
      const nx = x + dx;
      const ny = y + dy;
      const key = ny * width + nx;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (path.has(key) || tiles[ny]![nx] !== '.') continue;
      const moves: Action[] = [...path.get(y * width + x)!, { type: 'move', dir }];
      if (goals.has(key)) return moves;
      path.set(key, moves);
      queue.push([nx, ny]);
    }
  }
  throw new Error('no site reachable');
}

function replay(actions: readonly Action[]): RunState {
  let state = createRun(SEED);
  for (const action of actions) {
    const result = applyAction(state, action);
    if (!result.ok) throw new Error(result.error.message);
    state = result.state;
  }
  return state;
}

/** A save standing in the first fight of the run (the first site is always a fight). */
function midFightSave(): RunSave {
  const actions = walkToFirstSite(createRun(SEED));
  expect(replay(actions).phase).toBe('combat');
  return {
    date: DATE,
    mode: 'practice',
    engineVersion: ENGINE_VERSION,
    seed: SEED,
    modifiers: [],
    actions,
  };
}

const openPlay = () =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/play' }]}>
      <PlayScreen now={now} />
    </MemoryRouter>,
  );

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe('save and resume', () => {
  it('saves after every action, and a reload mid-fight gets the same hashState', async () => {
    writeSave(midFightSave());
    const user = userEvent.setup();
    const first = openPlay();
    expect(screen.getByLabelText('Turn 1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /end turn/i }));
    expect(screen.getByLabelText('Turn 2')).toBeInTheDocument();
    const saved = readSave()!;
    expect(saved.actions).toEqual([...midFightSave().actions, { type: 'endTurn' }]);
    const expected = hashState(replay(saved.actions));

    // Reload: a fresh /play rebuilds the run from the save alone.
    first.unmount();
    openPlay();
    expect(screen.getByLabelText('Turn 2')).toBeInTheDocument();
    const resumed = resumeSave(DATE)!;
    expect(hashState(resumed.game.state)).toBe(expected);
    expect(legalActions(resumed.game.state)).toContainEqual({ type: 'endTurn' });
  });

  it('resumes the run the Today screen started when the save is for it', () => {
    writeSave(midFightSave());
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/play', state: { seed: SEED, date: DATE, mode: 'practice' } },
        ]}
      >
        <PlayScreen now={now} />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Turn 1')).toBeInTheDocument();
  });

  it('starts fresh when the Today screen starts a different run', () => {
    writeSave(midFightSave());
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/play', state: { seed: SEED, date: DATE, mode: 'official' } },
        ]}
      >
        <PlayScreen now={now} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('list', { name: 'Sites' })).toBeInTheDocument();
  });

  it('discards a save from another engine version', () => {
    writeSave({ ...midFightSave(), engineVersion: '0.0.1' });
    openPlay();
    expect(screen.getByRole('heading', { name: 'No run in progress' })).toBeInTheDocument();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });

  it('discards a save from another day', () => {
    writeSave({ ...midFightSave(), date: '2026-11-28' });
    openPlay();
    expect(screen.getByRole('heading', { name: 'No run in progress' })).toBeInTheDocument();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });

  it('discards a stale save when a reload keeps the old Today navigation state', () => {
    const date = '2026-11-28';
    writeSave({ ...midFightSave(), date });
    render(
      <MemoryRouter
        initialEntries={[{ pathname: '/play', state: { seed: SEED, date, mode: 'practice' } }]}
      >
        <PlayScreen now={now} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'No run in progress' })).toBeInTheDocument();
    expect(readSave()).toBeNull();
  });

  it('discards a save whose actions no longer replay, and ignores one it cannot read', () => {
    writeSave({ ...midFightSave(), actions: [{ type: 'endTurn' }] });
    expect(resumeSave(DATE)).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    localStorage.setItem(SAVE_KEY, '{not json');
    expect(readSave()).toBeNull();
  });
});
