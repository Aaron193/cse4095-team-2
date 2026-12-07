// Task P4-C2: a short pause on the final board when a fight ends, so the last kill (its damage
// number and the enemy's death) is seen before the reward, map, or summary screen.
//
// Visual only. The game store has already moved on: the run's state, its actions, its save,
// and what the server verifies are exactly as they would be without the pause. The board shown
// is built for display from states the engine produced; nothing here calls the engine.
import { useEffect, useState } from 'react';
import type { RunState } from '@daily-delve/shared';
import { prefersReducedMotion } from './motion.ts';

/** How long the final board stays up. Long enough for the death animation in Enemy.css. */
export const FIGHT_LINGER_MS = 1300;

/**
 * The board to keep showing when a fight has just ended, or null. A lost fight, and the boss
 * fight, keep their final board in `combat`. Any other won fight clears `combat`, so its last
 * board is the one before the winning action with every enemy shown defeated (a won fight
 * means every enemy is at 0 HP) and the player's HP as the engine left it.
 */
export function finalBoard(before: RunState, after: RunState): RunState | null {
  if (before.phase !== 'combat' || after.phase === 'combat' || !before.combat) return null;
  if (after.combat) return after;
  return {
    ...after,
    phase: 'ended',
    outcome: 'won',
    combat: {
      ...before.combat,
      enemies: before.combat.enemies.map((enemy) => ({ ...enemy, hp: 0, shield: 0 })),
    },
  };
}

interface Tracked {
  state: RunState;
  board: RunState | null;
}

/**
 * Returns the final board of a fight that has just ended, for FIGHT_LINGER_MS, and null the
 * rest of the time. Under reduced motion it is always null.
 */
export function useFightLinger(state: RunState): RunState | null {
  const [tracked, setTracked] = useState<Tracked>({ state, board: null });

  // Worked out during render, not in an effect, so the next screen never flashes up for one
  // frame before the pause.
  let current = tracked;
  if (tracked.state !== state) {
    const board = prefersReducedMotion() ? null : finalBoard(tracked.state, state);
    current = { state, board };
    setTracked(current);
  }

  useEffect(() => {
    if (!tracked.board) return undefined;
    const timer = window.setTimeout(
      () => setTracked((now) => (now.board ? { ...now, board: null } : now)),
      FIGHT_LINGER_MS,
    );
    return () => window.clearTimeout(timer);
  }, [tracked.board]);

  return current.board;
}
