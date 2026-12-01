// Runs (TODO.md, Reference R5). The POST /runs body schema (task P2-B1). The route itself
// is task P2-B3.
import { z } from 'zod';
import type { SubmitRunRequest } from '@daily-delve/shared';

/**
 * R3/R4 balance constant `MAX_ACTIONS`. `@daily-delve/shared` does not export the balance
 * constants (R4), so it is repeated here; keep it equal to `content/balance.ts`.
 */
export const MAX_ACTIONS = 2000;

/** An integer from 0 up, for hand, offer, deck, and enemy indexes. */
const index = z.number().int('Must be an integer').min(0, 'Must not be negative');

/** A count from a run result: an integer from 0 up. */
const count = z.number().int('Must be an integer').min(0, 'Must not be negative');

// One schema per R4 action shape. Every object is strict, so unknown keys are refused.
const moveAction = z.strictObject({
  type: z.literal('move'),
  dir: z.enum(['N', 'E', 'S', 'W']),
});

const playCardAction = z.strictObject({
  type: z.literal('playCard'),
  handIndex: index,
  target: index.optional(),
});

const endTurnAction = z.strictObject({
  type: z.literal('endTurn'),
});

const pickRewardAction = z.strictObject({
  type: z.literal('pickReward'),
  choice: index.nullable(),
});

const shrineAction = z.discriminatedUnion('choice', [
  z.strictObject({ type: z.literal('shrine'), choice: z.literal('heal') }),
  z.strictObject({ type: z.literal('shrine'), choice: z.literal('remove'), deckIndex: index }),
]);

export const actionSchema = z.discriminatedUnion('type', [
  moveAction,
  playCardAction,
  endTurnAction,
  pickRewardAction,
  shrineAction,
]);

export const runResultSchema = z.strictObject({
  outcome: z.enum(['won', 'lost']),
  nodesCleared: count,
  score: count,
  turns: count,
});

/** A UTC day, `YYYY-MM-DD`, that exists on the calendar. */
export const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine(
    (value) => {
      const time = Date.parse(`${value}T00:00:00Z`);
      return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
    },
    { message: 'Date must be a real calendar day' },
  );

/**
 * The body of POST /api/runs (R5 `SubmitRunRequest`). The date rule, the engine version
 * check, and verification happen in the route (task P2-B3), not here.
 */
export const submitRunBody = z.strictObject({
  date: dateField,
  official: z.boolean(),
  engineVersion: z.string().min(1, 'Engine version is required'),
  actions: z.array(actionSchema).max(MAX_ACTIONS, `At most ${MAX_ACTIONS} actions`),
  claimed: runResultSchema,
}) satisfies z.ZodType<SubmitRunRequest>;

export type SubmitRunBody = z.infer<typeof submitRunBody>;
