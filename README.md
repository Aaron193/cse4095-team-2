# Daily Delve

**Play it: <https://daily-delve.onrender.com>** (register an account to play; the free server
sleeps when idle, so the first visit can take about a minute).

Daily Delve is a daily dungeon card game for the browser. Every day, everyone gets the same
seeded dungeon. You walk its map, fight its enemies with a deck of Fire, Frost, and Poison
cards, and try to beat the boss. Each player gets one official run a day for the leaderboard,
plus unlimited practice runs. The leaderboard is fair because the server never trusts the
browser: it replays every submitted run through the same game engine and stores its own result.

It is the CSE 4095 project of team 2: Tyler Kazlauskas, Antonio Ayala, Aaron Mark, and Justin
Morneau.

## Main features

- **Accounts:** register, log in and out, change your display name or password, delete your
  account.
- **Today's dungeon:** one seeded dungeon per UTC day, the same for every player, with a map
  preview, the day's modifiers, and a generated name and theme.
- **Play a run:** explore the map tile by tile, open tag gates, fight with cards and energy,
  read enemy intents, build combos, pick reward cards, rest at shrines, shop for charms, fuse
  cards at forges, and face hazards and field cards on the way to the boss.
- **Official and practice runs:** one official run a day counts for the leaderboard; practice
  runs never do. An unfinished run is saved in the browser and resumes after a reload.
- **Verified scores:** the server re-simulates every run from the day's seed and the run's
  actions, and rejects tampered or impossible runs.
- **Leaderboard and history:** a daily leaderboard (sites cleared, then score, then fewest
  turns), your run history, and deleting a practice run.
- **How to play:** a tutorial tab, also available as a dialog in the middle of a fight.

## Technologies

| Part          | Technology                                                                                                                          |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Client        | React 19, TypeScript, Vite, React Router, CSS (no UI framework), SVG card art                                                       |
| Server        | Node.js 24, Express 5, TypeScript (run with `tsx`), Zod validation, `express-session`, bcrypt, Helmet, rate limiting                |
| Database      | PostgreSQL 16 in production, SQLite for local development and tests, both through Knex migrations                                   |
| Shared engine | `@daily-delve/shared`: a deterministic game engine (seeded RNG, integers only, no clock) that the client and the server both import |
| Testing       | Vitest, Testing Library, supertest, MSW, Playwright (Chromium, Firefox, WebKit)                                                     |
| Deployment    | Render (one web service and one Postgres database, from `render.yaml`), GitHub Actions CI                                           |
| Optional AI   | Claude, through `@anthropic-ai/sdk`, writes each day's dungeon name and theme when `ANTHROPIC_API_KEY` is set                       |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React client<br/>apps/client]
    EngC[Shared engine<br/>packages/shared]
    LS[(localStorage<br/>run save)]
    UI --> EngC
    UI --> LS
  end
  subgraph Render["Render web service"]
    API[Express API<br/>apps/server]
    EngS[Shared engine<br/>packages/shared]
    API -->|replays runs| EngS
  end
  DB[(PostgreSQL<br/>users, sessions,<br/>daily dungeons, runs)]
  AI[Claude API<br/>optional flavor text]
  UI -->|JSON over /api,<br/>session cookie| API
  API --> DB
  API -.-> AI
