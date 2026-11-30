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
  it('has at least 20 fixtures', () => {
    expect(FIXTURES.length).toBeGreaterThanOrEqual(20);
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
