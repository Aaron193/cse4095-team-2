# Daily Delve API

The REST API the client uses (task P4-B3). TODO.md, Reference R5, is the contract; the types
below are the ones in [`packages/shared/src/api/types.ts`](../packages/shared/src/api/types.ts),
which the server and the client both import.

- Base path `/api`. JSON in and out. Request bodies are at most 100 KB.
- The session is a cookie, `dd.sid`. The `curl` examples keep it in `cookies.txt` (`-c` saves it,
  `-b` sends it).
- Days are UTC dates (`"2026-12-12"`); times are ISO 8601 UTC strings.
- Every example was run against a local server; the responses shown are real ones, with ids
  shortened.

```bash
BASE=http://localhost:3000/api       # npm run dev, or npm run build && npm start
# BASE=https://daily-delve.onrender.com/api
```

## Errors

Every error, from every route, has one shape:

```ts
interface ApiError {
  error: { code: ErrorCode; message: string; details?: unknown };
}

type ErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'NOT_FOUND'
  | 'USERNAME_TAKEN'
  | 'ENGINE_VERSION_MISMATCH'
  | 'DATE_CLOSED'
  | 'OFFICIAL_ALREADY_SUBMITTED'
  | 'CANNOT_DELETE_OFFICIAL'
  | 'RUN_REJECTED'
  | 'RATE_LIMITED'
  | 'INTERNAL';
```

A `VALIDATION` error names each bad field in `details`. An unexpected failure is always the plain
`{ "error": { "code": "INTERNAL", "message": "Internal server error" } }`, with no stack trace
(`apps/server/test/error-sweep.test.ts` checks every route).

## Endpoints

