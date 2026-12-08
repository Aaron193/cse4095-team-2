// Run verification (task P2-B2; TODO.md, Reference R5 "Verification"). The server never trusts
// the browser's result: it replays the seed and actions through the shared engine and keeps its
// own numbers. No database access here; the route (task P2-B3) loads the seed and stores rows.
import { simulate } from '@daily-delve/shared';
import type { Action, RunRejectedDetails, RunResult } from '@daily-delve/shared';

export type RejectReason = RunRejectedDetails['reason'];

export interface VerifyInput {
  /** The day's seed, loaded by date from the database, never from the client. */
  seed: string;
  /** The day's modifiers, loaded with the seed (task O3-B1). None when left out. */
  modifiers?: readonly string[];
  actions: Action[];
  /** What the browser computed. */
  claimed: RunResult;
}

export type VerifyOutcome =
  | { verified: true; result: RunResult }
  | { verified: false; reason: RejectReason; atIndex?: number };

function sameResult(a: RunResult, b: RunResult): boolean {
  return (
    a.outcome === b.outcome &&
    a.nodesCleared === b.nodesCleared &&
    a.score === b.score &&
    a.turns === b.turns
  );
}

/**
 * Replays the run with `simulate` and returns the server's result when it matches the claim.
 * Rejected with:
 * - ILLEGAL_ACTION and `atIndex`: an action was refused, came after the run ended, or went past
 *   MAX_ACTIONS (simulate's ILLEGAL_ACTION, RUN_ENDED, and TOO_MANY_ACTIONS);
 * - RUN_INCOMPLETE: every action was legal but the run has not ended;
 * - RESULT_MISMATCH: the run ended with a result different from `claimed`.
 */
export function verifyRun({ seed, modifiers = [], actions, claimed }: VerifyInput): VerifyOutcome {
  const sim = simulate(seed, actions, modifiers);
  if (!sim.ok) return { verified: false, reason: 'ILLEGAL_ACTION', atIndex: sim.atIndex };
  if (sim.result === null) return { verified: false, reason: 'RUN_INCOMPLETE' };
  if (!sameResult(sim.result, claimed)) return { verified: false, reason: 'RESULT_MISMATCH' };
  return { verified: true, result: sim.result };
}
