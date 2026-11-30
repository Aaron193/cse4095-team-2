// Submitting a run (tasks P2-B3 and P2-B4; TODO.md, Reference R5 "POST /runs"), as a service so
// that the route and the demo-data script (task P3-B7) go through exactly the same code. It
// throws ApiError for every refusal the route answers with.
//
// The seed comes from the database by date, never from the caller. The run is stored
// unverified, replayed, and then updated with the server's result, or with its reject reason
// (422 RUN_REJECTED, the row kept unverified).
import { ENGINE_VERSION } from '@daily-delve/shared';
import type { RunRejectedDetails, SubmitRunRequest, SubmitRunResponse } from '@daily-delve/shared';
import type { AppContext } from '../context.ts';
import { ApiError } from '../errors.ts';
import { logEvent } from '../log.ts';
import { getOrCreateDungeon } from './dungeons.ts';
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
} from './runs.ts';
import { verifyRun } from './verify.ts';

function officialAlreadySubmitted(date: string): ApiError {
  return new ApiError(
    409,
    'OFFICIAL_ALREADY_SUBMITTED',
    `You already have a verified official run for ${date}`,
  );
}

/** Submits `body` as `userId`'s run. The body must already have passed the P2-B1 schema. */
export async function submitRun(
  ctx: AppContext,
  userId: string,
  body: SubmitRunRequest,
): Promise<SubmitRunResponse> {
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

  const outcome = verifyRun({ seed: dungeon.seed, actions: body.actions, claimed: body.claimed });
  if (!outcome.verified) {
    await recordRejected(ctx, runId, outcome.reason);
    const details: RunRejectedDetails = { runId, reason: outcome.reason };
    if (outcome.atIndex !== undefined) details.atIndex = outcome.atIndex;
    // Task P3-B8: every rejection is logged. The row keeps the actions, so a determinism bug
    // can be replayed from it with `simulate` and the day's seed.
    logEvent({
      event: 'run_rejected',
      runId,
      userId,
      date: body.date,
      reason: outcome.reason,
      ...(outcome.atIndex === undefined ? {} : { atIndex: outcome.atIndex }),
      engineVersion: body.engineVersion,
      actionCount: body.actions.length,
    });
    throw new ApiError(422, 'RUN_REJECTED', `The run did not verify: ${outcome.reason}`, details);
  }

  const slot = body.official ? officialSlot(userId, body.date) : null;
  if (!(await recordVerified(ctx, runId, outcome.result, slot))) {
    // A simultaneous official submission took the slot first: this one stores nothing.
    await deleteRunRow(ctx, runId);
    throw officialAlreadySubmitted(body.date);
  }
  const run = await findRun(ctx, runId);
  if (!run) throw new Error(`Run ${runId} vanished after it was stored`);
  return { run: toRunSummary(run), rank: run.official ? await officialRank(ctx, run) : null };
}
