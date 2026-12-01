// Task P2-A9: the golden replay test. Every fixture in fixtures/replays/ is replayed with
// simulate, and its result and final hashState must equal the stored values. Any change to
// engine behavior or content breaks this test; the fix is to bump ENGINE_VERSION and run
// `npm run fixtures:generate -w packages/shared` in the same pull request (R2 rule 10).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_VERSION, hashState, simulate } from '@daily-delve/shared';
import type { Action, RunResult } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';

interface ReplayFixture {
  engineVersion: string;
  seed: string;
  actions: Action[];
  expected: { hash: string; result: RunResult };
}

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/replays');
const FIXTURES = readdirSync(DIR)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => ({
    name,
    fixture: JSON.parse(readFileSync(path.join(DIR, name), 'utf8')) as ReplayFixture,
  }));

describe('golden replays', () => {
  // Task P3-A7: at least 30, with 5 wins and 5 deaths before the fourth site is cleared.
  it('has at least 30 fixtures, at least 5 won and at least 5 lost before the fourth site', () => {
    expect(FIXTURES.length).toBeGreaterThanOrEqual(30);
    const results = FIXTURES.map(({ fixture }) => fixture.expected.result);
    expect(results.filter((r) => r.outcome === 'won').length).toBeGreaterThanOrEqual(5);
    expect(
      results.filter((r) => r.outcome === 'lost' && r.nodesCleared < 4).length,
    ).toBeGreaterThanOrEqual(5);
  });

  it.each(FIXTURES)('$name was recorded with the current ENGINE_VERSION', ({ fixture }) => {
    expect(fixture.engineVersion).toBe(ENGINE_VERSION);
  });

  it.each(FIXTURES)('$name replays to its stored result and hash', ({ fixture }) => {
    const sim = simulate(fixture.seed, fixture.actions);
    if (!sim.ok) {
      throw new Error(`refused at action ${sim.atIndex}: ${sim.error.message}`);
    }
    expect(sim.result).toEqual(fixture.expected.result);
    expect(hashState(sim.state)).toBe(fixture.expected.hash);
  });
});
