// The leaderboard on the mock API (task P2-D4): a full page, the empty state, and my row
// highlighted, or pinned when it is off the page. The mock seeds twelve official runs today.
import { FALLBACK_FLAVOR } from '@daily-delve/shared';
import type { LeaderboardResponse } from '@daily-delve/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router';
import { fixtureMapRun } from '../game/fixtures/index.ts';
import { DEMO_USERNAME, logInAs } from '../mocks/data.ts';
import { MOCK_FLAVOR } from '../mocks/handlers.ts';
import { server } from '../mocks/server.ts';
import { LeaderboardScreen, reached, timeOfDay } from './LeaderboardScreen.tsx';
import { RunSummaryScreen } from './RunSummaryScreen.tsx';

const bodyRows = (table: HTMLElement) => within(table.querySelector('tbody')!).getAllByRole('row');

describe('LeaderboardScreen', () => {
  it('shows a full page in the server order, with my row highlighted', async () => {
    logInAs('nightjar'); // third today
    render(<LeaderboardScreen />);
    const table = await screen.findByRole('table', { name: 'Leaderboard' });
    const rows = bodyRows(table);
    expect(rows).toHaveLength(12);
    expect(rows.map((row) => within(row).getAllByRole('cell')[0]!.textContent)).toEqual(
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
    const first = within(rows[0]!).getAllByRole('cell');
    expect(first.map((cell) => cell.textContent)).toEqual([
      '1',
      'Mossbeard',
      'Cleared',
      '1802',
      '36',
      expect.stringMatching(/^\d\d:\d\d$/),
    ]);
    expect(within(rows[5]!).getByText('10 sites')).toBeInTheDocument();

    const mine = rows.filter((row) => row.getAttribute('aria-current') === 'true');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toHaveTextContent('Nightjar (you)');
    expect(screen.queryByRole('rowgroup', { name: 'Your run' })).not.toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });

  it('pins my row under the table when it is off this page', async () => {
    logInAs('quill'); // twelfth
    render(<LeaderboardScreen pageSize={5} />);
    const table = await screen.findByRole('table', { name: 'Leaderboard' });
    expect(bodyRows(table)).toHaveLength(5);
    const pinned = screen.getByRole('rowgroup', { name: 'Your run' });
    expect(within(pinned).getByRole('row')).toHaveTextContent(/^12\s*Quill \(you\)1 site/);
    expect(within(pinned).getByRole('row')).toHaveAttribute('aria-current', 'true');
  });

  it('pages with Next and Previous', async () => {
    logInAs('quill');
    const user = userEvent.setup();
    render(<LeaderboardScreen pageSize={5} />);
    await screen.findByText('Page 1 of 3');
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 2 of 3');
    const rows = bodyRows(screen.getByRole('table', { name: 'Leaderboard' }));
    expect(within(rows[0]!).getAllByRole('cell')[0]).toHaveTextContent('6');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 3 of 3');
    // Quill is on this page now: highlighted in place, not pinned.
    expect(screen.queryByRole('rowgroup', { name: 'Your run' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('shows the empty state when nobody has played today', async () => {
    server.use(
      http.get('/api/leaderboard', () =>
        HttpResponse.json<LeaderboardResponse>({
          date: '2026-11-29',
          flavor: FALLBACK_FLAVOR,
          total: 0,
          entries: [],
          me: null,
        }),
      ),
    );
    render(<LeaderboardScreen />);
    expect(await screen.findByText('No runs yet today. Be the first.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it("shows the day's dungeon name and theme in the header (task O4-C1)", async () => {
    render(<LeaderboardScreen />);
    const flavor = await screen.findByTestId('dungeon-flavor');
    expect(flavor).toHaveTextContent(MOCK_FLAVOR.name);
    expect(flavor).toHaveTextContent(MOCK_FLAVOR.theme);
  });

  it('shows the fallback name for a day without flavor (task O4-C1)', async () => {
    server.use(
      http.get('/api/leaderboard', () =>
        HttpResponse.json<LeaderboardResponse>({
          date: '2026-11-29',
          flavor: FALLBACK_FLAVOR,
          total: 0,
          entries: [],
          me: null,
        }),
      ),
    );
    render(<LeaderboardScreen />);
    const flavor = await screen.findByTestId('dungeon-flavor');
    expect(flavor).toHaveTextContent(FALLBACK_FLAVOR.name);
    expect(flavor).toHaveTextContent(FALLBACK_FLAVOR.theme);
  });

  it('offers Retry when the request fails', async () => {
    server.use(http.get('/api/leaderboard', () => HttpResponse.error(), { once: true }));
    const user = userEvent.setup();
    render(<LeaderboardScreen />);
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('table', { name: 'Leaderboard' })).toBeInTheDocument();
  });

  it('words progress and time the same everywhere', () => {
    expect(reached({ outcome: 'won', nodesCleared: 12 })).toBe('Cleared');
    expect(reached({ outcome: 'lost', nodesCleared: 5 })).toBe('5 sites');
    expect(reached({ outcome: 'lost', nodesCleared: 1 })).toBe('1 site');
    expect(timeOfDay('2026-11-29T09:14:03.000Z')).toBe('09:14');
  });
});

describe('paging while the next page loads', () => {
  it('never labels the old rows with the new page number', async () => {
    logInAs('quill');
    const user = userEvent.setup();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    render(<LeaderboardScreen pageSize={5} />);
    await screen.findByText('Page 1 of 3');
    // Hold the second page's answer until the test lets it go.
    server.use(
      http.get(
        '/api/leaderboard',
        // Returning nothing hands the request on to the mock API's own handler.
        async () => {
          await gate;
        },
        { once: true },
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.queryByText('Page 2 of 3')).not.toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Leaderboard' })).not.toBeInTheDocument();
    release();
    await screen.findByText('Page 2 of 3');
    const rows = bodyRows(screen.getByRole('table', { name: 'Leaderboard' }));
    expect(within(rows[0]!).getAllByRole('cell')[0]).toHaveTextContent('6');
  });
});

// Task P3-D1: after an official submit the new row appears without a manual reload.
describe('refresh after a submit', () => {
  it('a run verified on the summary screen shows up on the open leaderboard', async () => {
    logInAs(DEMO_USERNAME); // delver has no official run today
    const today = new Date().toISOString().slice(0, 10);
    const ended = fixtureMapRun((state) => {
      state.phase = 'ended';
      state.outcome = 'won';
      state.nodesCleared = 10;
    });
    const { rerender } = render(
      <MemoryRouter>
        <LeaderboardScreen />
      </MemoryRouter>,
    );
    const table = await screen.findByRole('table', { name: 'Leaderboard' });
    expect(bodyRows(table)).toHaveLength(12);
    expect(screen.queryByText(/\(you\)/)).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <LeaderboardScreen />
        <RunSummaryScreen
          state={ended}
          actions={[{ type: 'move', dir: 'E' }]}
          run={{ date: today, mode: 'official' }}
        />
      </MemoryRouter>,
    );
    await screen.findByText('Verified.');
    expect(await screen.findByText(/Delver/, { selector: 'td' })).toHaveTextContent('Delver (you)');
    expect(bodyRows(screen.getByRole('table', { name: 'Leaderboard' }))).toHaveLength(13);
  });

  it('the summary links to the leaderboard', async () => {
    logInAs(DEMO_USERNAME);
    const ended = fixtureMapRun((state) => {
      state.phase = 'ended';
      state.outcome = 'lost';
    });
    render(
      <MemoryRouter>
        <RunSummaryScreen state={ended} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Leaderboard' })).toHaveAttribute(
      'href',
      '/leaderboard',
    );
  });
});
