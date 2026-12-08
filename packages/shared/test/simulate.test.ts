// Task P2-A7: simulate replays a run from its seed and actions; legalActions covers every phase.
import {
  applyAction,
  createRun,
  hashState,
  legalActions,
  simulate,
  summarize,
} from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { MAX_ACTIONS } from '../src/engine/content/balance.ts';
import { playOut, scriptedAction } from './walker.ts';

const SEED = '2026-11-20';
const scripted = playOut(createRun(SEED), scriptedAction);
const finalState = scripted.states[scripted.states.length - 1]!;

/** A legal move from the start and its reverse, neither landing on a site. */
function pacingSteps(): [Action, Action] {
  const run = createRun(SEED);
  const back = { N: 'S', E: 'W', S: 'N', W: 'E' } as const;
  for (const action of legalActions(run)) {
    if (action.type !== 'move') continue;
    const next = applyAction(run, action);
    if (next.ok && next.state.phase === 'map') {
      return [action, { type: 'move', dir: back[action.dir] }];
    }
  }
  throw new Error('no free step from the start');
}

describe('simulate', () => {
  it('replays a full scripted run to the same end state and result', () => {
    expect(finalState.phase).toBe('ended');
    const sim = simulate(SEED, scripted.actions);
    expect(sim.ok).toBe(true);
    if (!sim.ok) return;
    expect(sim.state).toEqual(finalState);
    expect(hashState(sim.state)).toBe(hashState(finalState));
    expect(sim.result).toEqual(summarize(finalState));
    expect(sim.result?.nodesCleared).toBeGreaterThan(0);
  });

  it('returns a null result for a run that has not ended', () => {
    const sim = simulate(SEED, scripted.actions.slice(0, 5));
    expect(sim).toEqual({ ok: true, state: scripted.states[5], result: null });
  });

  it('stops at the first illegal action with its index', () => {
    const bad: Action = { type: 'pickReward', choice: 9 };
    const sim = simulate(SEED, [
      ...scripted.actions.slice(0, 7),
      bad,
      ...scripted.actions.slice(7),
    ]);
    expect(sim).toMatchObject({ ok: false, atIndex: 7, error: { code: 'ILLEGAL_ACTION' } });
  });

  it('refuses an action after the run has ended', () => {
    const sim = simulate(SEED, [...scripted.actions, { type: 'endTurn' }]);
    expect(sim).toMatchObject({
      ok: false,
      atIndex: scripted.actions.length,
      error: { code: 'RUN_ENDED' },
    });
  });

  it(`accepts ${MAX_ACTIONS} actions and stops at index ${MAX_ACTIONS} when there are more`, () => {
    const [there, back] = pacingSteps();
    const pacing = Array.from({ length: MAX_ACTIONS }, (_, i) => (i % 2 === 0 ? there : back));
    const full = simulate(SEED, pacing);
    expect(full.ok).toBe(true);
    if (full.ok) expect(full.state.stats.steps).toBe(MAX_ACTIONS);
    const over = simulate(SEED, [...pacing, there]);
    expect(over).toMatchObject({
      ok: false,
      atIndex: MAX_ACTIONS,
      error: { code: 'TOO_MANY_ACTIONS' },
    });
  });

  it('never changes the actions it is given', () => {
    const actions = Object.freeze(scripted.actions.map((a) => Object.freeze({ ...a })));
    expect(simulate(SEED, actions as Action[]).ok).toBe(true);
  });
});

describe('legalActions in every phase', () => {
  it('lists only actions applyAction accepts, all through a full run', () => {
    const seen = new Set<RunState['phase']>();
    for (const state of scripted.states) {
      seen.add(state.phase);
      for (const action of legalActions(state)) {
        const result = applyAction(state, action);
        if (!result.ok) throw new Error(`${state.phase}: ${JSON.stringify(action)} was refused`);
      }
    }
    // One scripted run need not reach the optional sites; full-run-walk.test.ts covers those.
    expect([...seen]).toEqual(
      expect.arrayContaining(['combat', 'ended', 'map', 'reward', 'shrine']),
    );
  });

  it('is empty only once the run has ended', () => {
    for (const state of scripted.states) {
      expect(legalActions(state).length === 0).toBe(state.phase === 'ended');
    }
  });

  it('gives only the action kinds of each phase', () => {
    const kinds: Record<RunState['phase'], Action['type'][]> = {
      map: ['move'],
      combat: ['playCard', 'endTurn'],
      reward: ['pickReward'],
      shrine: ['shrine'],
      shop: ['buyCard', 'buyCharm', 'rerollShop', 'leaveShop'],
      forge: ['fuse', 'leaveForge'],
      ended: [],
    };
    for (const state of scripted.states) {
      for (const action of legalActions(state)) expect(kinds[state.phase]).toContain(action.type);
    }
  });
});
