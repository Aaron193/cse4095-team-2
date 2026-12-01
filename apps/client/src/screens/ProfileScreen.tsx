// The profile (task P2-D5; Docs/screens.md, Profile): who the player is, and their run history
// from `GET /api/me/runs`, newest first, a page at a time.
//
// Task P3-D2: every run but a verified official one has a Delete button, which asks first and
// then calls `DELETE /api/runs/:id`. Task P3-D3: forms for the display name and the password.
// Task P3-D4: deleting the account.
import { useCallback, useEffect, useState } from 'react';
import type { RunListResponse, RunSummary } from '@daily-delve/shared';
import { deleteRun, getMyRuns } from '../api/client.ts';
import { useAuth } from '../auth/AuthContext.tsx';
import { Button } from '../components/ui/Button.tsx';
import { ButtonLink } from '../components/ui/ButtonLink.tsx';
import { LoadingState } from '../components/ui/LoadingState.tsx';
import { ROUTES } from '../routes.ts';
import { DeleteAccount } from './profile/DeleteAccount.tsx';
import { DisplayNameForm } from './profile/DisplayNameForm.tsx';
import { PasswordForm } from './profile/PasswordForm.tsx';
import './Tables.css';
import './profile/Profile.css';

/** "Won", "Lost", or "Rejected" for a run that did not verify. */
export function resultOf(run: Pick<RunSummary, 'outcome'>): string {
  if (run.outcome === 'won') return 'Won';
  if (run.outcome === 'lost') return 'Lost';
  return 'Rejected';
}

/** R5: a player may delete any of their runs except a verified official one. */
export function canDelete(run: Pick<RunSummary, 'official' | 'verified'>): boolean {
  return !(run.official && run.verified);
}

function modeOf(run: Pick<RunSummary, 'official'>): string {
  return run.official ? 'official' : 'practice';
}

/** The Delete button of one run, which asks before it deletes. */
function DeleteRunButton({ run, onDeleted }: { run: RunSummary; onDeleted: () => void }) {
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const label = `${modeOf(run)} run of ${run.date}`;

  const confirm = async () => {
    setDeleting(true);
    setFailed(null);
    try {
      await deleteRun(run.id);
      onDeleted();
    } catch (error) {
      const code = (error as { code?: string }).code;
      setFailed(
        code === 'CANNOT_DELETE_OFFICIAL'
          ? 'A verified official run cannot be deleted.'
          : code === 'NOT_FOUND'
            ? 'This run is already gone.'
            : 'The run could not be deleted. Try again.',
      );
      setDeleting(false);
      if (code === 'NOT_FOUND') onDeleted();
    }
  };

  if (!asking) {
    return (
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Delete ${label}`}
        onClick={() => setAsking(true)}
      >
        Delete
      </Button>
    );
  }
  return (
    <div className="profile__confirm" role="group" aria-label={`Delete ${label}?`}>
      <span>Delete this run?</span>
      <Button size="sm" variant="primary" loading={deleting} onClick={confirm}>
        Yes, delete
      </Button>
      <Button size="sm" variant="ghost" disabled={deleting} onClick={() => setAsking(false)}>
        Keep
      </Button>
      {failed ? (
        <span className="profile__form-error" role="alert">
          {failed}
        </span>
      ) : null}
    </div>
  );
}

type Load =
  { status: 'loading' } | { status: 'ready'; list: RunListResponse } | { status: 'failed' };

export interface ProfileScreenProps {
  /** Runs per page. */
  pageSize?: number;
}

export function ProfileScreen({ pageSize = 20 }: ProfileScreenProps) {
  const { user } = useAuth();
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (userId === null) return undefined;
    const controller = new AbortController();
    setLoad({ status: 'loading' });
    getMyRuns({ limit: pageSize, offset }, { signal: controller.signal }).then(
      (list) => {
        // Deleting the last run of a page that is not the first: step back a page.
        if (list.runs.length === 0 && list.total > 0 && offset > 0) {
          setOffset(Math.max(0, offset - pageSize));
          return;
        }
        setLoad({ status: 'ready', list });
      },
      () => {
        if (!controller.signal.aborted) setLoad({ status: 'failed' });
      },
    );
    return () => controller.abort();
  }, [userId, pageSize, offset, attempt]);

  if (!user) return <LoadingState label="Loading your profile…" />;

  let history;
  if (load.status === 'loading') {
    history = <LoadingState label="Loading your runs…" />;
  } else if (load.status === 'failed') {
    history = (
      <div role="alert" className="table__empty">
        <p>Your runs could not be loaded.</p>
        <Button onClick={retry}>Retry</Button>
      </div>
    );
  } else if (load.list.total === 0) {
    history = (
      <div className="table__empty">
        <p>No runs yet. Play today's dungeon.</p>
        <ButtonLink to={ROUTES.home} variant="primary">
          Go to Today
        </ButtonLink>
      </div>
    );
  } else {
    const { list } = load;
    const pages = Math.max(1, Math.ceil(list.total / pageSize));
    const page = Math.floor(offset / pageSize) + 1;
    history = (
      <>
        <div className="table__scroll">
          <table className="table" aria-label="Run history">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Mode</th>
                <th scope="col">Result</th>
                <th scope="col">Score</th>
                <th scope="col">Verified</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.runs.map((run) => (
                <tr key={run.id} className="table__row">
                  <td>
                    <time dateTime={run.date}>{run.date}</time>
                  </td>
                  <td>{run.official ? 'Official' : 'Practice'}</td>
                  <td title={run.rejectReason ?? undefined}>
                    {resultOf(run)}
                    {run.outcome === null && run.rejectReason ? ` (${run.rejectReason})` : ''}
                  </td>
                  <td className="table__num">{run.score}</td>
                  <td>{run.verified ? 'Yes' : 'No'}</td>
                  <td className="profile__actions">
                    {canDelete(run) ? <DeleteRunButton run={run} onDeleted={retry} /> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 ? (
          <nav className="table__paging" aria-label="Pages">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setOffset(Math.max(0, offset - pageSize))}
            >
              Previous
            </Button>
            <span>
              Page {page} of {pages}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= pages}
              onClick={() => setOffset(offset + pageSize)}
            >
              Next
            </Button>
          </nav>
        ) : null}
      </>
    );
  }

  return (
    <section className="table-screen profile">
      <h1 className="table-screen__title">Profile</h1>
      <dl className="profile__facts">
        <dt>Username</dt>
        <dd>{user.username}</dd>
        <dt>Display name</dt>
        <dd>{user.displayName}</dd>
        <dt>Joined</dt>
        <dd>
          <time dateTime={user.joinedAt}>{user.joinedAt.slice(0, 10)}</time>
        </dd>
      </dl>
      <section className="table-screen__section" aria-labelledby="profile-history">
        <h2 id="profile-history">
          Run history{load.status === 'ready' ? ` (${load.list.total})` : ''}
        </h2>
        {history}
      </section>
      <section
        className="table-screen__section profile__settings"
        aria-labelledby="profile-settings"
      >
        <h2 id="profile-settings">Settings</h2>
        <DisplayNameForm user={user} />
        <PasswordForm />
        <DeleteAccount user={user} />
      </section>
    </section>
  );
}
