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

export type LogEntry = RunRejectedLog;

/** Writes one entry as a JSON line to standard error. */
export function logEvent(entry: LogEntry, time: Date): void {
  console.warn(JSON.stringify({ time: time.toISOString(), ...entry }));
}
