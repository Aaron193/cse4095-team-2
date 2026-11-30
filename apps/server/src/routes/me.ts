// The logged-in user (TODO.md, Reference R5): GET /me (task P1-B4) and GET /me/runs, their run
// history (task P2-B5), PATCH /me to rename (task P3-B3) and change the password (task P3-B4),
// and DELETE /me to delete the account (task P3-B6).
import { Router } from 'express';
import { z } from 'zod';
import type { RunListResponse, UserResponse } from '@daily-delve/shared';
import type { AppContext } from '../context.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { endSession, requireAuth, sessionUserId, unauthenticated } from '../middleware/session.ts';
import { validateBody, validatedQuery, validateQuery } from '../middleware/validate.ts';
import { listUserRuns, toRunSummary } from '../services/runs.ts';
import { ApiError } from '../errors.ts';
import {
  deleteUser,
  endOtherSessions,
  findUserById,
  passwordMatches,
  setPassword,
  updateDisplayName,
} from '../services/users.ts';
import { displayNameField, passwordField } from './auth.ts';

/** DELETE /me (R5 DeleteMeRequest): the password, to confirm. */
const deleteMeBody = z.strictObject({
  password: z.string().min(1, 'Password is required'),
});

/**
 * PATCH /me (R5 UpdateMeRequest). At least one change. A new password needs the current one,
 * and the current one is only sent with a new one.
 */
const updateMeBody = z
  .strictObject({
    displayName: displayNameField.optional(),
    currentPassword: z.string().min(1, 'Current password is required').optional(),
    newPassword: passwordField.optional(),
  })
  .refine((body) => body.displayName !== undefined || body.newPassword !== undefined, {
    message: 'Nothing to change',
  })
  .refine((body) => body.newPassword === undefined || body.currentPassword !== undefined, {
    message: 'Send your current password to change it',
    path: ['currentPassword'],
  })
  .refine((body) => body.currentPassword === undefined || body.newPassword !== undefined, {
    message: 'Send a new password with the current one',
    path: ['newPassword'],
  });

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

  router.patch(
    '/me',
    requireAuth,
    validateBody(updateMeBody),
    asyncHandler(async (req, res) => {
      const body = req.body as z.infer<typeof updateMeBody>;
      const userId = sessionUserId(req);
      let user = await findUserById(ctx, userId);
      if (!user) {
        await endSession(req, res, ctx.config);
        throw unauthenticated();
      }
      // The password is checked before anything changes, so a wrong one changes nothing.
      if (body.newPassword !== undefined) {
        if (!(await passwordMatches(ctx, userId, body.currentPassword ?? ''))) {
          throw new ApiError(401, 'INVALID_CREDENTIALS', 'Your current password is wrong');
        }
      }
      if (body.displayName !== undefined) {
        user = (await updateDisplayName(ctx, userId, body.displayName)) ?? user;
      }
      if (body.newPassword !== undefined) {
        await setPassword(ctx, userId, body.newPassword);
        // Every other login of this account ends; this one stays.
        await endOtherSessions(ctx, userId, req.sessionID);
      }
      const response: UserResponse = { user };
      res.json(response);
    }),
  );

  router.delete(
    '/me',
    requireAuth,
    validateBody(deleteMeBody),
    asyncHandler(async (req, res) => {
      const { password } = req.body as z.infer<typeof deleteMeBody>;
      const userId = sessionUserId(req);
      if (!(await passwordMatches(ctx, userId, password))) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'Wrong password');
      }
      // The runs, every session (this one included), and the user row, in one transaction.
      await deleteUser(ctx, userId);
      await endSession(req, res, ctx.config);
      res.status(204).end();
    }),
  );

  return router;
}