| Method and path                             | Login | Body               | Success                   | Errors                                                                                                           |
| ------------------------------------------- | ----- | ------------------ | ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| [`GET /health`](#get-health)                | no    | none               | 200 `Health`              | none                                                                                                             |
| [`POST /auth/register`](#post-authregister) | no    | `RegisterRequest`  | 201 `{ user }`            | 400 `VALIDATION`, 409 `USERNAME_TAKEN`, 429 `RATE_LIMITED`                                                       |
| [`POST /auth/login`](#post-authlogin)       | no    | `LoginRequest`     | 200 `{ user }`            | 400, 401 `INVALID_CREDENTIALS`, 429                                                                              |
| [`POST /auth/logout`](#post-authlogout)     | yes   | none               | 204                       | 401 `UNAUTHENTICATED`                                                                                            |
| [`GET /me`](#get-me)                        | yes   | none               | 200 `{ user }`            | 401                                                                                                              |
| [`PATCH /me`](#patch-me)                    | yes   | `UpdateMeRequest`  | 200 `{ user }`            | 400, 401, 401 `INVALID_CREDENTIALS`                                                                              |
| [`DELETE /me`](#delete-me)                  | yes   | `DeleteMeRequest`  | 204                       | 401, 401 `INVALID_CREDENTIALS`                                                                                   |
| [`GET /dungeons/today`](#get-dungeonstoday) | no    | none               | 200 `TodayResponse`       | none                                                                                                             |
| [`POST /runs`](#post-runs)                  | yes   | `SubmitRunRequest` | 201 `SubmitRunResponse`   | 400, 401, 409 `ENGINE_VERSION_MISMATCH`, 409 `DATE_CLOSED`, 409 `OFFICIAL_ALREADY_SUBMITTED`, 422 `RUN_REJECTED` |
| [`GET /me/runs`](#get-meruns)               | yes   | none               | 200 `RunListResponse`     | 400, 401                                                                                                         |
| [`DELETE /runs/:id`](#delete-runsid)        | yes   | none               | 204                       | 401, 404 `NOT_FOUND`, 409 `CANNOT_DELETE_OFFICIAL`                                                               |
| [`GET /leaderboard`](#get-leaderboard)      | no    | none               | 200 `LeaderboardResponse` | 400                                                                                                              |

The login and register routes are rate limited per client (429 `RATE_LIMITED`).

### `GET /health`

The server is up, which engine it runs, and five numbers from the shared random generator (the
determinism self-check compares them with the browser's).

```ts
interface Health {
  ok: true;
  engineVersion: string;
  rngCheck: number[];
}
```

```bash
curl -s $BASE/health
# {"ok":true,"engineVersion":"1.9.0","rngCheck":[444,394,59,197,499]}
```

### `POST /auth/register`

Makes an account and logs it in. Username 3 to 20 characters from letters, digits, and `_`
(unique without regard to case); password 8 to 72 characters; display name 1 to 24 characters,
the username when left out.

```ts
interface RegisterRequest {
  username: string;
  password: string;
  displayName?: string;
}
interface User {
  id: string;
  username: string;
  displayName: string;
  joinedAt: string;
}
```

```bash
curl -s -c cookies.txt -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"username":"delver_01","password":"correct-horse","displayName":"Delver"}'
# {"user":{"id":"9c336681-…","username":"delver_01","displayName":"Delver","joinedAt":"2026-12-12T18:36:23.204Z"}}
```

### `POST /auth/login`

```ts
interface LoginRequest {
  username: string;
  password: string;
}
```

```bash
curl -s -c cookies.txt -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"delver_01","password":"correct-horse"}'
# {"user":{"id":"9c336681-…","username":"delver_01","displayName":"Delver","joinedAt":"…"}}
```

A wrong username or password is the same 401 `INVALID_CREDENTIALS`, so nobody learns which
usernames exist.

### `POST /auth/logout`

Ends the session.

```bash
curl -s -b cookies.txt -X POST $BASE/auth/logout -w '%{http_code}\n'
# 204
```

### `GET /me`

The logged-in user.

```bash
curl -s -b cookies.txt $BASE/me
# {"user":{"id":"9c336681-…","username":"delver_01","displayName":"Delver","joinedAt":"…"}}
```

### `PATCH /me`

Changes the display name, the password, or both. A new password needs the current one, and
ends every other session of the user.

```ts
interface UpdateMeRequest {
  displayName?: string;
  currentPassword?: string;
  newPassword?: string;
}
```

```bash
curl -s -b cookies.txt -X PATCH $BASE/me -H 'Content-Type: application/json' \
  -d '{"displayName":"The Delver"}'
# {"user":{"id":"9c336681-…","username":"delver_01","displayName":"The Delver","joinedAt":"…"}}
```

### `DELETE /me`

Deletes the account and its runs, after checking the password.

```ts
interface DeleteMeRequest {
  password: string;
}
```

```bash
curl -s -b cookies.txt -X DELETE $BASE/me -H 'Content-Type: application/json' \
  -d '{"password":"correct-horse"}' -w '%{http_code}\n'
# 204
```

### `GET /dungeons/today`

Today's dungeon: the seed every player shares, the day's modifiers and flavor text, and, when
logged in, the caller's official run once it is submitted.

```ts
interface TodayResponse {
  date: string;
  seed: string;
  engineVersion: string;
  modifiers: string[];
  flavor: DungeonFlavor;
  officialRun: RunSummary | null;
}
interface DungeonFlavor {
  name: string;
  theme: string;
}
```

```bash
curl -s -b cookies.txt $BASE/dungeons/today
# {"date":"2026-12-12","seed":"2ae78fe73db801be","engineVersion":"1.9.0","modifiers":["hot-and-cold"],
#  "flavor":{"name":"The Daily Delve","theme":"Every dawn the stair winds down somewhere new."},"officialRun":null}
```

### `POST /runs`

Submits a finished run: the day, whether it is the official attempt, and every action taken.
The server never trusts the browser's result. It replays the actions through the shared engine
on the day's stored seed and modifiers, and stores its own numbers.

```ts
interface SubmitRunRequest {
  date: string;
  official: boolean;
  engineVersion: string;
  actions: Action[]; // at most 2,000
  claimed: RunResult; // what the browser computed
}
interface SubmitRunResponse {
  run: RunSummary;
  rank: number | null;
} // rank for official runs
interface RunSummary {
  id: string;
  date: string;
  official: boolean;
  verified: boolean;
  rejectReason: string | null;
  outcome: 'won' | 'lost' | null; // null when rejected
  nodesCleared: number;
  score: number;
  turns: number;
  submittedAt: string;
}
```

The browser builds this body as the game is played. To try the endpoint without playing,
`bot:run` has the greedy bot play today's dungeon and prints the body:

```bash
npm run -s bot:run -w packages/shared -- $BASE > run.json
curl -s -b cookies.txt -X POST $BASE/runs -H 'Content-Type: application/json' --data-binary @run.json
# {"run":{"id":"64ac972c-…","date":"2026-12-12","official":false,"verified":true,"rejectReason":null,
#  "outcome":"lost","nodesCleared":6,"score":680,"turns":24,"submittedAt":"2026-12-12T18:36:46.990Z"},"rank":null}
```

A run that does not verify is stored as rejected (it shows in the history) and answered with
422 `RUN_REJECTED`, whose `details` say why: `ILLEGAL_ACTION` (with `atIndex`, the refused
action), `RUN_INCOMPLETE`, or `RESULT_MISMATCH`.

```bash
curl -s -b cookies.txt -X POST $BASE/runs -H 'Content-Type: application/json' -d '{"date":"2026-12-12",
  "official":false,"engineVersion":"1.9.0","actions":[{"type":"move","dir":"E"}],
  "claimed":{"outcome":"won","nodesCleared":10,"score":999,"turns":1}}'
# {"error":{"code":"RUN_REJECTED","message":"The run did not verify: RUN_INCOMPLETE",
#  "details":{"runId":"8b308ba7-…","reason":"RUN_INCOMPLETE"}}}
```

Other rules: `date` must be today's UTC date, or yesterday's in the first 30 minutes of the UTC
day (else 409 `DATE_CLOSED`); `engineVersion` must be the server's (else 409
`ENGINE_VERSION_MISMATCH`); each user has one verified official run per day (else 409
`OFFICIAL_ALREADY_SUBMITTED`), and a rejected run does not use it up.

### `GET /me/runs`

The caller's runs, newest first. Query: `limit` (1 to 100, default 20) and `offset` (default 0).

```ts
interface RunListResponse {
  runs: RunSummary[];
  total: number;
}
```

```bash
curl -s -b cookies.txt "$BASE/me/runs?limit=20&offset=0"
# {"runs":[{"id":"8b308ba7-…","date":"2026-12-12","official":false,"verified":false,
#  "rejectReason":"RUN_INCOMPLETE","outcome":null,"nodesCleared":0,"score":0,"turns":0,
#  "submittedAt":"2026-12-12T18:36:24.763Z"}],"total":1}
```

### `DELETE /runs/:id`

Deletes one of the caller's runs. A verified official run is on the leaderboard and cannot be
deleted (409 `CANNOT_DELETE_OFFICIAL`). Any id that is not the caller's is 404, so nobody learns
which ids exist.

```bash
curl -s -b cookies.txt -X DELETE $BASE/runs/64ac972c-… -w '%{http_code}\n'
# 204
```

### `GET /leaderboard`

A day's verified official runs, ranked by sites cleared (high to low), then score (high to
low), then turns (low to high), then submission time. Query: `date` (default today), `limit`
(default 50), `offset` (default 0). `me` is the caller's row even when it is not on this page.

```ts
interface LeaderboardResponse {
  date: string;
  total: number;
  flavor: DungeonFlavor;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
}
interface LeaderboardEntry {
  rank: number;
  displayName: string;
  outcome: 'won' | 'lost';
  nodesCleared: number;
  score: number;
  turns: number;
  submittedAt: string;
  isMe: boolean;
}
```

```bash
curl -s "$BASE/leaderboard?date=2026-12-12&limit=50&offset=0"
# {"date":"2026-12-12","flavor":{"name":"The Daily Delve","theme":"…"},"total":0,"entries":[],"me":null}
```
