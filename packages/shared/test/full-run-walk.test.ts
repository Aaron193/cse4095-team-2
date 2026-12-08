// Task P2-A10: random walks through complete runs for 200 seeds, with every input state
// deep-frozen, then a replay of each walk's actions through simulate.
import { applyAction, createRun, hashState, simulate, summarize } from '@daily-delve/shared';
import type { Action, RunState } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { MAX_ACTIONS } from '../src/engine/content/balance.ts';
import { createRng } from '../src/engine/rng.ts';
import { deepFreeze } from './support.ts';
import { randomAction } from './walker.ts';

const SEEDS = Array.from({ length: 200 }, (_, i) => `full-walk-${i}`);

interface Walk {
  actions: Action[];
  hashes: string[];
  final: RunState;
}

/** Plays random legal actions from createRun(seed) until the run ends or MAX_ACTIONS. */
function randomWalk(seed: string): Walk {
  const rng = createRng(seed, 'full-walk'); // the test's own stream, not one the engine uses
  let state = deepFreeze(createRun(seed));
  const actions: Action[] = [];
  const hashes = [hashState(state)];
  while (state.phase !== 'ended' && actions.length < MAX_ACTIONS) {
    const action = randomAction(state, rng);
    // A frozen input throws on any write, so a passing step proves the input was not changed.
    const result = applyAction(state, action);
    if (!result.ok) throw new Error(`${seed}: ${JSON.stringify(action)}: ${result.error.message}`);
    actions.push(action);
    state = deepFreeze(result.state);
    hashes.push(hashState(state));
  }
  return { actions, hashes, final: state };
}

describe('random walks through complete runs', () => {
  const walks = SEEDS.map((seed) => ({ seed, walk: randomWalk(seed) }));

  it(`end within MAX_ACTIONS (${MAX_ACTIONS}) on every one of 200 seeds`, () => {
    for (const { seed, walk } of walks) {
      expect(walk.final.phase, seed).toBe('ended');
      expect(walk.actions.length).toBeLessThanOrEqual(MAX_ACTIONS);
      expect(['won', 'lost']).toContain(walk.final.outcome);
    }
  });

  it('visit the map, combat, and the reward, shrine, and shop screens across the seeds', () => {
    const phases = new Set(
      walks.flatMap(({ walk }) =>
        walk.actions.map((a) =>
          a.type === 'move'
            ? 'map'
            : a.type === 'pickReward'
              ? 'reward'
              : ['buyCard', 'buyCharm', 'rerollShop', 'leaveShop'].includes(a.type)
                ? 'shop'
                : ['fuse', 'leaveForge'].includes(a.type)
                  ? 'forge'
                  : a.type,
        ),
      ),
    );
    expect([...phases].sort()).toEqual([
      'endTurn',
      'forge',
      'map',
      'playCard',
      'reward',
      'shop',
      'shrine',
    ]);
  });

  it('replay through simulate to the same final hash and result', () => {
    for (const { seed, walk } of walks) {
      const sim = simulate(seed, walk.actions);
      if (!sim.ok) throw new Error(`${seed}: replay refused at ${sim.atIndex}`);
      expect(hashState(sim.state)).toBe(walk.hashes[walk.hashes.length - 1]);
      expect(sim.result).toEqual(summarize(walk.final));
    }
  });

  it('replay step by step to the same hash after every action', () => {
    for (const { seed, walk } of walks.slice(0, 20)) {
      let state = createRun(seed);
      walk.actions.forEach((action, i) => {
        const result = applyAction(state, action);
        if (!result.ok) throw new Error(`${seed}: replay refused at ${i}`);
        state = result.state;
        expect(hashState(state)).toBe(walk.hashes[i + 1]);
      });
    }
  });
});
