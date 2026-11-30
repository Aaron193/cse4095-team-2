// `npm run bot:stats -w packages/shared`: win rate and average nodes cleared for each bot
// policy over 200 seeds, for balance passes.
import { POLICIES, policyStats } from './bot.ts';

const SEEDS = Array.from({ length: 200 }, (_, i) => `stats-${i}`);

for (const policy of POLICIES) {
  const stats = policyStats(policy, SEEDS);
  const avg = `${Math.floor(stats.avgNodesCleared100 / 100)}.${String(stats.avgNodesCleared100 % 100).padStart(2, '0')}`;
  console.log(
    `${policy.padEnd(6)}  win rate ${stats.winRate}%  average nodes cleared ${avg}  (${stats.runs} seeds)`,
  );
}
