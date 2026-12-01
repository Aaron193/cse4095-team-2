// Determinism checks in the browser. The first (task P0-D4) draws the same five numbers the
// server returns as `Health.rngCheck`. The self-check page (task P2-D2) runs the generator's
// known-answer table and every golden replay fixture through the engine in this browser and
// compares each with the values the Node tests use. The fixture files are read as data, by the
// bundler, from packages/shared/fixtures; the engine itself still comes from the package.
import {
  createRng,
  ENGINE_VERSION,
  hashState,
  nextInt,
  nextU32,
  simulate,
} from '@daily-delve/shared';
import type { Action, RngState, RunResult } from '@daily-delve/shared';
import knownAnswers from '../../../../packages/shared/fixtures/rng-known-answers.json';

/**
 * The same five numbers the server returns as `Health.rngCheck` (TODO.md, Reference R5),
 * computed here in the browser.
 */
export function browserRngCheck(): number[] {
  const rng = createRng('selfcheck', 'health');
  const values: number[] = [];
  for (let i = 0; i < 5; i++) values.push(nextInt(rng, 1000));
  return values;
}

export function sameNumbers(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

export interface KnownAnswer {
  seed: string;
  stream: string;
  state: RngState;
  u32: number[];
}

export interface ReplayFixture {
  engineVersion: string;
  seed: string;
  actions: Action[];
  expected: { hash: string; result: RunResult };
}

export interface CheckResult {
  kind: 'rng' | 'replay';
  name: string;
  pass: boolean;
  expected: string;
  actual: string;
}

export interface SelfCheckReport {
  engineVersion: string;
  pass: boolean;
  passed: number;
  total: number;
  results: CheckResult[];
}

const REPLAY_FILES = import.meta.glob<ReplayFixture>(
  '../../../../packages/shared/fixtures/replays/*.json',
  { eager: true, import: 'default' },
);

/** Every golden replay fixture, by file name, in name order. */
export function replayFixtures(): { name: string; fixture: ReplayFixture }[] {
  return Object.entries(REPLAY_FILES)
    .map(([file, fixture]) => ({ name: file.slice(file.lastIndexOf('/') + 1), fixture }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export const KNOWN_ANSWERS: readonly KnownAnswer[] = knownAnswers as KnownAnswer[];

/** One known-answer row: the stream's starting state and its first numbers. */
export function checkKnownAnswer(row: KnownAnswer): CheckResult {
  const rng = createRng(row.seed, row.stream);
  const state = { ...rng };
  const numbers = row.u32.map(() => nextU32(rng));
  const sameState =
    state.a === row.state.a &&
    state.b === row.state.b &&
    state.c === row.state.c &&
    state.d === row.state.d;
  return {
    kind: 'rng',
    name: `createRng(${row.seed}, ${row.stream})`,
    pass: sameState && sameNumbers(numbers, row.u32),
    expected: row.u32.slice(0, 3).join(' '),
    actual: numbers.slice(0, 3).join(' '),
  };
}

/** One replay: simulate it here and compare the final hash and result with the stored ones. */
export function checkReplay(name: string, fixture: ReplayFixture): CheckResult {
  const fail = (actual: string): CheckResult => ({
    kind: 'replay',
    name,
    pass: false,
    expected: fixture.expected.hash,
    actual,
  });
  if (fixture.engineVersion !== ENGINE_VERSION) {
    return fail(`recorded with engine ${fixture.engineVersion}`);
  }
  const sim = simulate(fixture.seed, fixture.actions);
  if (!sim.ok) return fail(`refused at action ${sim.atIndex}`);
  const hash = hashState(sim.state);
  const r = sim.result;
  const e = fixture.expected.result;
  const sameResult =
    r !== null &&
    r.outcome === e.outcome &&
    r.nodesCleared === e.nodesCleared &&
    r.score === e.score &&
    r.turns === e.turns;
  return {
    kind: 'replay',
    name,
    pass: hash === fixture.expected.hash && sameResult,
    expected: fixture.expected.hash,
    actual: sameResult ? hash : `${hash} (result differs)`,
  };
}

/** Runs every check: the known answers, then every replay fixture. */
export function runSelfCheck(
  known: readonly KnownAnswer[] = KNOWN_ANSWERS,
  replays: readonly { name: string; fixture: ReplayFixture }[] = replayFixtures(),
): SelfCheckReport {
  const results = [
    ...known.map(checkKnownAnswer),
    ...replays.map(({ name, fixture }) => checkReplay(name, fixture)),
  ];
  const passed = results.filter((result) => result.pass).length;
  return {
    engineVersion: ENGINE_VERSION,
    pass: passed === results.length && results.length > 0,
    passed,
    total: results.length,
    results,
  };
}
