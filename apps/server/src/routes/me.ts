// The logged-in user (TODO.md, Reference R5): GET /me (task P1-B4) and GET /me/runs, their run
// history (task P2-B5).
import { Router } from 'express';
import { z } from 'zod';
import type { RunListResponse, UserResponse } from '@daily-delve/shared';
import type { AppContext } from '../context.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { endSession, requireAuth, sessionUserId, unauthenticated } from '../middleware/session.ts';
import { validatedQuery, validateQuery } from '../middleware/validate.ts';
import { listUserRuns, toRunSummary } from '../services/runs.ts';
import { findUserById } from '../services/users.ts';

/** The most runs one page may hold. */
export const MAX_PAGE_SIZE = 100;

const wholeNumber = (min: number, max: number) =>
  z.coerce
    .number()
    .int('Must be a whole number')
    .min(min, `Must be at least ${min}`)
    .max(max, `Must be at most ${max}`);

const runsQuery = z.object({
  limit: wholeNumber(1, MAX_PAGE_SIZE).default(20),
  offset: wholeNumber(0, Number.MAX_SAFE_INTEGER).default(0),
});

export function meRouter(ctx: AppContext): Router {
  const router = Router();

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = await findUserById(ctx, sessionUserId(req));
      if (!user) {
        // The account no longer exists, so neither should its session.
        await endSession(req, res, ctx.config);
        throw unauthenticated();
      }
      const body: UserResponse = { user };
      res.json(body);
    }),
  );

  router.get(
    '/me/runs',
    requireAuth,
    validateQuery(runsQuery),
    asyncHandler(async (req, res) => {
      const { limit, offset } = validatedQuery<z.infer<typeof runsQuery>>(res);
      const page = await listUserRuns(ctx, sessionUserId(req), limit, offset);
      const body: RunListResponse = { runs: page.runs.map(toRunSummary), total: page.total };
      res.json(body);
    }),
  );

  return router;
}
