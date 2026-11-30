// The app for the end-to-end tests (task P2-D1): the real server serving the built client
// (apps/client/dist) and the API on one port, as in production, on a fresh SQLite file in a
// temporary folder that is deleted when the process exits. Started by playwright.config.ts.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from '../apps/server/src/app.ts';
import { findClientBuild } from '../apps/server/src/client.ts';
import { createDb, runMigrations } from '../apps/server/src/db/knex.ts';

const port = Number(process.env.E2E_PORT ?? 4310);

const clientDir = findClientBuild();
if (!clientDir) {
  console.error('No client build in apps/client/dist. Run `npm run build` first.');
  process.exit(1);
}

const folder = mkdtempSync(path.join(tmpdir(), 'daily-delve-e2e-'));
const db = createDb({ sqliteFile: path.join(folder, 'e2e.sqlite3') });
await runMigrations(db);

const removeFolder = () => {
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // A file still held open on Windows: the OS cleans the temp folder later.
  }
};
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void db.destroy().finally(() => {
      removeFolder();
      process.exit(0);
    });
  });
}

const app = createApp({
  db,
  now: () => new Date(),
  // Development settings: plain HTTP on localhost, so the session cookie is not Secure. The
  // auth rate limit is raised so three browsers registering in parallel never meet it.
  config: { authRateLimit: 1000 },
  clientDir,
});
app.listen(port, () => {
  console.log(`End-to-end app on http://localhost:${port} (database in ${folder})`);
});
