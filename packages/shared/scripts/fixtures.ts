// Golden replay fixtures (task P2-B6): bot runs stored as
// { engineVersion, seed, actions, expected: { hash, result } }, one JSON file per run.
// The same engine always produces byte-identical files.
import { ENGINE_VERSION, hashState } from '@daily-delve/shared';
import type { Action, RunResult } from '@daily-delve/shared';
import { playRun, POLICIES } from './bot.ts';

export interface ReplayFixture {
  engineVersion: string;
  seed: string;
  actions: Action[];
  expected: { hash: string; result: RunResult };
}

/** How many seeds each policy plays; two policies make 24 fixtures. */
export const FIXTURE_SEED_COUNT = 12;

export function fixtureSeeds(): string[] {
  return Array.from(
    { length: FIXTURE_SEED_COUNT },
    (_, i) => `fixture-${String(i).padStart(2, '0')}`,
  );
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

/** Every fixture file, by file name, in a fixed order. */
export function fixtureFiles(): { name: string; text: string }[] {
  const files: { name: string; text: string }[] = [];
  for (const policy of POLICIES) {
    for (const seed of fixtureSeeds()) {
      const run = playRun(seed, policy);
      const fixture: ReplayFixture = {
        engineVersion: ENGINE_VERSION,
        seed,
        actions: run.actions,
        expected: { hash: hashState(run.final), result: run.result },
      };
      files.push({ name: `${policy}-${seed}.json`, text: fixtureText(fixture) });
    }
  }
  return files;
}
