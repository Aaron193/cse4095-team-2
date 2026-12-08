// Task P4-C2: whether the screens may animate. Animations only show results the engine has
// already produced; they never change or delay engine state, and they are off for players who
// ask their system for reduced motion.

/**
 * True when the player asked for reduced motion. A browser with no `matchMedia` (jsdom in
 * unit tests) counts as reduced motion too, so screens there switch at once, as they did
 * before animations existed.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
