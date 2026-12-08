// Runs (TODO.md, Reference R5): the POST /runs body schema (task P2-B1) and the route that
// submits and verifies a run (task P2-B3), one official run per user per day (task P2-B4), and
// DELETE /runs/:id (task P3-B5).
import { Router } from 'express';
import { z } from 'zod';
import type { SubmitRunRequest } from '@daily-delve/shared';
import type { AppContext } from '../context.ts';
import { ApiError } from '../errors.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { requireAuth, sessionUserId } from '../middleware/session.ts';
import { validateBody } from '../middleware/validate.ts';
import { deleteOwnedRun, findRun } from '../services/runs.ts';
import { submitRun } from '../services/submit.ts';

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

// The merchant (task O1-B1): `index` is the item's place in the stock.
const buyCardAction = z.strictObject({ type: z.literal('buyCard'), index });
const buyCharmAction = z.strictObject({ type: z.literal('buyCharm'), index });
const rerollShopAction = z.strictObject({ type: z.literal('rerollShop') });
const leaveShopAction = z.strictObject({ type: z.literal('leaveShop') });

// The forge (task O2-B1): two deck indexes.
const fuseAction = z.strictObject({ type: z.literal('fuse'), first: index, second: index });
const leaveForgeAction = z.strictObject({ type: z.literal('leaveForge') });

// Field cards on the map (task O6-A1): a deck index and a direction.
const useCardAction = z.strictObject({
  type: z.literal('useCard'),
  deckIndex: index,
  dir: z.enum(['N', 'E', 'S', 'W']),
});

export const actionSchema = z.discriminatedUnion('type', [
  moveAction,
  playCardAction,
  endTurnAction,
  pickRewardAction,
  shrineAction,
  buyCardAction,
  buyCharmAction,
  rerollShopAction,
  leaveShopAction,
  fuseAction,
  leaveForgeAction,
  useCardAction,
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

export function runsRouter(ctx: AppContext): Router {
  const router = Router();

  /** POST /runs: services/submit.ts does the work, as for the demo-data script. */
  router.post(
    '/runs',
    requireAuth,
    validateBody(submitRunBody),
    asyncHandler(async (req, res) => {
      const response = await submitRun(ctx, sessionUserId(req), req.body as SubmitRunBody);
      res.status(201).json(response);
    }),
  );

  /**
   * DELETE /runs/:id (R5, Deleting a run): the caller's own run only; any other id is 404, so
   * nobody learns which ids exist. A verified official run is the day's leaderboard entry and
   * cannot be deleted (409 CANNOT_DELETE_OFFICIAL).
   */
  router.delete(
    '/runs/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const userId = sessionUserId(req);
      if (await deleteOwnedRun(ctx, id, userId)) {
        res.status(204).end();
        return;
      }
      const run = await findRun(ctx, id);
      if (run?.userId === userId && run.official && run.verified) {
        throw new ApiError(
          409,
          'CANNOT_DELETE_OFFICIAL',
          'A verified official run is on the leaderboard and cannot be deleted',
        );
      }
      throw new ApiError(404, 'NOT_FOUND', 'No such run');
    }),
  );

  return router;
}
