// Task P2-B2: verifyRun replays a run and accepts only the server's own result.
import { applyAction, createRun, legalActions, summarize } from '@daily-delve/shared';
import type { Action, RunResult, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { verifyRun } from '../src/services/verify.ts';

const SEED = '2026-11-20';

/** Plays a run to its end: first site-ward move on the map, first playable card in combat. */
function playRun(seed: string): { actions: Action[]; final: RunState } {
  let state = createRun(seed);
  const actions: Action[] = [];
  while (state.phase !== 'ended') {
    const legal = legalActions(state);
    let action: Action;
    if (state.phase === 'combat') {
      action = legal.find((a) => a.type === 'playCard') ?? { type: 'endTurn' };
    } else if (state.phase === 'map') {
      action = towardSite(state) ?? legal[0]!;
    } else {
      action = legal[0]!; // reward: offer 0; shrine: heal
    }
    const result = applyAction(state, action);
    if (!result.ok) throw new Error(result.error.message);
    actions.push(action);
    state = result.state;
  }
  return { actions, final: state };
}

/** The first move of a shortest walk to the nearest uncleared site, gates treated as walls. */
function towardSite(state: RunState): Action | null {
  const { width, tiles, nodes } = state.dungeon;
  const goals = new Set(
    nodes.filter((n) => !state.cleared.includes(n.id)).map((n) => n.y * width + n.x),
  );
  const steps = [
    ['N', 0, -1],
    ['E', 1, 0],
    ['S', 0, 1],
    ['W', -1, 0],
  ] as const;
  const first = new Map<number, Action>();
  const seen = new Set([state.pos.y * width + state.pos.x]);
  const queue = [[state.pos.x, state.pos.y] as const];
  while (queue.length > 0) {
    const [x, y] = queue.shift()!;
    for (const [dir, dx, dy] of steps) {
      const nx = x + dx;
      const ny = y + dy;
      const key = ny * width + nx;
      const tile = tiles[ny]?.[nx];
      const open = tile === '.' || state.openedGates.includes(key);
      if (!open || seen.has(key)) continue;
      seen.add(key);
      const move: Action = first.get(y * width + x) ?? { type: 'move', dir };
      first.set(key, move);
      if (goals.has(key)) return move;
      queue.push([nx, ny]);
    }
  }
  return null;
}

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
