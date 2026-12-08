// The leaderboard (task P2-D4; Docs/screens.md, Leaderboard): one page of today's official,
// verified runs in the server's order. The client never sorts. My row is highlighted, and pinned
// under the table when it is not on this page.
//
// Task P3-D1: it reads the live API, and reloads itself when a run is submitted (in this tab
// or another), so a new official run appears without a manual reload.
import { useCallback, useEffect, useState } from 'react';
import type { LeaderboardEntry, LeaderboardResponse } from '@daily-delve/shared';
import { getLeaderboard } from '../api/client.ts';
import { onRunSubmitted } from '../api/runEvents.ts';
import { DungeonFlavor } from '../components/DungeonFlavor.tsx';
import { Button } from '../components/ui/Button.tsx';
import { LoadingState } from '../components/ui/LoadingState.tsx';
import './Tables.css';

/** "Cleared" for a won run, otherwise how many sites it reached. */
export function reached(entry: Pick<LeaderboardEntry, 'outcome' | 'nodesCleared'>): string {
  if (entry.outcome === 'won') return 'Cleared';
  return `${entry.nodesCleared} ${entry.nodesCleared === 1 ? 'site' : 'sites'}`;
}

/** "14:05": the UTC time of day of an ISO time, the same in every browser and locale. */
export function timeOfDay(iso: string): string {
  return iso.slice(11, 16);
}

type Load =
  | { status: 'loading' }
  | { status: 'ready'; board: LeaderboardResponse; offset: number }
  | { status: 'failed' };

function Row({ entry, pinned = false }: { entry: LeaderboardEntry; pinned?: boolean }) {
  const classes = ['table__row'];
  if (entry.isMe) classes.push('table__row--me');
  if (pinned) classes.push('table__row--pinned');
  return (
    <tr className={classes.join(' ')} aria-current={entry.isMe ? 'true' : undefined}>
      <td className="table__num">{entry.rank}</td>
      <td>
        {entry.displayName}
        {entry.isMe ? <span className="table__you"> (you)</span> : null}
      </td>
      <td>{reached(entry)}</td>
      <td className="table__num">{entry.score}</td>
      <td className="table__num">{entry.turns}</td>
      <td className="table__num">
        <time dateTime={entry.submittedAt}>{timeOfDay(entry.submittedAt)}</time>
      </td>
    </tr>
  );
}

export interface LeaderboardScreenProps {
  /** Entries per page. */
  pageSize?: number;
}

export function LeaderboardScreen({ pageSize = 50 }: LeaderboardScreenProps) {
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // A submitted run may change the board: load it again.
  useEffect(() => onRunSubmitted(retry), [retry]);

  useEffect(() => {
    const controller = new AbortController();
    // Reloading the same page keeps its table on screen instead of flashing the loading
    // state; another page shows the loading state until its rows arrive.
    setLoad((current) =>
      current.status === 'ready' && current.offset === offset ? current : { status: 'loading' },
    );
    getLeaderboard({ limit: pageSize, offset }, { signal: controller.signal }).then(
      (board) => setLoad({ status: 'ready', board, offset }),
      () => {
        if (!controller.signal.aborted) setLoad({ status: 'failed' });
      },
    );
    return () => controller.abort();
  }, [pageSize, offset, attempt]);

  let body;
  if (load.status === 'loading') {
    body = <LoadingState label="Loading the leaderboard…" />;
  } else if (load.status === 'failed') {
    body = (
      <div role="alert" className="table__empty">
        <p>The leaderboard could not be loaded.</p>
        <Button onClick={retry}>Retry</Button>
      </div>
    );
  } else {
    const { board } = load;
    const pages = Math.max(1, Math.ceil(board.total / pageSize));
    // From the offset these rows were loaded for, so the label always matches the rows.
    const page = Math.floor(load.offset / pageSize) + 1;
    const meOnPage = board.me !== null && board.entries.some((entry) => entry.isMe);
    body =
      board.total === 0 ? (
        <p className="table__empty">No runs yet today. Be the first.</p>
      ) : (
        <>
          <p className="table__caption">
            <time dateTime={board.date}>{board.date}</time> · {board.total}{' '}
            {board.total === 1 ? 'run' : 'runs'}
          </p>
          <div className="table__scroll">
            <table className="table" aria-label="Leaderboard">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Player</th>
                  <th scope="col">Reached</th>
                  <th scope="col">Score</th>
                  <th scope="col">Turns</th>
                  <th scope="col">Time (UTC)</th>
                </tr>
              </thead>
              <tbody>
                {board.entries.map((entry) => (
                  <Row key={entry.rank} entry={entry} />
                ))}
              </tbody>
              {board.me && !meOnPage ? (
                <tbody className="table__pinned" aria-label="Your run">
                  <Row entry={board.me} pinned />
                </tbody>
              ) : null}
            </table>
          </div>
          <nav className="table__paging" aria-label="Pages">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setOffset(Math.max(0, load.offset - pageSize))}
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
              onClick={() => setOffset(load.offset + pageSize)}
            >
              Next
            </Button>
          </nav>
        </>
      );
  }

  return (
    <section className="table-screen">
      <div className="table-screen__header">
        <h1 className="table-screen__title">Leaderboard</h1>
        {load.status === 'ready' ? <DungeonFlavor flavor={load.board.flavor} /> : null}
      </div>
      {body}
    </section>
  );
}
