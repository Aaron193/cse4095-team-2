// The profile's data operations on the mock API: deleting a run (task P3-D2), changing the
// display name and the password (task P3-D3), and deleting the account (task P3-D4).
// The mock's demo account `delver` has five runs: today a won practice run and a rejected
// practice run; yesterday an official loss and a practice loss; before that an official win.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { getLeaderboard, login } from '../api/client.ts';
import { AuthProvider } from '../auth/AuthContext.tsx';
import { AppHeader } from '../components/AppHeader.tsx';
import { DEMO_USERNAME, logInAs, mockData, MOCK_PASSWORD } from '../mocks/data.ts';
import { canDelete, ProfileScreen } from './ProfileScreen.tsx';

function RegisterProbe() {
  const location = useLocation();
  return <h1 data-state={JSON.stringify(location.state)}>Register page</h1>;
}

function renderProfile() {
  render(
    <MemoryRouter initialEntries={['/profile']}>
      <AuthProvider>
        <AppHeader />
        <Routes>
          <Route path="/profile" element={<ProfileScreen />} />
          <Route path="/register" element={<RegisterProbe />} />
        </Routes>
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

describe('deleting a run (P3-D2)', () => {
  it('offers Delete on every run except a verified official one', async () => {
    renderProfile();
    const rows = await historyRows();
    const hasDelete = rows.map(
      (row) => within(row).queryByRole('button', { name: /^Delete/ }) !== null,
    );
    // practice won, practice rejected, official lost (verified), practice lost, official won (verified)
    expect(hasDelete).toEqual([true, true, false, true, false]);
    expect(canDelete({ official: true, verified: false })).toBe(true);
    expect(canDelete({ official: true, verified: true })).toBe(false);
    expect(canDelete({ official: false, verified: true })).toBe(true);
  });

  it('asks first; Keep keeps the run', async () => {
    const user = userEvent.setup();
    renderProfile();
    const [first] = await historyRows();
    await user.click(within(first!).getByRole('button', { name: /^Delete practice run/ }));
    expect(within(first!).getByRole('group', { name: /^Delete practice run/ })).toHaveTextContent(
      'Delete this run?',
    );
    await user.click(within(first!).getByRole('button', { name: 'Keep' }));
    expect(await historyRows()).toHaveLength(5);
    expect(mockData().runs.filter((run) => run.userId === mockData().sessionUserId)).toHaveLength(
      5,
    );
  });

  it('a deleted practice run leaves the list and the server', async () => {
    const user = userEvent.setup();
    renderProfile();
    const [first] = await historyRows();
    const before = within(first!).getAllByRole('cell')[3]!.textContent; // its score, 1738
    await user.click(within(first!).getByRole('button', { name: /^Delete practice run/ }));
    await user.click(within(first!).getByRole('button', { name: 'Yes, delete' }));
    expect(await screen.findByRole('heading', { name: 'Run history (4)' })).toBeInTheDocument();
    const rows = await historyRows();
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => within(row).getAllByRole('cell')[3]!.textContent)).not.toContain(
      before,
    );
  });
});

describe('display name (P3-D3)', () => {
  it('saves a new display name, shown in the header and on the leaderboard', async () => {
    const user = userEvent.setup();
    renderProfile();
    const field = await screen.findByLabelText('Display name', { selector: 'input' });
    await user.clear(field);
    await user.type(field, 'Lantern Bearer');
    await user.click(screen.getByRole('button', { name: 'Save name' }));
    expect(await screen.findByText('Display name saved.')).toBeInTheDocument();
    const facts = screen.getByText('Display name', { selector: 'dt' }).nextElementSibling;
    expect(facts).toHaveTextContent('Lantern Bearer');
    expect(screen.getByRole('banner')).toHaveTextContent('Lantern Bearer');
    const board = await getLeaderboard({ date: mockData().seededDay });
    expect(board.entries.every((entry) => entry.displayName !== 'Delver')).toBe(true);
  });

  it('refuses an empty or too-long name before sending, and shows server errors', async () => {
    const user = userEvent.setup();
    renderProfile();
    const field = await screen.findByLabelText('Display name', { selector: 'input' });
    await user.clear(field);
    await user.click(screen.getByRole('button', { name: 'Save name' }));
    expect(screen.getByText('Enter a display name.')).toBeInTheDocument();
    await user.type(field, 'x'.repeat(25));
    await user.click(screen.getByRole('button', { name: 'Save name' }));
    expect(screen.getByText('Use at most 24 characters.')).toBeInTheDocument();
  });
});

