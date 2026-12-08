// The run flow (task P2-C3; Docs/screens.md): /play shows one game screen, chosen by
// `state.phase` alone. There is no navigation between them: an action changes the phase and
// the screen follows.
//
// Task P3-C1: every screen of a submitted-later run wears an Official or Practice badge.
import type { RunMode } from '../game/save.ts';
import { useFightLinger } from '../game/useFightLinger.ts';
import type { Game } from '../game/useGame.ts';
import { useCharmGlow } from '../game/useCharmGlow.ts';
import { CombatScreen } from './CombatScreen.tsx';
import { ForgeScreen } from './ForgeScreen.tsx';
import { MapScreen } from './MapScreen.tsx';
import { MerchantScreen } from './MerchantScreen.tsx';
import { RewardScreen } from './RewardScreen.tsx';
import { RunSummaryScreen } from './RunSummaryScreen.tsx';
import type { RunSubmission } from './RunSummaryScreen.tsx';
import { ShrineScreen } from './ShrineScreen.tsx';
import './RunScreen.css';

export interface RunScreenProps {
  game: Game;
  /** The day and mode the run is for, which the summary submits it under. Null: not submitted. */
  run?: RunSubmission | null;
}

/** The run's mode, shown for the whole run. */
export function ModeBadge({ mode }: { mode: RunMode }) {
  return (
    <p className={`run-mode run-mode--${mode}`} data-testid="run-mode">
      {mode === 'official' ? 'Official run' : 'Practice run'}
    </p>
  );
}

export function RunScreen({ game, run = null }: RunScreenProps) {
  const screen = <PhaseScreen game={game} run={run} />;
  if (run === null) return screen;
  return (
    <>
      <ModeBadge mode={run.mode} />
      {screen}
    </>
  );
}

/** The final board on show after a fight takes no clicks. */
function ignore(): void {}

function PhaseScreen({ game, run }: { game: Game; run: RunSubmission | null }) {
  const { state } = game;
  const glowing = useCharmGlow(game);
  // Task P4-C2: when a fight ends, its final board stays up a moment before the next screen.
  const finalBoard = useFightLinger(state);
  if (finalBoard) {
    return <CombatScreen game={{ ...game, state: finalBoard, error: null, dispatch: ignore }} />;
  }
  switch (state.phase) {
    case 'map':
      return (
        <MapScreen
          state={state}
          glowing={glowing}
          onMove={(dir) => game.dispatch({ type: 'move', dir })}
          onUseCard={(deckIndex, dir) => game.dispatch({ type: 'useCard', deckIndex, dir })}
        />
      );
    case 'combat':
      return <CombatScreen game={game} glowing={glowing} />;
    case 'shop':
      return <MerchantScreen state={state} glowing={glowing} onAction={game.dispatch} />;
    case 'forge':
      return <ForgeScreen state={state} onAction={game.dispatch} />;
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
