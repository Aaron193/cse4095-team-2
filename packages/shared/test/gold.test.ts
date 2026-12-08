// Task O1-A1: gold. Fights and elites grant gold from content/economy.ts, and leftover gold
// adds to the score at a capped rate.
import { createRun, summarize } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import {
  GOLD_CAP,
  GOLD_PER_ELITE,
  GOLD_PER_FIGHT,
  SCORE_GOLD_CAP,
} from '../src/engine/content/economy.ts';
import { gainGold } from '../src/engine/economy.ts';
import { scoreOf } from '../src/engine/score.ts';
import { act, fight, makeRun, playId, testDungeon } from './support.ts';

describe('gold', () => {
  it('starts every run at 0', () => {
    expect(createRun('gold-seed').gold).toBe(0);
  });

  it('is granted for winning a fight', () => {
    const state = fight({ encounter: ['weakling'], combat: { hand: ['strike'] } });
    expect(state.gold).toBe(0);
    const won = playId(state, 'strike', 0);
    expect(won.phase).toBe('reward');
    expect(won.gold).toBe(GOLD_PER_FIGHT);
  });

  it('is granted at the elite rate for an elite', () => {
    const dungeon = testDungeon({ n0: ['weakling'] });
    const elite = {
      ...dungeon,
      nodes: dungeon.nodes.map((n) => (n.id === 'n0' ? { ...n, type: 'elite' as const } : n)),
    };
    let state = makeRun({ dungeon: elite, pos: { x: 2, y: 1 } });
    state = act(state, { type: 'move', dir: 'E' });
    state = { ...state, combat: { ...state.combat!, hand: ['strike'] } };
    expect(playId(state, 'strike', 0).gold).toBe(GOLD_PER_ELITE);
  });

  it('is not granted for the boss, which ends the run', () => {
    const state = fight({ nodeId: 'n1', encounter: ['weakling'], combat: { hand: ['strike'] } });
    const won = playId(state, 'strike', 0);
    expect(won.outcome).toBe('won');
    expect(won.gold).toBe(0);
  });

  it('never goes above GOLD_CAP', () => {
    const state = makeRun({ gold: GOLD_CAP - 3 });
    expect(gainGold(state, 50)).toBe(3);
    expect(state.gold).toBe(GOLD_CAP);
  });
});

describe('gold in the score', () => {
  it('adds leftover gold to the score', () => {
    expect(scoreOf('lost', 2, 10, 0, 40) - scoreOf('lost', 2, 10, 0, 0)).toBe(40);
  });

  it('caps the gold bonus at SCORE_GOLD_CAP', () => {
    expect(scoreOf('lost', 2, 10, 0, 900) - scoreOf('lost', 2, 10, 0, 0)).toBe(SCORE_GOLD_CAP);
  });

  it('is part of summarize', () => {
    const state = makeRun({
      phase: 'ended',
      outcome: 'lost',
      nodesCleared: 3,
      gold: 30,
      stats: { turns: 25, comboTriggers: 0, steps: 30 },
    });
    expect(summarize(state).score).toBe(300 + 30);
  });
});
