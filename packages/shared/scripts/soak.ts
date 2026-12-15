// `npm run soak -w packages/shared` (task P4-A3): the determinism soak. Random-walks 2,000
// seeds with the random bot (on its own RNG stream, which the engine never reads), each under
// that seed's daily modifiers, then replays every run from its seed and actions with
// `simulate`. The replayed final state must hash the same, and give the same result, as the
// state the walk ended in. Exits 1 on any mismatch.
import { dailyModifiers, ENGINE_VERSION, hashState, simulate } from '@daily-delve/shared';
import { playRun } from './bot.ts';

const SEEDS = Number(process.argv[2] ?? 2000);

const started = performance.now();
let mismatches = 0;
let actions = 0;
let wins = 0;

for (let i = 0; i < SEEDS; i++) {
  const seed = `soak-${i}`;
  const modifiers = dailyModifiers(seed);
  const walk = playRun(seed, 'random', 'soak', { modifiers });
  actions += walk.actions.length;
  if (walk.result.outcome === 'won') wins++;

  const replay = simulate(seed, walk.actions, modifiers);
  const expected = hashState(walk.final);
  const problem = !replay.ok
    ? `replay refused action ${replay.atIndex}: ${replay.error.message}`
    : hashState(replay.state) !== expected
      ? `state hash ${hashState(replay.state)} != ${expected}`
      : JSON.stringify(replay.result) !== JSON.stringify(walk.result)
        ? `result ${JSON.stringify(replay.result)} != ${JSON.stringify(walk.result)}`
        : null;
  if (problem) {
    mismatches++;
    console.error(`MISMATCH ${seed} [${modifiers.join(', ')}]: ${problem}`);
  }
}

const seconds = ((performance.now() - started) / 1000).toFixed(1);
console.log(
  `soak: engine ${ENGINE_VERSION}, ${SEEDS} seeds, ${actions} actions, ${wins} random-bot wins, ` +
    `${mismatches} hash mismatches (${seconds} s)`,
);
process.exitCode = mismatches === 0 ? 0 : 1;
