// Today's dungeon (TODO.md, Reference R5): GET /dungeons/today (task P1-B6). No login needed;
// a logged-in caller also gets their verified official run for the day (task P2-B4).
import { Router } from 'express';
import { ENGINE_VERSION } from '@daily-delve/shared';
import type { TodayResponse } from '@daily-delve/shared';
import type { AppContext } from '../context.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { getOrCreateDungeon, utcDate } from '../services/dungeons.ts';
import { findOfficialRun, toRunSummary } from '../services/runs.ts';

export function dungeonsRouter(ctx: AppContext): Router {
  const router = Router();

  router.get(
    '/dungeons/today',
    asyncHandler(async (req, res) => {
      const dungeon = await getOrCreateDungeon(ctx, utcDate(ctx.now()));
      const { userId } = req.session;
      const official =
        typeof userId === 'string' ? await findOfficialRun(ctx, userId, dungeon.date) : null;
      const body: TodayResponse = {
        date: dungeon.date,
        seed: dungeon.seed,
        engineVersion: ENGINE_VERSION,
        modifiers: dungeon.modifiers,
        flavor: dungeon.flavor,
        officialRun: official ? toRunSummary(official) : null,
      };
      res.json(body);
    }),
  );

  return router;
}
