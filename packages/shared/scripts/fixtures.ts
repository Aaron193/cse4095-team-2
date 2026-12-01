// Golden replay fixtures (task P2-B6): bot runs stored as
// { engineVersion, seed, actions, expected: { hash, result } }, one JSON file per run.
// The same engine always produces byte-identical files.
import { ENGINE_VERSION, hashState } from '@daily-delve/shared';
import type { Action, RunResult } from '@daily-delve/shared';
import { playRun, POLICIES } from './bot.ts';
import type { BotRun, Policy } from './bot.ts';

export interface ReplayFixture {
  engineVersion: string;
  seed: string;
  actions: Action[];
  expected: { hash: string; result: RunResult };
}

/** How many seeds each policy plays; two policies make 32 fixtures (task P3-A7). */
export const FIXTURE_SEED_COUNT = 16;

/**
 * Task P3-A7: the fixtures include at least this many won runs. When the first seeds do not
 * give enough greedy wins, later seeds are played and only their wins are kept.
 */
export const MIN_FIXTURE_WINS = 5;

/** The `index`-th fixture seed: `fixture-00`, `fixture-01`, ... */
export function fixtureSeed(index: number): string {
  return `fixture-${String(index).padStart(2, '0')}`;
}

export function fixtureSeeds(): string[] {
  return Array.from({ length: FIXTURE_SEED_COUNT }, (_, i) => fixtureSeed(i));
}

/** One fixture as file text: two-space JSON, one action per line, and a final newline. */
export function fixtureText(fixture: ReplayFixture): string {
  const actions = fixture.actions.map((action) => `    ${JSON.stringify(action)}`).join(',\n');
  const expected = JSON.stringify(fixture.expected, null, 2).replace(/\n/g, '\n  ');
  return [
    '{',
    `  "engineVersion": ${JSON.stringify(fixture.engineVersion)},`,
    `  "seed": ${JSON.stringify(fixture.seed)},`,
    `  "actions": [\n${actions}\n  ],`,
    `  "expected": ${expected}`,
    '}',
    '',
  ].join('\n');
}

function fixtureFile(policy: Policy, seed: string, run: BotRun): { name: string; text: string } {
  const fixture: ReplayFixture = {
    engineVersion: ENGINE_VERSION,
    seed,
    actions: run.actions,
    expected: { hash: hashState(run.final), result: run.result },
  };
  return { name: `${policy}-${seed}.json`, text: fixtureText(fixture) };
}

/** Every fixture file, by file name, in a fixed order. */
export function fixtureFiles(): { name: string; text: string }[] {
  const files: { name: string; text: string }[] = [];
  let wins = 0;
  for (const policy of POLICIES) {
    for (const seed of fixtureSeeds()) {
      const run = playRun(seed, policy);
      if (run.result.outcome === 'won') wins++;
      files.push(fixtureFile(policy, seed, run));
    }
  }
  // Top up with greedy wins from later seeds. The greedy bot wins often enough that this ends.
  for (let index = FIXTURE_SEED_COUNT; wins < MIN_FIXTURE_WINS; index++) {
    if (index > FIXTURE_SEED_COUNT + 500) throw new Error('The greedy bot never wins');
    const seed = fixtureSeed(index);
    const run = playRun(seed, 'greedy');
    if (run.result.outcome !== 'won') continue;
    wins++;
    files.push(fixtureFile('greedy', seed, run));
  }
  return files;
}
