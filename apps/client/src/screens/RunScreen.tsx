// The run flow (task P2-C3; Docs/screens.md): /play shows one game screen, chosen by
// `state.phase` alone. There is no navigation between them: an action changes the phase and
// the screen follows.
import type { Game } from '../game/useGame.ts';
import { CombatScreen } from './CombatScreen.tsx';
import { MapScreen } from './MapScreen.tsx';
import { RewardScreen } from './RewardScreen.tsx';
import { RunSummaryScreen } from './RunSummaryScreen.tsx';
import type { RunSubmission } from './RunSummaryScreen.tsx';
import { ShrineScreen } from './ShrineScreen.tsx';

export interface RunScreenProps {
  game: Game;
  /** The day and mode the run is for, which the summary submits it under. Null: not submitted. */
  run?: RunSubmission | null;
}

export function RunScreen({ game, run = null }: RunScreenProps) {
  const { state } = game;
  switch (state.phase) {
    case 'map':
      return <MapScreen state={state} onMove={(dir) => game.dispatch({ type: 'move', dir })} />;
    case 'combat':
      return <CombatScreen game={game} />;
    case 'reward':
      return (
        <RewardScreen
          state={state}
          onPick={(choice) => game.dispatch({ type: 'pickReward', choice })}
        />
      );
    case 'shrine':
      return (
        <ShrineScreen
          state={state}
          onChoose={(choice) => game.dispatch({ type: 'shrine', ...choice })}
        />
      );
    case 'ended':
      return <RunSummaryScreen state={state} actions={game.actions} run={run} />;
  }
}
