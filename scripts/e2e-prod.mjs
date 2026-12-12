// `npm run e2e:prod` (task P3-D8): a smoke test against the public deployment. It checks
// /api/health, registers a throwaway user, confirms the session with /api/me, and deletes the
// user again, so nothing is left behind. No browser and no dependencies: Node's fetch only.
//
//   npm run e2e:prod                                   # https://daily-delve.onrender.com
//   E2E_PROD_URL=https://example.onrender.com npm run e2e:prod
//
// A free Render service sleeps after 15 minutes idle, so the first request may take about a
// minute; every request here waits up to 120 seconds.
import { randomBytes } from 'node:crypto';

const base = (process.env.E2E_PROD_URL ?? 'https://daily-delve.onrender.com').replace(/\/+$/, '');
const TIMEOUT_MS = 120_000;
let cookie = '';

async function call(method, path, body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

function check(step, condition, detail) {
  if (!condition) throw new Error(`${step} failed: ${JSON.stringify(detail)}`);
  console.log(`ok  ${step}`);
}

// A throwaway account: a random name and password, never printed or reused.
const username = `smoke_${randomBytes(5).toString('hex')}`;
const password = randomBytes(12).toString('base64url');
let registered = false;

try {
  console.log(`Smoke test against ${base}`);
  const health = await call('GET', '/api/health');
  check('GET /api/health is ok', health.status === 200 && health.body?.ok === true, health);

  const register = await call('POST', '/api/auth/register', {
    username,
    password,
    displayName: 'Smoke test',
  });
  registered = register.status === 201;
  check('POST /api/auth/register makes a throwaway user', registered, register.status);

  const me = await call('GET', '/api/me');
  check(
    'GET /api/me returns that user',
    me.status === 200 && me.body?.user?.username === username,
    me.status,
  );

  const removed = await call('DELETE', '/api/me', { password });
  check('DELETE /api/me deletes it', removed.status === 204, removed.status);
  registered = false;

  const after = await call('GET', '/api/me');
  check('the session ends with the account', after.status === 401, after.status);
  console.log('e2e:prod passed');
} catch (error) {
  console.error(String(error instanceof Error ? error.message : error));
  if (registered)
    console.error(`The throwaway user ${username} may still exist; delete it by hand.`);
  process.exitCode = 1;
}
