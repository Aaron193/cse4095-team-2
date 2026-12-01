// The profile on the mock API (task P2-D5): who I am, and my run history or its empty state.
// The mock's demo account `delver` has five runs: two today, two yesterday, one before.
import type { RunListResponse } from '@daily-delve/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../auth/AuthContext.tsx';
import { DEMO_USERNAME, logInAs } from '../mocks/data.ts';
import { server } from '../mocks/server.ts';
import { ProfileScreen, resultOf } from './ProfileScreen.tsx';

function renderProfile(pageSize?: number) {
  render(
    <MemoryRouter>
      <AuthProvider>
        <ProfileScreen {...(pageSize ? { pageSize } : {})} />
      </AuthProvider>
    </MemoryRouter>,
  );
}

const historyRows = async () => {
  const table = await screen.findByRole('table', { name: 'Run history' });
  return within(table.querySelector('tbody')!).getAllByRole('row');
};

beforeEach(() => {
  logInAs(DEMO_USERNAME);
});

describe('ProfileScreen', () => {
  it('shows the username, display name, and join date', async () => {
    renderProfile();
    expect(await screen.findByText('delver')).toBeInTheDocument();
    const value = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling;
    expect(value('Display name')).toHaveTextContent('Delver');
    expect(value('Joined')).toHaveTextContent(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('lists the run history newest first: date, mode, result, score, verified', async () => {
    renderProfile();
    const rows = await historyRows();
    expect(rows).toHaveLength(5);
    expect(screen.getByRole('heading', { name: 'Run history (5)' })).toBeInTheDocument();
    const cells = (i: number) =>
      within(rows[i]!)
        .getAllByRole('cell')
        .map((c) => c.textContent);
    // Today: a won practice run, then (earlier) a rejected practice run.
    expect(cells(0).slice(1, 5)).toEqual(['Practice', 'Won', '1738', 'Yes']);
    expect(cells(1).slice(1, 5)).toEqual(['Practice', 'Rejected (RESULT_MISMATCH)', '0', 'No']);
    // Yesterday: an official loss, then a practice loss.
    expect(cells(2).slice(1, 5)).toEqual(['Official', 'Lost', '890', 'Yes']);
    expect(cells(3).slice(1, 5)).toEqual(['Practice', 'Lost', '430', 'Yes']);
    expect(cells(4).slice(1, 5)).toEqual(['Official', 'Won', '1743', 'Yes']);
    const dates = rows.map((row) => within(row).getAllByRole('cell')[0]!.textContent!);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it('pages a long history', async () => {
    const user = userEvent.setup();
    renderProfile(2);
    expect(await historyRows()).toHaveLength(2);
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 2 of 3');
    expect(await historyRows()).toHaveLength(2);
  });

  it('shows the empty state for a player with no runs', async () => {
    server.use(
      http.get('/api/me/runs', () => HttpResponse.json<RunListResponse>({ runs: [], total: 0 })),
    );
    renderProfile();
    expect(await screen.findByText("No runs yet. Play today's dungeon.")).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Today' })).toBeInTheDocument();
  });

  it('names results', () => {
    expect(resultOf({ outcome: 'won' })).toBe('Won');
    expect(resultOf({ outcome: 'lost' })).toBe('Lost');
    expect(resultOf({ outcome: null })).toBe('Rejected');
  });
});
