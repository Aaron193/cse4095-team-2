// Builds the Express app. Everything the app depends on is passed in, so tests can
// supply an in-memory database, a fixed clock, and their own configuration
// (TODO.md, Reference R1 and R5).
import express from 'express';
import type { Express } from 'express';
import type { Knex } from 'knex';
import { clientRouter } from './client.ts';
import { resolveConfig } from './config.ts';
import type { AppConfig } from './config.ts';
import type { AppContext } from './context.ts';
import type { FlavorSource } from './services/flavor.ts';
import { errorHandler, notFoundHandler } from './middleware/errors.ts';
import { requestLog } from './middleware/requestLog.ts';
import { authRateLimit, jsonBody, securityHeaders } from './middleware/security.ts';
import { sessionMiddleware } from './middleware/session.ts';
import { authRouter } from './routes/auth.ts';
import { dungeonsRouter } from './routes/dungeons.ts';
import { healthRouter } from './routes/health.ts';
import { leaderboardRouter } from './routes/leaderboard.ts';
import { meRouter } from './routes/me.ts';
import { runsRouter } from './routes/runs.ts';

export interface AppDeps {
  /** A migrated database: see src/db/knex.ts. */
  db: Knex;
  /** The only way server code reads the time (R5, "The clock"). */
  now: () => Date;
  /** Missing fields fall back to the development defaults in src/config.ts. */
  config?: Partial<AppConfig>;
  /** Where each new day's flavor comes from (task O4-B1). Left out: the fixed fallback. */
  flavor?: FlavorSource | null;
  /** Log one line per /api request (task P4-B1). On in src/index.ts; off in tests. */
  logRequests?: boolean;
  /**
   * A client build (apps/client/dist) to serve at every non-/api path, as in production.
   * Left out in development, where Vite serves the client, and in API tests.
   */
  clientDir?: string | undefined;
}

export function createApp(deps: AppDeps): Express {
  const ctx: AppContext = {
    db: deps.db,
    now: deps.now,
    config: resolveConfig(deps.config),
    flavor: deps.flavor ?? null,
  };

  const app = express();
  app.disable('x-powered-by');
  // In production the app runs behind the host's proxy. Trusting its X-Forwarded-* headers
  // makes req.secure true over HTTPS, which the Secure session cookie needs.
  if (ctx.config.production) app.set('trust proxy', 1);
  // Headers first, so every response carries them, errors included. The rate limit comes
  // before the body is parsed and the session is read, so a refused request costs neither.
  app.use(securityHeaders(ctx.config.production));
  if (deps.logRequests) app.use('/api', requestLog(ctx.now));
  app.use('/api/auth', authRateLimit(ctx.config.authRateLimit));
  app.use(jsonBody());
  app.use('/api', sessionMiddleware(ctx));

  app.use('/api', healthRouter());
  app.use('/api', authRouter(ctx));
  app.use('/api', meRouter(ctx));
  app.use('/api', dungeonsRouter(ctx));
  app.use('/api', runsRouter(ctx));
  app.use('/api', leaderboardRouter(ctx));

  // Anything else under /api is unknown. Every other path belongs to the client.
  app.use('/api', notFoundHandler);
  if (deps.clientDir) app.use(clientRouter(deps.clientDir));
  app.use(errorHandler);
  return app;
}
