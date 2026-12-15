// Server log lines for events worth finding later (task P3-B8). Each is one JSON object on one
// line, so a host's log search (Render's, for example) can filter by `event`.

export interface RunRejectedLog {
  event: 'run_rejected';
  runId: string;
  userId: string;
  date: string;
  reason: 'ILLEGAL_ACTION' | 'RUN_INCOMPLETE' | 'RESULT_MISMATCH';
  /** The refused action's index, for ILLEGAL_ACTION. */
  atIndex?: number;
  engineVersion: string;
  actionCount: number;
}

/** A day's flavor fell back to the fixed name (task O4-B1). */
export interface FlavorFallbackLog {
  event: 'flavor_fallback';
  date: string;
  /** Why: the error message, or 'invalid answer'. */
  reason: string;
}

/** One /api request, written once its response is sent (task P4-B1). */
export interface RequestLog {
  event: 'request';
  method: string;
  /** The path without its query string. */
  path: string;
  status: number;
  ms: number;
}

export type LogEntry = RunRejectedLog | FlavorFallbackLog | RequestLog;

/** Writes one entry as a JSON line: request lines to standard output, the rest to standard error. */
export function logEvent(entry: LogEntry, time: Date): void {
  const line = JSON.stringify({ time: time.toISOString(), ...entry });
  if (entry.event === 'request') console.log(line);
  else console.warn(line);
}
