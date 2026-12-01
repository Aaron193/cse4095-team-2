// "A run was just submitted" (task P3-D1), so a leaderboard that is open, in this tab or
// another, refreshes itself without a reload. Same tab: a window event. Other tabs: a
// BroadcastChannel where the browser has one.
const EVENT = 'dd:run-submitted';
const CHANNEL = 'dd-runs';

function channel(): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  } catch {
    return null;
  }
}

/** Tells every open leaderboard that a run was submitted. */
export function announceRunSubmitted(): void {
  window.dispatchEvent(new Event(EVENT));
  const other = channel();
  if (other) {
    other.postMessage(EVENT);
    other.close();
  }
}

/** Calls `listener` after each submitted run. Returns the unsubscribe function. */
export function onRunSubmitted(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  const other = channel();
  if (other) other.onmessage = () => listener();
  return () => {
    window.removeEventListener(EVENT, listener);
    other?.close();
  };
}