```

The browser plays the whole run locally with the shared engine, recording each action. On
submit it sends the day, the actions, and the result it computed. The server looks up the day's
seed itself, replays the actions with the same engine, and stores its own result, so a changed
score or an impossible move is rejected. One Express process serves both the API (`/api`) and
the built client. The API is documented in [Docs/api.md](Docs/api.md).

## Run it locally

You need Node.js 24 (see `.nvmrc`). No database setup is needed: without `DATABASE_URL` the
server uses a local SQLite file in `apps/server/data/`.

```bash
npm install
npm run dev          # the server on http://localhost:3000 and the client on http://localhost:5173
```

Open <http://localhost:5173>, register an account, and play. To run the production build
instead (one process, one port):

```bash
npm run build        # builds the client into apps/client/dist
npm start            # migrates the database, then serves the app and the API on PORT (default 3000)
```

### Sample data

`seed:demo` makes demo players (`demo_01`, `demo_02`, ...) with bot-played official runs for
today, so the leaderboard has entries to show:

```bash
npm run seed:demo -w apps/server -- --users 15
```

The demo players are for the leaderboard only. Register your own account to play. The script
refuses to run against production unless given `--force`.

### Environment variables

None are needed for local development. In production, Render sets them from `render.yaml`.

| Variable            | Used for                                                                        | Default                              |
| ------------------- | ------------------------------------------------------------------------------- | ------------------------------------ |
| `PORT`              | The port to serve on                                                            | `3000`                               |
| `NODE_ENV`          | `production` turns on secure cookies and requires the two secrets below         | development                          |
| `DATABASE_URL`      | PostgreSQL connection string                                                    | unset: SQLite in `apps/server/data/` |
| `SESSION_SECRET`    | Signs session cookies                                                           | a development value                  |
| `SEED_SECRET`       | Keys each day's dungeon seed. Never change it while runs are on the leaderboard | a development value                  |
| `ANTHROPIC_API_KEY` | Optional: generated daily dungeon names and themes                              | unset: a fixed name and theme        |

Put local overrides in a `.env` file, which is git-ignored. Never commit secrets.

## Testing

```bash
npm run lint && npm run typecheck && npm test   # every workspace: about 1,700 unit and API tests
npm run build && npm run test:e2e               # Playwright end-to-end tests in three browsers
npm run soak -w packages/shared                 # replays 2,000 random runs, expects 0 hash mismatches
npm run bot:stats -w packages/shared            # bot win rates over 200 seeds, for balance
npm run e2e:prod                                # smoke test against the public URL
```

- **Engine:** rule tests and golden replay fixtures in `packages/shared`. Any change to the
  rules bumps `ENGINE_VERSION` and regenerates the fixtures.
- **Server:** API tests for every route, including run verification, tampered runs, the
  one-official-run rule, the error format, and a 100-run verification speed check. CI also runs
  them on PostgreSQL.
- **Client:** component and screen tests with Testing Library, against a mock API (MSW).
- **End to end:** register, play, submit, leaderboard, history, and layout at 1280×720 and
  1920×1080, in Chromium, Firefox, and WebKit.
- **`e2e:prod`:** checks `/api/health` on the public URL, registers a throwaway user, and
  deletes it again. Point it elsewhere with `E2E_PROD_URL`.

## Deployment

`render.yaml` is a Render Blueprint: one free web service and one free PostgreSQL database.
Render deploys `main` once CI has passed on the commit, and every start runs the database
migrations first.

- **URL:** <https://daily-delve.onrender.com>
- **Database:** a free Render PostgreSQL database. It is kept running until grading is
  complete.

To deploy a copy: in the Render dashboard choose **New**, then **Blueprint**, pick this
repository, and apply it. Render creates the database and the service, wires `DATABASE_URL` in,
and generates `SESSION_SECRET` and `SEED_SECRET`.

## Known limitations

- **Cold starts:** the free Render service sleeps after 15 minutes without traffic and takes
  about a minute to wake.
- **Database lifetime:** a free Render PostgreSQL database expires 30 days after it is created.
- **Daily flavor text:** generated names and themes need `ANTHROPIC_API_KEY`. Without it, every
  day uses the fixed name "The Daily Delve".
- **One device per run:** an unfinished run is saved in that browser's `localStorage`, so it
  cannot be continued on another device.
- **Fixed daily window:** days are UTC, and a run can be submitted only on its own day (plus the
  first 30 minutes of the next).
- **Not built:** run replays and a "graveyard" map of where players died (optional tasks
  O5-B1 to O5-D1) were dropped. Password reset by email does not exist.
- **Protected branch:** only the "Lint, typecheck, test" CI job is a required check on `main`.
  The PostgreSQL and Playwright jobs run on every push but are not required.

## Project files

| Path                         | What it is                                                                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [TODO.md](TODO.md)           | The task list and the spec. "Rules for every task" says how the team works; the Reference (R1 to R7) at the bottom defines the layout, engine rules, game rules, API, and database |
| `packages/shared/`           | `@daily-delve/shared`: the game engine, content, and API types                                                                                                                     |
| `apps/server/`               | The Express API, database migrations, and the run verifier                                                                                                                         |
| `apps/client/`               | The React client                                                                                                                                                                   |
| `e2e/`                       | Playwright end-to-end tests                                                                                                                                                        |
| [Docs/](Docs/)               | The proposal, slides, and game design document; [api.md](Docs/api.md), [engine-rules.md](Docs/engine-rules.md), [screens.md](Docs/screens.md), and [ai-usage.md](Docs/ai-usage.md) |
| `prototypes/dungeon-puzzle/` | The earlier grid-dungeon prototype, kept as reference only (see its [README](prototypes/dungeon-puzzle/README.md))                                                                 |
