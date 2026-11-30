// Task P2-A6: summarize and the R3 score formula, against values worked out by hand.
import { summarize } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { act, endTurn, fight, makeRun, playId } from './support.ts';

// The R3 starting weights (content/balance.ts): 100 per node; on a win 300, plus a speed bonus
// of max(0, 300 - 3 x turns); plus min(150, 5 x comboTriggers).

describe('summarize', () => {
  it('scores a won run', () => {
    const state = makeRun({
      phase: 'ended',
      outcome: 'won',
      nodesCleared: 12,
      stats: { turns: 30, comboTriggers: 12, steps: 80 },
    });
    // 100 x 12 = 1200; + 300; + (300 - 90) = 210; + 5 x 12 = 60. Total 1770.
    expect(summarize(state)).toEqual({ outcome: 'won', nodesCleared: 12, score: 1770, turns: 30 });
  });

  it('scores a lost run with no clear or speed bonus, and caps the style bonus', () => {
    const state = makeRun({
      phase: 'ended',
      outcome: 'lost',
      nodesCleared: 3,
      stats: { turns: 25, comboTriggers: 40, steps: 30 },
    });
    // 100 x 3 = 300; no clear or speed bonus; 5 x 40 = 200, capped at 150. Total 450.
    expect(summarize(state)).toEqual({ outcome: 'lost', nodesCleared: 3, score: 450, turns: 25 });
  });

  it('never gives a negative speed bonus', () => {
    const state = makeRun({
      phase: 'ended',
      outcome: 'won',
      nodesCleared: 10,
      stats: { turns: 150, comboTriggers: 0, steps: 0 },
    });
    // 1000 + 300 + max(0, 300 - 450) = 0 + 0. Total 1300.
    expect(summarize(state).score).toBe(1300);
  });

  it('throws for a run that has not ended', () => {
    expect(() => summarize(makeRun())).toThrow('ended');
  });

  it('counts player turns started across all fights', () => {
    // Two turns in the fight at n0, then the reward, then turn 1 of the boss fight.
    let state = fight({ encounter: ['weakling'], combat: { hand: ['guard'] } });
    state = endTurn(state);
    state = { ...state, combat: { ...state.combat!, hand: ['strike'] } };
    state = playId(state, 'strike', 0);
    state = act(state, { type: 'pickReward', choice: null });
    state = act(state, { type: 'move', dir: 'E' });
    state = act(state, { type: 'move', dir: 'E' });
    expect(state.combat?.nodeId).toBe('n1');
    expect(state.stats.turns).toBe(3);
  });
});
