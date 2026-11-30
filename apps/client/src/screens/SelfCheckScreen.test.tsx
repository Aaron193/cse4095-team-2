// The self-check page (task P2-D2): the known-answer table and every golden replay fixture,
// run in the test's browser (jsdom), all pass, and the report lands on window.__selfcheck.
import { ENGINE_VERSION } from '@daily-delve/shared';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { checkReplay, KNOWN_ANSWERS, replayFixtures, runSelfCheck } from '../game/selfcheck.ts';
import { SelfCheckScreen } from './SelfCheckScreen.tsx';

describe('runSelfCheck', () => {
  it('runs the three known answers and every replay fixture, and all pass', () => {
    const fixtures = replayFixtures();
    expect(KNOWN_ANSWERS).toHaveLength(3);
    expect(fixtures.length).toBeGreaterThanOrEqual(20);
    const report = runSelfCheck();
    expect(report.total).toBe(3 + fixtures.length);
    expect(report.results.filter((r) => !r.pass)).toEqual([]);
    expect(report.pass).toBe(true);
    expect(report.engineVersion).toBe(ENGINE_VERSION);
  });

  it('fails a fixture whose expected hash was edited', () => {
    const [first] = replayFixtures();
    const edited = {
      ...first!.fixture,
      expected: { ...first!.fixture.expected, hash: '0000000000000000' },
    };
    const result = checkReplay(first!.name, edited);
    expect(result.pass).toBe(false);
    expect(result.actual).toBe(first!.fixture.expected.hash);
  });

  it('fails a known answer that does not match', () => {
    const wrong = [{ ...KNOWN_ANSWERS[0]!, u32: [1, 2, 3] }];
    expect(runSelfCheck(wrong, []).pass).toBe(false);
  });

  it('fails a fixture from another engine version', () => {
    const [first] = replayFixtures();
    const old = { ...first!.fixture, engineVersion: '0.0.1' };
    expect(checkReplay(first!.name, old)).toMatchObject({
      pass: false,
      actual: 'recorded with engine 0.0.1',
    });
  });
});

describe('SelfCheckScreen', () => {
  it('lists every check as passing and sets window.__selfcheck', () => {
    render(<SelfCheckScreen />);
    expect(screen.getByRole('status')).toHaveTextContent(/^All checks pass/);
    const rows = within(screen.getByRole('table', { name: 'Checks' }))
      .getAllByRole('row')
      .slice(1);
    expect(rows.length).toBe(3 + replayFixtures().length);
    for (const row of rows) expect(row).toHaveTextContent('Pass');
    expect(window.__selfcheck?.pass).toBe(true);
    expect(window.__selfcheck?.results).toHaveLength(rows.length);
  });

  it('says when a check fails', () => {
    const [first] = replayFixtures();
    const run = () =>
      runSelfCheck(
        [],
        [{ name: 'bad.json', fixture: { ...first!.fixture, engineVersion: '0.0.1' } }],
      );
    render(<SelfCheckScreen run={run} />);
    expect(screen.getByRole('status')).toHaveTextContent(/^Some checks fail: 0 of 1/);
    expect(screen.getByRole('row', { name: /bad\.json FAIL/ })).toBeInTheDocument();
  });
});
