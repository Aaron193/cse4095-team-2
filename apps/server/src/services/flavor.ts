// Dungeon flavor (task O4-B1): a name and a one-line theme for each day, asked of a model when
// the day is created. The answer is checked against a strict schema, and any failure (no model
// configured, an error, a timeout, a refusal, or an answer that does not fit) gives the fixed
// fallback. Flavor is display text only: the model is told the date, never the seed, and
// nothing it returns reaches the engine.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { FALLBACK_FLAVOR } from '@daily-delve/shared';
import type { DungeonFlavor } from '@daily-delve/shared';
import { logEvent } from '../log.ts';

/** The strict check every answer must pass: exactly these two fields, short, on one line. */
export const flavorSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3)
      .max(40)
      .regex(/^[^\n\r<>]+$/),
    theme: z
      .string()
      .trim()
      .min(10)
      .max(120)
      .regex(/^[^\n\r<>]+$/),
  })
  .strict();

/** Asks for one day's flavor. Resolves to the raw, unchecked answer. */
export type FlavorSource = (date: string) => Promise<unknown>;

/** How long a day's creation waits for the model before using the fallback. */
export const FLAVOR_TIMEOUT_MS = 15_000;

function timeout(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms).unref();
  });
}

/** The day's flavor from `source`, checked; the fallback on any failure. Never throws. */
export async function makeFlavor(
  source: FlavorSource | null | undefined,
  date: string,
  now: Date,
  timeoutMs = FLAVOR_TIMEOUT_MS,
): Promise<DungeonFlavor> {
  if (!source) return { ...FALLBACK_FLAVOR };
  let reason: string;
  try {
    const answer = await Promise.race([source(date), timeout(timeoutMs)]);
    const checked = flavorSchema.safeParse(answer);
    if (checked.success) return checked.data;
    reason = 'invalid answer';
  } catch (error) {
    reason = error instanceof Error ? error.message : 'unknown error';
  }
  logEvent({ event: 'flavor_fallback', date, reason }, now);
  return { ...FALLBACK_FLAVOR };
}

/** A stored flavor column read back: the fallback when empty or no longer valid. */
export function readFlavor(stored: string | null | undefined): DungeonFlavor {
  if (!stored) return { ...FALLBACK_FLAVOR };
  try {
    const checked = flavorSchema.safeParse(JSON.parse(stored));
    return checked.success ? checked.data : { ...FALLBACK_FLAVOR };
  } catch {
    return { ...FALLBACK_FLAVOR };
  }
}

/** The shape the model is asked to answer in; flavorSchema then checks the limits. */
const answerFormat = z.object({ name: z.string(), theme: z.string() }).strict();

/** A FlavorSource backed by Claude. The client reads its credentials from the environment. */
export function claudeFlavorSource(client: Anthropic = new Anthropic()): FlavorSource {
  return async (date) => {
    const response = await client.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 2048,
      output_config: { effort: 'low', format: zodOutputFormat(answerFormat) },
      system:
        'You name the dungeon of a daily roguelike deck-building game, where players fight with ' +
        'Fire, Frost, and Poison cards. Answer with a dungeon name of at most 5 words and a ' +
        'theme line of at most 15 words, in plain text, family-friendly, with no markup.',
      messages: [{ role: 'user', content: `Name the dungeon for ${date}.` }],
    });
    if (response.stop_reason !== 'end_turn') throw new Error(`stopped: ${response.stop_reason}`);
    return response.parsed_output;
  };
}
