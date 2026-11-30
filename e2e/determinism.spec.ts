// Cross-browser determinism (task P2-D3): /selfcheck runs the engine in each browser, and this
// test compares every hash the browser computed with the expected hash in the fixture files that
// the Node tests use, read here from disk. Any browser that plays a replay differently fails.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

interface CheckResult {
  kind: 'rng' | 'replay';
  name: string;
  pass: boolean;
  expected: string;
  actual: string;
}

interface SelfCheckReport {
  engineVersion: string;
  pass: boolean;
  passed: number;
  total: number;
  results: CheckResult[];
}

const FIXTURES = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../packages/shared/fixtures',
);

/** The expected final hash of every replay fixture, by file name, as the Node tests see them. */
function expectedHashes(): Map<string, string> {
  const dir = path.join(FIXTURES, 'replays');
  const hashes = new Map<string, string>();
  for (const name of readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort()) {
    const fixture = JSON.parse(readFileSync(path.join(dir, name), 'utf8')) as {
      expected: { hash: string };
    };
    hashes.set(name, fixture.expected.hash);
  }
  return hashes;
}

/** The known-answer table's first three numbers per stream, as the self-check shows them. */
function expectedKnownAnswers(): Map<string, string> {
  const rows = JSON.parse(readFileSync(path.join(FIXTURES, 'rng-known-answers.json'), 'utf8')) as {
    seed: string;
    stream: string;
    u32: number[];
  }[];
  return new Map(
    rows.map((row) => [`createRng(${row.seed}, ${row.stream})`, row.u32.slice(0, 3).join(' ')]),
  );
}

test('every replay and known answer computes the same in this browser as in Node', async ({
  page,
}) => {
  await page.goto('/selfcheck');
  const handle = await page.waitForFunction(() => window.__selfcheck ?? null);
  const report = (await handle.jsonValue()) as SelfCheckReport;

  const replays = expectedHashes();
  expect(replays.size).toBeGreaterThanOrEqual(20);
  const browserReplays = new Map(
    report.results.filter((r) => r.kind === 'replay').map((r) => [r.name, r.actual]),
  );
  // The same fixture files, by name, and for each one this browser's hash equals the file's.
  expect([...browserReplays.keys()].sort()).toEqual([...replays.keys()]);
  for (const [name, hash] of replays) {
    expect(browserReplays.get(name), `${name}: hash computed in this browser`).toBe(hash);
  }

  const known = expectedKnownAnswers();
  const browserKnown = new Map(
    report.results.filter((r) => r.kind === 'rng').map((r) => [r.name, r.actual]),
  );
  expect(browserKnown).toEqual(known);

  await expect(page.getByRole('status')).toHaveText(/^All checks pass/);
});

declare global {
  interface Window {
    __selfcheck?: SelfCheckReport;
  }
}
