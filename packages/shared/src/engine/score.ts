// The result and score of an ended run (task P2-A6; TODO.md, Reference R3 "Score").
import {
  SCORE_CLEAR_BONUS,
  SCORE_PER_COMBO,
  SCORE_PER_NODE,
  SCORE_SPEED_BASE,
  SCORE_SPEED_PER_TURN,
  SCORE_STYLE_CAP,
} from './content/balance.ts';
import { SCORE_GOLD_CAP, SCORE_GOLD_PERCENT } from './content/economy.ts';
import { percentOf } from './calc.ts';
import type { RunResult, RunState } from './types.ts';

/**
 * SCORE_PER_NODE x nodesCleared, plus on a win SCORE_CLEAR_BONUS and a speed bonus of
 * max(0, SCORE_SPEED_BASE - SCORE_SPEED_PER_TURN x turns), plus a style bonus of
 * min(SCORE_STYLE_CAP, SCORE_PER_COMBO x comboTriggers), plus (task O1-A1) leftover gold at
 * min(SCORE_GOLD_CAP, SCORE_GOLD_PERCENT% of gold).
 */
export function scoreOf(
  outcome: 'won' | 'lost',
  nodesCleared: number,
  turns: number,
  comboTriggers: number,
  gold = 0,
): number {
  let score = SCORE_PER_NODE * nodesCleared;
  if (outcome === 'won') {
    score += SCORE_CLEAR_BONUS + Math.max(0, SCORE_SPEED_BASE - SCORE_SPEED_PER_TURN * turns);
  }
  score += Math.min(SCORE_STYLE_CAP, SCORE_PER_COMBO * comboTriggers);
  return score + Math.min(SCORE_GOLD_CAP, percentOf(gold, SCORE_GOLD_PERCENT));
}

/** The result of an ended run. `turns` is every player turn started, across all fights. */
export function summarize(state: RunState): RunResult {
  if (state.phase !== 'ended' || state.outcome === null) {
    throw new Error('summarize needs a run that has ended');
  }
  const turns = state.stats.turns;
  return {
    outcome: state.outcome,
    nodesCleared: state.nodesCleared,
    score: scoreOf(state.outcome, state.nodesCleared, turns, state.stats.comboTriggers, state.gold),
    turns,
  };
}
