// The daily leaderboard (task P3-B1; TODO.md, Reference R5 "Leaderboard"). Only official,
// verified runs count. The order is nodesCleared high to low, then score high to low, then
// turns low to high, then submittedAt early to late, and, should two runs match on all four,
// the run id, so the order is total and ranks run from 1 without gaps. Rank is the 1-based
// position in that order.
import type { Knex } from 'knex';
import type { LeaderboardEntry, LeaderboardResponse } from '@daily-delve/shared';
import type { AppContext } from '../context.ts';
import { officialRank, officialSlot } from './runs.ts';
import { mapRun } from '../db/rows.ts';
import type { DailyDungeonRow, RunRow } from '../db/rows.ts';
import { readFlavor } from './flavor.ts';

/** The R5 leaderboard order, for knex's orderBy. */
export const LEADERBOARD_ORDER = [
  { column: 'runs.nodes_cleared', order: 'desc' },
  { column: 'runs.score', order: 'desc' },
  { column: 'runs.turns', order: 'asc' },
  { column: 'runs.submitted_at', order: 'asc' },
  { column: 'runs.id', order: 'asc' },
] as const;

type BoardRow = RunRow & { display_name: string };

/** The day's official, verified runs, each with its player's display name. */
function boardQuery(db: Knex, date: string) {
  return db<BoardRow>('runs')
    .join('users', 'users.id', 'runs.user_id')
    .where({ 'runs.date': date, 'runs.official': true, 'runs.verified': true });
}

function toEntry(row: BoardRow, rank: number, userId: string | null): LeaderboardEntry {
  const run = mapRun(row);
  return {
    rank,
    displayName: row.display_name,
    // Verified runs always have an outcome.
    outcome: run.outcome ?? 'lost',
    nodesCleared: run.nodesCleared,
    score: run.score,
    turns: run.turns,
    submittedAt: run.submittedAt,
    isMe: userId !== null && run.userId === userId,
  };
}

/**
 * One page of the leaderboard for `date`, its total, and the caller's own entry (`me`) even
 * when it is off this page; `me` is null for a logged-out caller or one with no official run.
 */
export async function getLeaderboard(
  ctx: AppContext,
  date: string,
  limit: number,
  offset: number,
  userId: string | null,
): Promise<LeaderboardResponse> {
  const { db } = ctx;
  const rows = await boardQuery(db, date)
    .select('runs.*', 'users.display_name')
    .orderBy([...LEADERBOARD_ORDER])
    .limit(limit)
    .offset(offset);
  const counted = await boardQuery(db, date).count<{ count: number | string }[]>({
    count: '*',
  });

  let me: LeaderboardEntry | null = null;
  if (userId !== null) {
    const mine = await boardQuery(db, date)
      .where({ 'runs.official_slot': officialSlot(userId, date) })
      .select('runs.*', 'users.display_name')
      .first();
    if (mine) me = toEntry(mine, await officialRank(ctx, mapRun(mine)), userId);
  }

  // Task O4-B1: the day's flavor, without creating the day (a past or unplayed day has the
  // fallback).
  const day = await db<DailyDungeonRow>('daily_dungeons').where({ date }).first('flavor');

  return {
    date,
    flavor: readFlavor(day?.flavor),
    total: Number(counted[0]?.count ?? 0),
    entries: rows.map((row, i) => toEntry(row, offset + i + 1, userId)),
    me,
  };
}
