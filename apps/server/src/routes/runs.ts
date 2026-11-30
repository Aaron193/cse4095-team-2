// Runs (TODO.md, Reference R5): the POST /runs body schema (task P2-B1) and the route that
// submits and verifies a run (task P2-B3), one official run per user per day (task P2-B4), and
// DELETE /runs/:id (task P3-B5).
import { Router } from 'express';
import { z } from 'zod';
import { ENGINE_VERSION } from '@daily-delve/shared';
import type { RunRejectedDetails, SubmitRunRequest, SubmitRunResponse } from '@daily-delve/shared';
import type { AppContext } from '../context.ts';
import { ApiError } from '../errors.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { requireAuth, sessionUserId } from '../middleware/session.ts';
import { validateBody } from '../middleware/validate.ts';
import { getOrCreateDungeon } from '../services/dungeons.ts';
import {
  deleteRunRow,
  findOfficialRun,
  findRun,
  insertRun,
  officialRank,
  officialSlot,
  openDates,
  recordRejected,
  recordVerified,
  toRunSummary,
} from '../services/runs.ts';
import { verifyRun } from '../services/verify.ts';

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

function officialAlreadySubmitted(date: string): ApiError {
  return new ApiError(
    409,
    'OFFICIAL_ALREADY_SUBMITTED',
    `You already have a verified official run for ${date}`,
  );
}

export function runsRouter(ctx: AppContext): Router {
  const router = Router();

  /**
   * POST /runs: the seed comes from the database by date, never from the client. The run is
   * stored unverified, replayed, and then updated with the server's result, or with its reject
   * reason (422 RUN_REJECTED, the row kept unverified).
   */
  router.post(
    '/runs',
    requireAuth,
    validateBody(submitRunBody),
    asyncHandler(async (req, res) => {
      const body = req.body as SubmitRunBody;
      if (body.engineVersion !== ENGINE_VERSION) {
        throw new ApiError(
          409,
          'ENGINE_VERSION_MISMATCH',
          `This server runs engine ${ENGINE_VERSION}; reload to get it`,
          { engineVersion: ENGINE_VERSION },
        );
      }
      if (!openDates(ctx.now()).includes(body.date)) {
        throw new ApiError(409, 'DATE_CLOSED', `Runs for ${body.date} are closed`);
      }

      const userId = sessionUserId(req);
      // R5: one verified official run per user per date. A second one stores nothing.
      if (body.official && (await findOfficialRun(ctx, userId, body.date))) {
        throw officialAlreadySubmitted(body.date);
      }

      const dungeon = await getOrCreateDungeon(ctx, body.date);
      const runId = await insertRun(ctx, {
        userId,
        date: body.date,
        official: body.official,
        engineVersion: body.engineVersion,
        actions: body.actions,
      });

      const outcome = verifyRun({
        seed: dungeon.seed,
        actions: body.actions,
        claimed: body.claimed,
      });
      if (!outcome.verified) {
        await recordRejected(ctx, runId, outcome.reason);
        const details: RunRejectedDetails = { runId, reason: outcome.reason };
        if (outcome.atIndex !== undefined) details.atIndex = outcome.atIndex;
        throw new ApiError(
          422,
          'RUN_REJECTED',
          `The run did not verify: ${outcome.reason}`,
          details,
        );
      }

      const slot = body.official ? officialSlot(userId, body.date) : null;
      if (!(await recordVerified(ctx, runId, outcome.result, slot))) {
        // A simultaneous official submission took the slot first: this one stores nothing.
        await deleteRunRow(ctx, runId);
        throw officialAlreadySubmitted(body.date);
      }
      const run = await findRun(ctx, runId);
      if (!run) throw new Error(`Run ${runId} vanished after it was stored`);
      const response: SubmitRunResponse = {
        run: toRunSummary(run),
        rank: run.official ? await officialRank(ctx, run) : null,
      };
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
      const run = await findRun(ctx, id);
      if (!run || run.userId !== sessionUserId(req)) {
        throw new ApiError(404, 'NOT_FOUND', 'No such run');
      }
      if (run.official && run.verified) {
        throw new ApiError(
          409,
          'CANNOT_DELETE_OFFICIAL',
          'A verified official run is on the leaderboard and cannot be deleted',
        );
      }
      await deleteRunRow(ctx, id);
      res.status(204).end();
    }),
  );

  return router;
}
