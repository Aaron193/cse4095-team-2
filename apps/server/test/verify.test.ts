// Task P2-B2: verifyRun replays a run and accepts only the server's own result.
import { summarize } from '@daily-delve/shared';
import type { Action, RunResult } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { verifyRun } from '../src/services/verify.ts';
import { playRun } from './playRun.ts';

const SEED = '2026-11-20';

const run = playRun(SEED);
const truth: RunResult = summarize(run.final);

describe('verifyRun', () => {
  it('verifies an honest run and returns the server result', () => {
    expect(verifyRun({ seed: SEED, actions: run.actions, claimed: truth })).toEqual({
      verified: true,
      result: truth,
    });
  });

  it('rejects an illegal action with ILLEGAL_ACTION and its index', () => {
    const actions = [...run.actions];
    actions[3] = { type: 'pickReward', choice: 7 };
    expect(verifyRun({ seed: SEED, actions, claimed: truth })).toEqual({
      verified: false,
      reason: 'ILLEGAL_ACTION',
      atIndex: 3,
    });
  });

  it('rejects an action after the end as ILLEGAL_ACTION at that index', () => {
    const actions: Action[] = [...run.actions, { type: 'endTurn' }];
    expect(verifyRun({ seed: SEED, actions, claimed: truth })).toEqual({
      verified: false,
      reason: 'ILLEGAL_ACTION',
      atIndex: run.actions.length,
    });
  });

  it('rejects a run that has not ended with RUN_INCOMPLETE', () => {
    const actions = run.actions.slice(0, -1);
    expect(verifyRun({ seed: SEED, actions, claimed: truth })).toEqual({
      verified: false,
      reason: 'RUN_INCOMPLETE',
    });
  });

  it.each([
    ['a higher score', { score: truth.score + 1 }],
    ['more nodes', { nodesCleared: truth.nodesCleared + 1 }],
    ['fewer turns', { turns: truth.turns - 1 }],
    ['the other outcome', { outcome: truth.outcome === 'won' ? 'lost' : 'won' }],
  ] as const)('rejects a claim of %s with RESULT_MISMATCH', (_name, change) => {
    const claimed = { ...truth, ...change } as RunResult;
    expect(verifyRun({ seed: SEED, actions: run.actions, claimed })).toEqual({
      verified: false,
      reason: 'RESULT_MISMATCH',
    });
  });

  it('uses the seed it is given, so the same actions fail against another day', () => {
    const outcome = verifyRun({ seed: '2026-11-21', actions: run.actions, claimed: truth });
    expect(outcome.verified).toBe(false);
  });
});
