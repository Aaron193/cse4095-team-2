// Demo data (task P3-B7): demo players with official runs for today, so the leaderboard has
// something to show. Every run goes through `submitRun`, the same service code as
// POST /api/runs, so it is verified exactly as a player's would be. The run itself is played
// by whatever `play` the caller passes in (the bot, in scripts/seed-demo.ts).
//
// R5 allows only a-z, 0-9, and _ in usernames, so the demo users are `demo_01`, `demo_02`, ...
import { createHash, randomBytes } from 'node:crypto';
import { ENGINE_VERSION } from '@daily-delve/shared';
import type { Action, RunResult } from '@daily-delve/shared';
import type { AppConfig } from '../config.ts';
import type { AppContext } from '../context.ts';
import type { UserRow } from '../db/rows.ts';
import { ApiError } from '../errors.ts';
import { getOrCreateDungeon, utcDate } from './dungeons.ts';
import { submitRun } from './submit.ts';
import { createUser } from './users.ts';

/**
 * Plays one demo player's run of the dungeon with `seed`, under the day's `modifiers`. `index`
 * is the player's number.
 */
export type DemoPlayer = (
  seed: string,
  index: number,
  modifiers: readonly string[],
) => { actions: Action[]; result: RunResult };

export interface DemoOptions {
  users: number;
  play: DemoPlayer;
}

export interface DemoReport {
  date: string;
  created: number;
  submitted: number;
  /** Demo players who already had today's official run. */
  skipped: number;
  nameConflicts: string[];
}

/** "demo_01": the username of demo player `index`. */
export function demoUsername(index: number): string {
  return `demo_${String(index).padStart(2, '0')}`;
}

/** A stable UUIDv8 identifies accounts created by the seeder across invocations. */
function demoUserId(username: string): `${string}-${string}-${string}-${string}-${string}` {
  const hex = createHash('sha256').update(`daily-delve:demo-user:${username}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Refuses to write demo data to a production database unless the operator insists. Throws with
 * the reason, for the script to print.
 */
export function guardProduction(config: AppConfig, force: boolean): void {
  if (config.production && !force) {
    throw new Error('NODE_ENV is production: demo data is refused. Pass --force to write it.');
  }
}

/** Creates `users` demo players (or reuses them) and submits an official run for each, today. */
export async function seedDemo(ctx: AppContext, options: DemoOptions): Promise<DemoReport> {
  const date = utcDate(ctx.now());
  const { seed, modifiers } = await getOrCreateDungeon(ctx, date);
  const report: DemoReport = { date, created: 0, submitted: 0, skipped: 0, nameConflicts: [] };

  for (let index = 1; index <= options.users; index++) {
    const username = demoUsername(index);
    const id = demoUserId(username);
    const findUser = () => ctx.db<UserRow>('users').where({ username }).first('id');
    let existing = await findUser();
    if (!existing) {
      try {
        existing = await createUser(
          ctx,
          {
            username,
            password: randomBytes(18).toString('base64url'),
            displayName: `Demo ${String(index).padStart(2, '0')}`,
          },
          id,
        );
        report.created++;
      } catch (err) {
        if (!(err instanceof ApiError && err.code === 'USERNAME_TAKEN')) throw err;
        existing = await findUser();
        if (!existing) throw err;
      }
    }
    if (existing.id !== id) {
      report.nameConflicts.push(username);
      continue;
    }

    const { actions, result } = options.play(seed, index, modifiers);
    try {
      await submitRun(ctx, id, {
        date,
        official: true,
        engineVersion: ENGINE_VERSION,
        actions,
        claimed: result,
      });
      report.submitted++;
    } catch (err) {
      if (err instanceof ApiError && err.code === 'OFFICIAL_ALREADY_SUBMITTED') {
        report.skipped++;
        continue;
      }
      throw err;
    }
  }
  return report;
}
