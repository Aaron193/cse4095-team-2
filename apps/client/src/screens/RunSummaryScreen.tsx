// The run summary, shown when `state.phase === 'ended'` (task P2-C9; Docs/screens.md, Run
// summary): outcome, sites cleared out of the total, score, and turns from `summarize`, and the
// run sent to `POST /api/runs` exactly once. It shows Verified, Rejected with the reason,
// Already submitted, or Could not submit with a Retry. The save (`dd.run.v1`) is cleared once the
// server has answered, and kept on a network failure so the run can still be sent.
//
// Task P3-C4: a 409 ENGINE_VERSION_MISMATCH means this page runs an old engine. The save is
// discarded (no version of this page can replay it for the server) and the player is told to
// reload, with a button that does it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ENGINE_VERSION, summarize } from '@daily-delve/shared';
import type {
  Action,
  RunRejectedDetails,
  RunState,
  SubmitRunRequest,
  SubmitRunResponse,
} from '@daily-delve/shared';
import { ApiClientError, submitRun } from '../api/client.ts';
import { announceRunSubmitted } from '../api/runEvents.ts';
import { Button } from '../components/ui/Button.tsx';
import { ButtonLink } from '../components/ui/ButtonLink.tsx';
import { clearSave, clearSubmittedSave } from '../game/save.ts';
import type { RunMode, RunSave } from '../game/save.ts';
import { ROUTES } from '../routes.ts';
import './RunPanels.css';

/** The day and mode a run is submitted under. */
export interface RunSubmission {
  date: string;
  mode: RunMode;
}

type Submit = (body: SubmitRunRequest) => Promise<SubmitRunResponse>;

type SendState =
  | { status: 'sending' }
  | { status: 'verified'; rank: number | null }
  | { status: 'rejected'; reason: string }
  | { status: 'already' }
  | { status: 'closed' }
  | { status: 'updated' }
  | { status: 'failed' };

export interface RunSummaryScreenProps {
  state: RunState;
  /** Every action of the run, in order: what the server replays. */
  actions?: readonly Action[];
  /** The day and mode to submit under. Null or left out: the result is shown, nothing is sent. */
  run?: RunSubmission | null;
  /** Sends the run. The real API client unless a test passes another. */
  submit?: Submit;
  /** Reloads the page. `window.location.reload` unless a test passes another. */
  reload?: () => void;
}

/** What the server's answer means for the screen. */
function outcomeOf(error: unknown): SendState {
  if (!(error instanceof ApiClientError)) return { status: 'failed' };
  switch (error.code) {
    case 'RUN_REJECTED': {
      const details = error.details as Partial<RunRejectedDetails> | undefined;
      return { status: 'rejected', reason: details?.reason ?? 'RUN_REJECTED' };
    }
    case 'OFFICIAL_ALREADY_SUBMITTED':
      return { status: 'already' };
    case 'DATE_CLOSED':
      return { status: 'closed' };
    case 'ENGINE_VERSION_MISMATCH':
      return { status: 'updated' };
    default:
      return { status: 'failed' }; // no answer, or one the player can retry
  }
}

export function RunSummaryScreen({
  state,
  actions = [],
  run = null,
  submit = submitRun,
  reload = () => window.location.reload(),
}: RunSummaryScreenProps) {
  const result = summarize(state);
  const total = state.dungeon.nodes.length;
  const [send, setSend] = useState<SendState | null>(run ? { status: 'sending' } : null);
  const inFlight = useRef(false);
  const sentOnce = useRef(false);

  const body: SubmitRunRequest | null = run
    ? {
        date: run.date,
        official: run.mode === 'official',
        engineVersion: ENGINE_VERSION,
        actions: [...actions],
        claimed: result,
      }
    : null;
  const bodyRef = useRef(body);
  bodyRef.current = body;

  const sendRun = useCallback(() => {
    const request = bodyRef.current;
    if (!request || inFlight.current) return;
    const submitted: RunSave = {
      date: request.date,
      mode: request.official ? 'official' : 'practice',
      engineVersion: request.engineVersion,
      seed: state.seed,
      modifiers: state.modifiers,
      actions: request.actions,
    };
    inFlight.current = true;
    setSend({ status: 'sending' });
    submit(request).then(
      (response) => {
        inFlight.current = false;
        clearSubmittedSave(submitted);
        setSend({ status: 'verified', rank: response.rank });
        announceRunSubmitted(); // task P3-D1: open leaderboards reload
      },
      (error: unknown) => {
        inFlight.current = false;
        const next = outcomeOf(error);
        if (next.status === 'updated') clearSave();
        else if (next.status !== 'failed') clearSubmittedSave(submitted);
        setSend(next);
      },
    );
  }, [state.seed, state.modifiers, submit]);

  // Exactly once per summary, even if React runs the effect twice.
  useEffect(() => {
    if (sentOnce.current) return;
    sentOnce.current = true;
    sendRun();
  }, [sendRun]);

  const title = result.outcome === 'won' ? 'Dungeon cleared!' : 'You fell';
  return (
    <section className="run-panel summary">
      <header className="run-panel__head">
        {run ? (
          <p className="run-panel__sub">
            {run.mode === 'official' ? 'Official run' : 'Practice run'} ·{' '}
            <time dateTime={run.date}>{run.date}</time>
          </p>
        ) : null}
        <h1 className="run-panel__title">{title}</h1>
      </header>

      <dl className="summary__stats">
        <dt>Sites cleared</dt>
        <dd>
          {result.nodesCleared} / {total}
        </dd>
        <dt>Score</dt>
        <dd>{result.score}</dd>
        <dt>Turns</dt>
        <dd>{result.turns}</dd>
      </dl>

      {send ? <SubmitStatus send={send} onRetry={sendRun} onReload={reload} /> : null}

      <div className="run-panel__tools">
        <ButtonLink to={ROUTES.leaderboard} variant="secondary">
          Leaderboard
        </ButtonLink>
        <ButtonLink to={ROUTES.home} variant="secondary">
          Back to Today
        </ButtonLink>
      </div>
    </section>
  );
}

interface SubmitStatusProps {
  send: SendState;
  onRetry: () => void;
  onReload: () => void;
}

function SubmitStatus({ send, onRetry, onReload }: SubmitStatusProps) {
  switch (send.status) {
    case 'sending':
      return (
        <div className="summary__status" role="status">
          <p>Submitting…</p>
        </div>
      );
    case 'verified':
      return (
        <div className="summary__status summary__status--verified" role="status">
          <p>
            <strong>Verified.</strong>
            {send.rank === null ? '' : ` Rank ${send.rank} today.`}
          </p>
        </div>
      );
    case 'rejected':
      return (
        <div className="summary__status" role="alert">
          <p>
            <strong>Rejected:</strong> {send.reason}
          </p>
        </div>
      );
    case 'already':
      return (
        <div className="summary__status" role="status">
          <p>
            <strong>Already submitted.</strong> Your official run for today is in.
          </p>
        </div>
      );
    case 'closed':
      return (
        <div className="summary__status" role="alert">
          <p>This dungeon has closed.</p>
        </div>
      );
    case 'updated':
      return (
        <div className="summary__status" role="alert">
          <p>
            <strong>The game was updated.</strong> This run was played on an older version and
            cannot be submitted. Reload the page to play the new version.
          </p>
          <Button variant="primary" onClick={onReload}>
            Reload
          </Button>
        </div>
      );
    case 'failed':
      return (
        <div className="summary__status" role="alert">
          <p>
            <strong>Could not submit.</strong> Your run is saved.
          </p>
          <Button onClick={onRetry}>Retry</Button>
        </div>
      );
  }
}
