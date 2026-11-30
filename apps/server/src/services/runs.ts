// Stored runs (TODO.md, Reference R5 and R6; tasks P2-B3 and P2-B4). A run is inserted
// unverified first, so a rejected submission still leaves a row, then updated with the server's
// own result or with its reject reason. A verified official run also takes its user's slot for
// the day, `official_slot = "<userId>:<date>"`, whose unique constraint is what allows one
// official run per user per date (R5, Official attempts).
import { isUniqueViolation } from '../db/errors.ts';
import { randomUUID } from 'node:crypto';
import type { Action, RunResult, RunSummary } from '@daily-delve/shared';
import type { AppContext } from '../context.ts';
import { mapRun } from '../db/rows.ts';
import type { RunRow, StoredRun } from '../db/rows.ts';
import { utcDate } from './dungeons.ts';
import type { RejectReason } from './verify.ts';

/** R5 date rule: yesterday's date is still accepted during the first 30 minutes of a UTC day. */
export const DATE_GRACE_MINUTES = 30;

/** The dates a run may be submitted for at `now`: today, and yesterday during the grace period. */
export function openDates(now: Date): string[] {
  const today = utcDate(now);
  const sinceMidnight = now.getTime() - Date.parse(`${today}T00:00:00.000Z`);
  if (sinceMidnight >= DATE_GRACE_MINUTES * 60 * 1000) return [today];
  return [today, utcDate(new Date(now.getTime() - 24 * 60 * 60 * 1000))];
}

export interface NewRun {
  userId: string;
  date: string;
  official: boolean;
  engineVersion: string;
  actions: Action[];
}

/** Inserts an unverified run with no result yet, and returns its id. */
export async function insertRun({ db, now }: AppContext, run: NewRun): Promise<string> {
  const row: RunRow = {
    id: randomUUID(),
    user_id: run.userId,
    date: run.date,
    official: run.official,
    official_slot: null,
    engine_version: run.engineVersion,
    actions: JSON.stringify(run.actions),
    outcome: null,
    nodes_cleared: 0,
    score: 0,
    turns: 0,
    verified: false,
    reject_reason: null,
    submitted_at: now().toISOString(),
  };
  await db('runs').insert(row);
  return row.id;
}

/** The value of `official_slot` for a user's official run on a date. */
export function officialSlot(userId: string, date: string): string {
  return `${userId}:${date}`;
}

/**
 * Stores the server's result on a run and marks it verified. An official run also takes the
 * slot `officialSlot(userId, date)` in the same write. Returns false, changing nothing, when
 * another verified official run already holds that slot.
 */
export async function recordVerified(
  { db }: AppContext,
  id: string,
  result: RunResult,
  slot: string | null,
): Promise<boolean> {
  try {
    await db('runs').where({ id }).update({
      outcome: result.outcome,
      nodes_cleared: result.nodesCleared,
      score: result.score,
      turns: result.turns,
      verified: true,
      reject_reason: null,
      official_slot: slot,
    });
    return true;
  } catch (err) {
    if (isUniqueViolation(err)) return false;
    throw err;
  }
}

/** The user's verified official run for a date, if there is one. */
export async function findOfficialRun(
  { db }: AppContext,
  userId: string,
  date: string,
): Promise<StoredRun | null> {
  const row = await db<RunRow>('runs')
    .where({ official_slot: officialSlot(userId, date) })
    .first();
  return row ? mapRun(row) : null;
}

/** Deletes an owned run only if it is still eligible for deletion. */
export async function deleteOwnedRun(
  { db }: AppContext,
  id: string,
  userId: string,
): Promise<boolean> {
  const deleted = await db('runs')
    .where({ id, user_id: userId })
    .andWhere((query) => query.where({ official: false }).orWhere({ verified: false }))
    .delete();
  return deleted > 0;
}

/** Stores why a run was rejected. It stays unverified with no result. */
export async function recordRejected({ db }: AppContext, id: string, reason: RejectReason) {
  await db('runs').where({ id }).update({ reject_reason: reason });
}

export async function findRun({ db }: AppContext, id: string): Promise<StoredRun | null> {
  const row = await db<RunRow>('runs').where({ id }).first();
  return row ? mapRun(row) : null;
}

/** The R5 view of a stored run. */
export function toRunSummary(run: StoredRun): RunSummary {
  return {
    id: run.id,
    date: run.date,
    official: run.official,
    verified: run.verified,
    rejectReason: run.rejectReason,
    outcome: run.outcome,
    nodesCleared: run.nodesCleared,
    score: run.score,
    turns: run.turns,
    submittedAt: run.submittedAt,
  };
}

/**
 * The leaderboard position of a verified official run on its date: 1 plus the number of
 * verified official runs that order before it (R5, Leaderboard: nodesCleared high to low, then
 * score high to low, then turns low to high, then submittedAt early to late, then the run id,
 * so no two runs share a rank; services/leaderboard.ts uses the same order).
 */
export async function officialRank({ db }: AppContext, run: StoredRun): Promise<number> {
  const ahead = await db('runs')
    .where({ date: run.date, official: true, verified: true })
    .whereNot({ id: run.id })
    .where((q) => {
      q.where('nodes_cleared', '>', run.nodesCleared)
        .orWhere((q2) => q2.where('nodes_cleared', run.nodesCleared).where('score', '>', run.score))
        .orWhere((q2) =>
          q2
            .where('nodes_cleared', run.nodesCleared)
            .where('score', run.score)
            .where('turns', '<', run.turns),
        )
        .orWhere((q2) =>
          q2
            .where('nodes_cleared', run.nodesCleared)
            .where('score', run.score)
            .where('turns', run.turns)
            .where('submitted_at', '<', run.submittedAt),
        )
        .orWhere((q2) =>
          q2
            .where('nodes_cleared', run.nodesCleared)
            .where('score', run.score)
            .where('turns', run.turns)
            .where('submitted_at', run.submittedAt)
            .where('id', '<', run.id),
        );
    })
    .count<{ count: number | string }[]>({ count: '*' });
  return Number(ahead[0]?.count ?? 0) + 1;
}

/**
 * One page of a user's runs, newest first (ties by id, so the order is stable), and how many
 * runs the user has in all (task P2-B5).
 */
export async function listUserRuns(
  { db }: AppContext,
  userId: string,
  limit: number,
  offset: number,
): Promise<{ runs: StoredRun[]; total: number }> {
  const rows = await db<RunRow>('runs')
    .where({ user_id: userId })
    .orderBy([
      { column: 'submitted_at', order: 'desc' },
      { column: 'id', order: 'desc' },
    ])
    .limit(limit)
    .offset(offset);
  const counted = await db('runs')
    .where({ user_id: userId })
    .count<{ count: number | string }[]>({ count: '*' });
  return { runs: rows.map(mapRun), total: Number(counted[0]?.count ?? 0) };
}
