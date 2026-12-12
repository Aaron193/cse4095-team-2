// Request logging (task P4-B1): one JSON line per /api request once its response is sent, with
// the method, path, status, and time taken, so a host's log search (Render's) can filter them.
// The path is logged without its query string, and no body, cookie, or header is ever logged.
import type { RequestHandler } from 'express';
import { logEvent } from '../log.ts';

export function requestLog(now: () => Date): RequestHandler {
  return (req, res, next) => {
    const started = performance.now();
    res.on('finish', () => {
      logEvent(
        {
          event: 'request',
          method: req.method,
          path: req.originalUrl.split('?')[0] ?? req.originalUrl,
          status: res.statusCode,
          ms: Math.round(performance.now() - started),
        },
        now(),
      );
    });
    next();
  };
}
