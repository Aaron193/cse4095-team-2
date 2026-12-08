// The run summary and submit (task P2-C9), on the mock API: the four response states, the
// result shown, the save cleared or kept, and one request per click however fast the clicks.
import { ENGINE_VERSION, summarize } from '@daily-delve/shared';
import type { Action } from '@daily-delve/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fixtureMapRun } from '../game/fixtures/index.ts';
import { readSave, writeSave } from '../game/save.ts';
import type { RunSave } from '../game/save.ts';
import { logInAs, DEMO_USERNAME } from '../mocks/data.ts';
import { server } from '../mocks/server.ts';
import { RunSummaryScreen } from './RunSummaryScreen.tsx';

const ended = fixtureMapRun((state) => {
  state.phase = 'ended';
  state.outcome = 'lost';
  state.nodesCleared = 3;
  state.stats.turns = 25;
  state.stats.comboTriggers = 4;
});
const ACTIONS: Action[] = [{ type: 'move', dir: 'N' }, { type: 'endTurn' }];

// The mock API rejects a run with no actions and verifies any other, and its date rule needs
// today's date.
const today = new Date().toISOString().slice(0, 10);

function renderSummary(mode: 'official' | 'practice' = 'official', actions = ACTIONS) {
  render(
    <MemoryRouter>
      <RunSummaryScreen state={ended} actions={actions} run={{ date: today, mode }} />
    </MemoryRouter>,
  );
}

/** Counts every POST /api/runs while still letting the mock answer it. */
function countRequests() {
  const counter = { calls: 0 };
  server.events.on('request:start', ({ request }) => {
    if (request.method === 'POST' && new URL(request.url).pathname === '/api/runs') {
      counter.calls += 1;
    }
  });
  return counter;
}

beforeEach(() => {
  logInAs(DEMO_USERNAME);
  localStorage.clear();
  writeSave({
    date: today,
    mode: 'official',
    engineVersion: ENGINE_VERSION,
    seed: ended.seed,
    modifiers: [],
    actions: ACTIONS,
  });
});

afterEach(() => {
  server.events.removeAllListeners();
  localStorage.clear();
});

describe('RunSummaryScreen', () => {
  it('shows the outcome, sites cleared out of the total, score, and turns', async () => {
    renderSummary();
    // Let the submit finish inside this test, so it cannot land in the next one's mock data.
    await screen.findByText('Verified.');
    expect(screen.getByRole('heading', { name: 'You fell' })).toBeInTheDocument();
    const value = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling;
    expect(value('Sites cleared')).toHaveTextContent('3 / 10');
    expect(value('Score')).toHaveTextContent(String(summarize(ended).score));
    expect(value('Turns')).toHaveTextContent('25');
    expect(screen.getByText(/Official run/)).toBeInTheDocument();
  });

  it('Verified: shows the rank of an official run and clears the save', async () => {
    renderSummary();
    expect(await screen.findByText('Verified.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Rank \d+ today\./);
    expect(readSave()).toBeNull();
  });

  it('Verified practice run: no rank', async () => {
    renderSummary('practice');
    expect(await screen.findByText('Verified.')).toBeInTheDocument();
    expect(screen.getByRole('status')).not.toHaveTextContent('Rank');
  });

  it('Rejected: shows the reason and clears the save', async () => {
    writeSave({ ...readSave()!, actions: [] });
    renderSummary('official', []); // the mock rejects a run with no actions
    expect(await screen.findByRole('alert')).toHaveTextContent('Rejected: RUN_INCOMPLETE');
    expect(readSave()).toBeNull();
  });

  it('Already submitted: says so and clears the save', async () => {
    server.use(
      http.post('/api/runs', () =>
        HttpResponse.json(
          { error: { code: 'OFFICIAL_ALREADY_SUBMITTED', message: 'in already' } },
          { status: 409 },
        ),
      ),
    );
    renderSummary();
    expect(await screen.findByText('Already submitted.')).toBeInTheDocument();
    expect(readSave()).toBeNull();
  });

  it('Network failure: offers Retry and keeps the save', async () => {
    server.use(http.post('/api/runs', () => HttpResponse.error()));
    renderSummary();
    expect(await screen.findByText('Could not submit.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(readSave()).not.toBeNull();
  });

  it('keeps a different run saved while the submission is pending', async () => {
    const counter = countRequests();
    renderSummary();
    const newer: RunSave = { ...readSave()!, actions: [{ type: 'move', dir: 'E' }] };
    writeSave(newer);

    await screen.findByText('Verified.');
    expect(counter.calls).toBe(1);
    expect(readSave()).toEqual(newer);
  });

  it('sends exactly one request when the summary opens', async () => {
    const counter = countRequests();
    renderSummary();
    await screen.findByText('Verified.');
    expect(counter.calls).toBe(1);
  });

  it('sends one request for a double click on Retry, and then verifies', async () => {
    server.use(http.post('/api/runs', () => HttpResponse.error(), { once: true }));
    const user = userEvent.setup();
    const counter = countRequests();
    renderSummary();
    await screen.findByText('Could not submit.');
    expect(counter.calls).toBe(1);

    await user.dblClick(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Verified.')).toBeInTheDocument();
    expect(counter.calls).toBe(2);
    expect(readSave()).toBeNull();
  });

  it('sends nothing for a run with no date (a test fight or a demo)', () => {
    const counter = countRequests();
    render(
      <MemoryRouter>
        <RunSummaryScreen state={ended} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(counter.calls).toBe(0);
  });
});
