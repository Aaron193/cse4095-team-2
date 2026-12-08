// Choosing the day's modifiers (task O3-B1). The server stores the choice with the day, and
// every player's run and every verification uses the stored list (createRun's `modifiers`).
import { MAX_MODIFIERS, MODIFIERS } from './content/modifiers.ts';
import { createRng, nextInt, shuffle } from './rng.ts';

/**
 * The modifiers for the day with `seed`, from stream `modifiers`: 0 to MAX_MODIFIERS of them,
 * each count equally likely, distinct, in a seeded order.
 */
export function dailyModifiers(seed: string): string[] {
  const rng = createRng(seed, 'modifiers');
  const count = nextInt(rng, MAX_MODIFIERS + 1);
  return shuffle(rng, Object.keys(MODIFIERS).sort()).slice(0, count);
}
