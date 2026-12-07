// Task P4-C2: the pause on the final board when a fight ends. Visual only, and off under
// reduced motion.
import { act, renderHook } from '@testing-library/react';
import type { RunState } from '@daily-delve/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtureRun } from './fixtures/index.ts';
import { prefersReducedMotion } from './motion.ts';
import { stubMotion } from './motion.test-utils.ts';
import { FIGHT_LINGER_MS, finalBoard, useFightLinger } from './useFightLinger.ts';

/** The state the engine leaves after a won fight that is not the boss: combat cleared. */
function wonInto(before: RunState): RunState {
  return { ...before, phase: 'reward', combat: null, hp: before.hp - 3 };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('finalBoard', () => {
  it('rebuilds the last board of a won fight with every enemy defeated', () => {
    const before = fixtureRun();
    const after = wonInto(before);
    const board = finalBoard(before, after)!;
    expect(board.combat!.enemies.map((enemy) => enemy.hp)).toEqual([0, 0]);
    expect(board.combat!.hand).toEqual(before.combat!.hand);
    expect(board.hp).toBe(after.hp);
    // Shown as an ended fight, so no card is playable on it.
    expect(board.phase).toBe('ended');
  });

  it('uses the final board the engine kept, when it kept one (a loss, or the boss)', () => {
    const before = fixtureRun();
    const after: RunState = { ...before, phase: 'ended', outcome: 'lost', hp: 0 };
    expect(finalBoard(before, after)).toBe(after);
  });

  it('is null while the fight goes on, and outside fights', () => {
    const before = fixtureRun();
    expect(finalBoard(before, { ...before })).toBeNull();
    const reward = wonInto(before);
    expect(finalBoard(reward, { ...reward, phase: 'map' })).toBeNull();
  });

  it('leaves both states as they were', () => {
    const before = fixtureRun();
    const after = wonInto(before);
    const copy = structuredClone({ before, after });
    finalBoard(before, after);
    expect({ before, after }).toEqual(copy);
  });
});

describe('useFightLinger', () => {
  beforeEach(() => vi.useFakeTimers());

  it('shows the final board for a moment, then lets the next screen through', () => {
    stubMotion(false);
    const before = fixtureRun();
    const { result, rerender } = renderHook(({ state }) => useFightLinger(state), {
      initialProps: { state: before },
    });
    expect(result.current).toBeNull();

    rerender({ state: wonInto(before) });
    expect(result.current?.combat?.enemies.every((enemy) => enemy.hp === 0)).toBe(true);

    act(() => vi.advanceTimersByTime(FIGHT_LINGER_MS));
    expect(result.current).toBeNull();
  });

  it('is off under reduced motion: the next screen comes at once', () => {
    stubMotion(true);
    expect(prefersReducedMotion()).toBe(true);
    const before = fixtureRun();
    const { result, rerender } = renderHook(({ state }) => useFightLinger(state), {
      initialProps: { state: before },
    });
    rerender({ state: wonInto(before) });
    expect(result.current).toBeNull();
  });
});