describe('password (P3-D3)', () => {
  it('changes the password: the new one logs in and the old one fails', async () => {
    const user = userEvent.setup();
    renderProfile();
    await user.type(await screen.findByLabelText('Current password'), MOCK_PASSWORD);
    await user.type(screen.getByLabelText('New password'), 'a brand new secret');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText(/Password changed/)).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    await expect(login({ username: DEMO_USERNAME, password: MOCK_PASSWORD })).rejects.toMatchObject(
      {
        code: 'INVALID_CREDENTIALS',
      },
    );
    await expect(
      login({ username: DEMO_USERNAME, password: 'a brand new secret' }),
    ).resolves.toBeTruthy();
  });

  it('a wrong current password is shown beside it, and nothing changes', async () => {
    const user = userEvent.setup();
    renderProfile();
    await user.type(await screen.findByLabelText('Current password'), 'not my password');
    await user.type(screen.getByLabelText('New password'), 'a brand new secret');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('That password is not right.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
    await expect(login({ username: DEMO_USERNAME, password: MOCK_PASSWORD })).resolves.toBeTruthy();
  });

  it('checks the new password length before sending', async () => {
    const user = userEvent.setup();
    renderProfile();
    await user.type(await screen.findByLabelText('Current password'), MOCK_PASSWORD);
    await user.type(screen.getByLabelText('New password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
  });
});

describe('deleting the account (P3-D4)', () => {
  it('asks for the password and the typed username, deletes, logs out, and goes to /register', async () => {
    const user = userEvent.setup();
    const id = mockData().users.find((u) => u.username === DEMO_USERNAME)!.id;
    expect(mockData().runs.some((run) => run.userId === id)).toBe(true);
    renderProfile();
    await user.click(await screen.findByRole('button', { name: 'Delete account…' }));
    const form = screen.getByRole('form', { name: 'Delete your account' });
    const confirm = within(form).getByRole('button', { name: 'Delete my account' });
    expect(confirm).toBeDisabled();
    await user.type(within(form).getByLabelText('Password'), MOCK_PASSWORD);
    await user.type(within(form).getByLabelText(/Type your username/), 'delve');
    expect(confirm).toBeDisabled();
    await user.type(within(form).getByLabelText(/Type your username/), 'r');
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    expect(await screen.findByRole('heading', { name: 'Register page' })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent(/Log in/i);
    expect(mockData().users.some((u) => u.username === DEMO_USERNAME)).toBe(false);
    expect(mockData().runs.some((run) => run.userId === id)).toBe(false);
    await expect(login({ username: DEMO_USERNAME, password: MOCK_PASSWORD })).rejects.toMatchObject(
      {
        code: 'INVALID_CREDENTIALS',
      },
    );
  });

  it('a wrong password keeps the account and says so', async () => {
    const user = userEvent.setup();
    renderProfile();
    await user.click(await screen.findByRole('button', { name: 'Delete account…' }));
    const form = screen.getByRole('form', { name: 'Delete your account' });
    await user.type(within(form).getByLabelText('Password'), 'not my password');
    await user.type(within(form).getByLabelText(/Type your username/), DEMO_USERNAME);
    await user.click(within(form).getByRole('button', { name: 'Delete my account' }));
    expect(await within(form).findByText('That password is not right.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Register page' })).not.toBeInTheDocument();
    expect(mockData().users.some((u) => u.username === DEMO_USERNAME)).toBe(true);
  });

  it('Cancel closes the form', async () => {
    const user = userEvent.setup();
    renderProfile();
    await user.click(await screen.findByRole('button', { name: 'Delete account…' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'Delete your account' })).not.toBeInTheDocument();
  });
});
