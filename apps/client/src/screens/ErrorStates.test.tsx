// Game error states (task P3-C4), on the mock API: a failed dungeon load, a failed submit,
// and 409 ENGINE_VERSION_MISMATCH.
import { applyAction, ENGINE_VERSION } from '@daily-delve/shared';
import type { Action } from '@daily-delve/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthContext.tsx';
import { fixtureDungeon, fixtureMapRun } from '../game/fixtures/index.ts';
import { readSave, utcDay, writeSave } from '../game/save.ts';
import type { RunSave } from '../game/save.ts';
import type { GameEngine } from '../game/useGame.ts';
import { DEMO_USERNAME, logInAs } from '../mocks/data.ts';
import { server } from '../mocks/server.ts';
import { HomeScreen } from './HomeScreen.tsx';
import { PlayScreen } from './PlayScreen.tsx';
import { RunSummaryScreen } from './RunSummaryScreen.tsx';

const today = utcDay(new Date());
const ended = fixtureMapRun((state) => {
  state.phase = 'ended';
  state.outcome = 'lost';
  state.nodesCleared = 2;
});
const ACTIONS: Action[] = [{ type: 'move', dir: 'N' }];
const SAVE: RunSave = {
  date: today,
  mode: 'official',
  engineVersion: ENGINE_VERSION,
  seed: ended.seed,
  modifiers: [],
  actions: ACTIONS,
};

beforeEach(() => {
  logInAs(DEMO_USERNAME);
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe('a failed dungeon load', () => {
  it("Today: a server error shows Retry, and Retry loads today's dungeon", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        '/api/dungeons/today',
        () => HttpResponse.json({ error: { code: 'INTERNAL', message: 'boom' } }, { status: 500 }),
        { once: true },
      ),
    );
    render(
      <MemoryRouter>
        <AuthProvider>
          <HomeScreen preview={fixtureDungeon} />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Today's dungeon could not be loaded.",
    );
    expect(screen.queryByRole('button', { name: 'Official run' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'Official run' })).toBeInTheDocument();
  });

  it('/play: a dungeon that cannot be built shows Retry, and Retry builds it again', async () => {
    const user = userEvent.setup();
    let broken = true;
    const flaky: GameEngine = {
      start: () => {
        if (broken) throw new Error('generateDungeon failed');
        return fixtureMapRun();
      },
      applyAction,
    };
    const original = console.error;
    console.error = () => {}; // React logs the caught error
    try {
      render(
        <MemoryRouter>
          <PlayScreen seed="p3-c4" engine={flaky} />
        </MemoryRouter>,
      );
    } finally {
      console.error = original;
    }
    expect(screen.getByRole('alert')).toHaveTextContent('This run could not be started.');
    broken = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByRole('list', { name: 'Sites' })).toBeInTheDocument();
  });
});

describe('a failed submit', () => {
  it('a server error offers Retry, keeps the save, and Retry submits it', async () => {
    const user = userEvent.setup();
    writeSave(SAVE);
    server.use(
      http.post(
        '/api/runs',
        () => HttpResponse.json({ error: { code: 'INTERNAL', message: 'boom' } }, { status: 500 }),
        { once: true },
      ),
    );
    render(
      <MemoryRouter>
        <RunSummaryScreen state={ended} actions={ACTIONS} run={{ date: today, mode: 'official' }} />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Could not submit.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Your run is saved.');
    expect(readSave()).toEqual(SAVE);

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Verified.')).toBeInTheDocument();
    expect(readSave()).toBeNull();
  });
});

describe('409 ENGINE_VERSION_MISMATCH', () => {
  it('tells the player to reload, offers a Reload button, and discards the save', async () => {
    const user = userEvent.setup();
    // Whatever the save holds, it cannot be replayed by the server: it is discarded.
    writeSave({ ...SAVE, actions: [...ACTIONS, { type: 'endTurn' }] });
    server.use(
      http.post('/api/runs', () =>
        HttpResponse.json(
          { error: { code: 'ENGINE_VERSION_MISMATCH', message: 'The server runs 9.9.9' } },
          { status: 409 },
        ),
      ),
    );
    const reload = vi.fn();
    render(
      <MemoryRouter>
        <RunSummaryScreen
          state={ended}
          actions={ACTIONS}
          run={{ date: today, mode: 'official' }}
          reload={reload}
        />
      </MemoryRouter>,
    );
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The game was updated.');
    expect(alert).toHaveTextContent('Reload the page');
    expect(readSave()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalledOnce();
  });
});
