// Save and resume (task P2-C7; Docs/screens.md, Today and Run summary). After every action the
// run is saved to localStorage as `{ date, mode, engineVersion, seed, modifiers, actions }`. On load the
// state is rebuilt with `simulate`, never stored: the actions are the run. A save from another
// engine version or another date is discarded.
import { ENGINE_VERSION, simulate } from '@daily-delve/shared';
import type { Action } from '@daily-delve/shared';
import type { GameSnapshot } from './useGame.ts';

export const SAVE_KEY = 'dd.run.v1';

export type RunMode = 'official' | 'practice';

export interface RunSave {
  date: string;
  mode: RunMode;
  engineVersion: string;
  seed: string;
  /** The day's modifier ids (task O3-B1). */
  modifiers: string[];
  actions: Action[];
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // storage blocked (private mode, sandboxed page)
  }
}

function isSave(value: unknown): value is RunSave {
  if (value === null || typeof value !== 'object') return false;
  const save = value as Partial<RunSave>;
  return (
    typeof save.date === 'string' &&
    (save.mode === 'official' || save.mode === 'practice') &&
    typeof save.engineVersion === 'string' &&
    typeof save.seed === 'string' &&
    Array.isArray(save.modifiers) &&
    save.modifiers.every((m) => typeof m === 'string') &&
    Array.isArray(save.actions)
  );
}

/** The saved run, or null when there is none or it cannot be read. */
export function readSave(): RunSave | null {
  try {
    const raw = storage()?.getItem(SAVE_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return isSave(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeSave(save: RunSave): void {
  try {
    storage()?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // A full or blocked storage only costs the resume.
  }
}

export function clearSave(): void {
  try {
    storage()?.removeItem(SAVE_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Clears the submitted run if it is still the one in storage. */
export function clearSubmittedSave(submitted: RunSave): void {
  const saved = readSave();
  if (
    saved &&
    saved.date === submitted.date &&
    saved.mode === submitted.mode &&
    saved.engineVersion === submitted.engineVersion &&
    saved.seed === submitted.seed &&
    saved.modifiers.join() === submitted.modifiers.join() &&
    JSON.stringify(saved.actions) === JSON.stringify(submitted.actions)
  ) {
    clearSave();
  }
}

/**
 * The saved run for `date`, rebuilt with `simulate`. A save from another engine version or
 * another date, or one whose actions no longer replay, is discarded and null is returned.
 */
export function resumeSave(date: string): { save: RunSave; game: GameSnapshot } | null {
  const save = readSave();
  if (!save) return null;
  if (save.engineVersion !== ENGINE_VERSION || save.date !== date) {
    clearSave();
    return null;
  }
  let sim;
  try {
    sim = simulate(save.seed, save.actions, save.modifiers);
  } catch {
    sim = null; // a modifier this engine does not know
  }
  if (!sim?.ok) {
    clearSave();
    return null;
  }
  return { save, game: { seed: save.seed, actions: save.actions, state: sim.state, error: null } };
}

/** The UTC day of `now`, as the server counts days (R5). */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}
