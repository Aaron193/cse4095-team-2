// /play (task P2-C3): today's run, on the seed the Today screen started it with. The screen
// inside is chosen by RunScreen from `state.phase`.
//
// Save and resume (task P2-C7): on the real engine every action is saved to localStorage
// (`dd.run.v1`), and opening /play again (a reload, or coming back later the same day) rebuilds
// the run from that save with `simulate`. A save from another engine version or date is
// discarded.
import { Component, Fragment, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ENGINE_VERSION } from '@daily-delve/shared';
import { useLocation } from 'react-router';
import { Button } from '../components/ui/Button.tsx';
import { ButtonLink } from '../components/ui/ButtonLink.tsx';
import { resumeSave, utcDay, writeSave } from '../game/save.ts';
import type { RunMode } from '../game/save.ts';
import { RUN_ENGINE, useGame } from '../game/useGame.ts';
import type { GameEngine, GameSnapshot } from '../game/useGame.ts';
import { ROUTES } from '../routes.ts';
import { RunScreen } from './RunScreen.tsx';

/** What the Today screen passes in the router's location state when it starts a run. */
export interface PlayLocationState {
  seed: string;
  date: string;
  mode: RunMode;
  /** The day's modifier ids (task O3-B1). Read as none when missing. */
  modifiers?: string[];
}

/** The run's seed from the router's location state, if it has one. */
export function seedFromLocation(state: unknown): string | null {
  if (state === null || typeof state !== 'object') return null;
  const seed = (state as Partial<PlayLocationState>).seed;
  return typeof seed === 'string' && seed !== '' ? seed : null;
}

/** The whole run from the router's location state, when it has a seed, a date, and a mode. */
export function runFromLocation(state: unknown): PlayLocationState | null {
  const seed = seedFromLocation(state);
  if (seed === null) return null;
  const { date, mode, modifiers } = state as Partial<PlayLocationState>;
  if (typeof date !== 'string' || (mode !== 'official' && mode !== 'practice')) return null;
  const list = Array.isArray(modifiers) ? modifiers.filter((m) => typeof m === 'string') : [];
  return { seed, date, mode, modifiers: list };
}

/** The run /play plays: its seed, date, and mode, and where it starts when resumed. */
export interface PlayRun {
  seed: string;
  /** Null for a run started without a date (tests); such a run is never saved or submitted. */
  date: string | null;
  mode: RunMode;
  /** The day's modifier ids (task O3-B1). */
  modifiers: string[];
  resumed: GameSnapshot | null;
}

type GivenRun = { seed: string; date: string | null; mode: RunMode; modifiers?: string[] };

/**
 * Chooses the run: the one the Today screen started, resumed from the save when the save is
 * for that same run; or, when /play was opened on its own, the saved run for today.
 */
export function chooseRun(given: GivenRun | null, today: string, saving: boolean): PlayRun | null {
  if (given && (given.date === null || given.date === today)) {
    const run = { ...given, modifiers: given.modifiers ?? [] };
    if (!saving || given.date === null) return { ...run, resumed: null };
    const saved = resumeSave(today);
    const same =
      saved &&
      saved.save.seed === run.seed &&
      saved.save.mode === run.mode &&
      saved.save.modifiers.join() === run.modifiers.join();
    return { ...run, resumed: same ? saved.game : null };
  }
  if (!saving) return null;
  const saved = resumeSave(today);
  if (!saved) return null;
  const { seed, date, mode, modifiers } = saved.save;
  return { seed, date, mode, modifiers, resumed: saved.game };
}

function Run({ run, engine, saving }: { run: PlayRun; engine: GameEngine; saving: boolean }) {
  const game = useGame(run.seed, engine, run.resumed ?? undefined, run.modifiers);
  const { actions, seed } = game;

  // Save after every action. The summary screen clears the save once the run is submitted.
  useEffect(() => {
    if (!saving || run.date === null || actions.length === 0) return;
    writeSave({
      date: run.date,
      mode: run.mode,
      engineVersion: ENGINE_VERSION,
      seed,
      modifiers: run.modifiers,
      actions: [...actions],
    });
  }, [saving, run.date, run.mode, run.modifiers, seed, actions]);

  return (
    <RunScreen game={game} run={run.date === null ? null : { date: run.date, mode: run.mode }} />
  );
}

/**
 * Shows a message instead of a blank page when the dungeon cannot be built or the engine
 * throws (task P3-C4), with a Retry that builds the run again.
 */
class RunErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean; attempt: number }
> {
  override state = { failed: false, attempt: 0 };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  private retry = () => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }));

  override render() {
    if (!this.state.failed) {
      return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
    }
    return (
      <section className="placeholder">
        <h1>The dungeon is not ready</h1>
        <p role="alert">This run could not be started.</p>
        <p>
          <Button variant="primary" onClick={this.retry}>
            Retry
          </Button>
        </p>
        <ButtonLink to={ROUTES.home} variant="secondary">
          Back to Today
        </ButtonLink>
      </section>
    );
  }
}

export interface PlayScreenProps {
  /** The run's seed. Read from the router's location state when left out. */
  seed?: string;
  /** The run's date and mode, with `seed`. Read from the location state when left out. */
  date?: string;
  mode?: RunMode;
  /** The engine to play on: the real one unless a test passes another. */
  engine?: GameEngine;
  /** The clock, for which day a save must belong to. */
  now?: () => Date;
}

export function PlayScreen({
  seed,
  date,
  mode,
  engine = RUN_ENGINE,
  now = () => new Date(),
}: PlayScreenProps) {
  const location = useLocation();
  // Only runs on the real engine are saved: a test's fake engine must not touch the save.
  const saving = engine === RUN_ENGINE;
  const [run] = useState(() => {
    const fromLocation = runFromLocation(location.state);
    const locationSeed = seedFromLocation(location.state);
    let given: GivenRun | null = null;
    if (seed !== undefined) given = { seed, date: date ?? null, mode: mode ?? 'practice' };
    else if (fromLocation) given = fromLocation;
    else if (locationSeed !== null) given = { seed: locationSeed, date: null, mode: 'practice' };
    return chooseRun(given, utcDay(now()), saving);
  });

  if (run === null) {
    return (
      <section className="placeholder">
        <h1>No run in progress</h1>
        <p>Start today's dungeon from the Today screen.</p>
        <p>
          <ButtonLink to={ROUTES.home} variant="primary">
            Go to Today
          </ButtonLink>
        </p>
        <ButtonLink to={ROUTES.testFight} variant="ghost" size="sm">
          Play the test fight
        </ButtonLink>
      </section>
    );
  }
  return (
    <RunErrorBoundary>
      <Run run={run} engine={engine} saving={saving} />
    </RunErrorBoundary>
  );
}
