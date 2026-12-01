// /layout-check (task P3-C5): the demo screens in their most crowded state, for the layout
// test at 1280×720 and 1920×1080. `?screen=combat` is a fight with a full hand of MAX_HAND
// cards against two enemies; `?screen=map` is the dungeon. Both wear the Official badge.
// Not in the navigation, like /selfcheck (Docs/screens.md).
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { fixtureMapRun, fixtureRun } from '../game/fixtures/index.ts';
import type { Game } from '../game/useGame.ts';
import { RunScreen } from './RunScreen.tsx';

/** Ten cards: MAX_HAND. A mix of long and short names and rules text. */
const FULL_HAND = [
  'kip',
  'nix',
  'pyra',
  'halvard',
  'brother-ash',
  'bog-witch',
  'rook',
  'vex',
  'bryn',
  'sera',
];

export function LayoutCheckScreen() {
  const [params] = useSearchParams();
  const screen = params.get('screen') === 'map' ? 'map' : 'combat';
  const game = useMemo<Game>(() => {
    const state =
      screen === 'map'
        ? fixtureMapRun()
        : fixtureRun((run) => {
            run.combat!.hand = [...FULL_HAND];
            run.combat!.energy = 3;
          });
    return {
      seed: state.seed,
      state,
      actions: [],
      error: null,
      dispatch: () => {},
      restart: () => {},
    };
  }, [screen]);
  return <RunScreen game={game} run={{ date: '2026-12-07', mode: 'official' }} />;
}
