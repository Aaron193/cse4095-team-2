// `npm run seed:demo -w apps/server -- --users 15` (task P3-B7): demo players `demo_01`,
// `demo_02`, ... with bot-played official runs for today, submitted through the same service
// code as POST /api/runs. Uses the database from the environment (DATABASE_URL, or the dev
// SQLite file). Refuses to run with NODE_ENV=production unless given --force.
//
// Every third player plays the greedy bot; the others play the random bot, each on its own
// random stream, so the board has a spread of results.
import { playRun } from '../../../packages/shared/scripts/bot.ts';
import { loadConfig } from '../src/config.ts';
import { createDbFromEnv, runMigrations } from '../src/db/knex.ts';
import { getLeaderboard } from '../src/services/leaderboard.ts';
import { demoUsername, guardProduction, seedDemo } from '../src/services/demo.ts';

function parseArgs(argv: readonly string[]): { users: number; force: boolean } {
  let users = 15;
  let force = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--force') force = true;
    else if (arg === '--users') {
      users = Number(argv[++i]);
    } else if (arg?.startsWith('--users=')) {
      users = Number(arg.slice('--users='.length));
    } else {
      throw new Error(`Unknown argument "${arg}". Use --users N and, in production, --force.`);
    }
  }
  if (!Number.isInteger(users) || users < 1 || users > 99) {
    throw new Error('--users must be a whole number from 1 to 99');
  }
  return { users, force };
}

async function main(): Promise<void> {
  const { users, force } = parseArgs(process.argv.slice(2));
  const config = loadConfig(process.env);
  guardProduction(config, force);

  const db = createDbFromEnv();
  try {
    await runMigrations(db);
    const ctx = { db, now: () => new Date(), config };
    const report = await seedDemo(ctx, {
      users,
      play: (seed, index, modifiers) => {
        const run =
          index % 3 === 0
            ? playRun(seed, 'greedy', 'bot', { modifiers })
            : playRun(seed, 'random', `bot:${demoUsername(index)}`, { modifiers });
        return { actions: run.actions, result: run.result };
      },
    });
    console.log(
      `Demo data for ${report.date}: ${report.created} users created, ` +
        `${report.submitted} official runs submitted, ${report.skipped} already had one.`,
    );
    if (report.nameConflicts.length > 0) {
      console.warn(`Skipped existing accounts: ${report.nameConflicts.join(', ')}`);
    }
    const board = await getLeaderboard(ctx, report.date, 100, 0, null);
    console.log(`Leaderboard for ${board.date}: ${board.total} verified official runs.`);
    for (const entry of board.entries) {
      const reached = entry.outcome === 'won' ? 'Cleared' : `${entry.nodesCleared} sites`;
      console.log(
        `  ${String(entry.rank).padStart(3)}  ${entry.displayName.padEnd(24)} ${reached.padEnd(9)} ` +
          `score ${String(entry.score).padStart(5)}  turns ${String(entry.turns).padStart(3)}`,
      );
    }
  } finally {
    await db.destroy();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
