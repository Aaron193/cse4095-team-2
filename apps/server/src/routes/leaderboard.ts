// The leaderboard (TODO.md, Reference R5): GET /leaderboard (task P3-B1). No login needed; a
// logged-in caller also gets their own entry as `me`.
import { Router } from 'express';
import { z } from 'zod';
import type { LeaderboardResponse } from '@daily-delve/shared';
import type { AppContext } from '../context.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { validatedQuery, validateQuery } from '../middleware/validate.ts';
import { utcDate } from '../services/dungeons.ts';
import { getLeaderboard } from '../services/leaderboard.ts';
import { dateField } from './runs.ts';

/** The most entries one page may hold (R5: `limit` up to 100). */
export const MAX_LEADERBOARD_PAGE = 100;

const wholeNumber = (min: number, max: number) =>
  z.coerce
    .number()
    .int('Must be a whole number')
    .min(min, `Must be at least ${min}`)
    .max(max, `Must be at most ${max}`);

const leaderboardQuery = z.object({
  date: dateField.optional(),
  limit: wholeNumber(1, MAX_LEADERBOARD_PAGE).default(50),
  offset: wholeNumber(0, Number.MAX_SAFE_INTEGER).default(0),
});

export function leaderboardRouter(ctx: AppContext): Router {
  const router = Router();

  router.get(
    '/leaderboard',
    validateQuery(leaderboardQuery),
    asyncHandler(async (req, res) => {
      const query = validatedQuery<z.infer<typeof leaderboardQuery>>(res);
      const date = query.date ?? utcDate(ctx.now());
      const { userId } = req.session;
      const body: LeaderboardResponse = await getLeaderboard(
        ctx,
        date,
        query.limit,
        query.offset,
        typeof userId === 'string' ? userId : null,
      );
      res.json(body);
    }),
  );

  return router;
}
