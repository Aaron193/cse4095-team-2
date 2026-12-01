// Rows written straight into the database, for tests that need many users and runs with exact
// values (the leaderboard and its ordering, tasks P3-B1 and P3-B2).
import type { Knex } from 'knex';
import { ENGINE_VERSION } from '@daily-delve/shared';
import type { RunRow, UserRow } from '../src/db/rows.ts';

let counter = 0;
const next = () => String(++counter).padStart(5, '0');

/** A user who cannot log in (its password hash is not a bcrypt hash). Returns its id. */
export async function seedUser(db: Knex, displayName: string, username?: string): Promise<string> {
  const id = `user-${next()}`;
  const row: UserRow = {
    id,
    username: username ?? `u${counter}`,
    password_hash: 'not-a-bcrypt-hash',
    display_name: displayName,
    created_at: '2026-11-01T00:00:00.000Z',
  };
  await db('users').insert(row);
  return id;
}

/** Makes sure the day's dungeon row exists, as runs reference it. */
export async function seedDay(db: Knex, date: string): Promise<void> {
  await db('daily_dungeons')
    .insert({ date, seed: `seed-${date}`, created_at: `${date}T00:00:00.000Z` })
    .onConflict('date')
    .ignore();
}

export interface SeedRun {
  userId: string;
  date: string;
  nodesCleared: number;
  score: number;
  turns: number;
  submittedAt: string;
  outcome?: 'won' | 'lost';
  /** Default true. */
  official?: boolean;
  /** Default true. */
  verified?: boolean;
  id?: string;
}

/** A run with exactly these values. A verified official run takes its user's slot for the day. */
export async function seedRun(db: Knex, run: SeedRun): Promise<string> {
  await seedDay(db, run.date);
  const official = run.official ?? true;
  const verified = run.verified ?? true;
  const id = run.id ?? `run-${next()}`;
  const row: RunRow = {
    id,
    user_id: run.userId,
    date: run.date,
    official,
    official_slot: official && verified ? `${run.userId}:${run.date}` : null,
    engine_version: ENGINE_VERSION,
    actions: '[]',
    outcome: verified ? (run.outcome ?? 'lost') : null,
    nodes_cleared: run.nodesCleared,
    score: run.score,
    turns: run.turns,
    verified,
    reject_reason: verified ? null : 'RESULT_MISMATCH',
    submitted_at: run.submittedAt,
  };
  await db('runs').insert(row);
  return id;
}
