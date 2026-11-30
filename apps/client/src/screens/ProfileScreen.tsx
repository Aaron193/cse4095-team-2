// The profile (task P2-D5; Docs/screens.md, Profile): who the player is, and their run history
// from `GET /api/me/runs`, newest first, a page at a time. Renaming, password changes, deleting
// runs, and deleting the account are tasks P3-D2 to P3-D4.
import { useCallback, useEffect, useState } from 'react';
import type { RunListResponse, RunSummary } from '@daily-delve/shared';
import { getMyRuns } from '../api/client.ts';
import { useAuth } from '../auth/AuthContext.tsx';
import { Button } from '../components/ui/Button.tsx';
import { ButtonLink } from '../components/ui/ButtonLink.tsx';
import { LoadingState } from '../components/ui/LoadingState.tsx';
import { ROUTES } from '../routes.ts';
import './Tables.css';

/** "Won", "Lost", or "Rejected" for a run that did not verify. */
export function resultOf(run: Pick<RunSummary, 'outcome'>): string {
  if (run.outcome === 'won') return 'Won';
  if (run.outcome === 'lost') return 'Lost';
  return 'Rejected';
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
      (list) => setLoad({ status: 'ready', list }),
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
    </section>
  );
}
