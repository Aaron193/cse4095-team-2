// Task O1-C1: the charms that the last action triggered, for about a second, so the charm bar
// can glow. Reads the game's history; never changes it.
import { useEffect, useRef, useState } from 'react';
import type { RunState } from '@daily-delve/shared';
import { charmTriggers } from './charmTriggers.ts';
import type { GameSnapshot } from './useGame.ts';

const GLOW_MS = 1200;

export function useCharmGlow(game: Pick<GameSnapshot, 'state' | 'actions'>): string[] {
  const previous = useRef<RunState>(game.state);
  const [glowing, setGlowing] = useState<string[]>([]);
  useEffect(() => {
    const before = previous.current;
    previous.current = game.state;
    const action = game.actions.at(-1);
    if (before === game.state || !action) return;
    const fired = charmTriggers(before, action, game.state);
    if (fired.length === 0) return;
    setGlowing(fired);
    const timer = setTimeout(() => setGlowing([]), GLOW_MS);
    return () => clearTimeout(timer);
  }, [game.state, game.actions]);
  return glowing;
}
