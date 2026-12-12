# AI usage

How the team used AI tools to build Daily Delve, and how the review and testing rule kept the
result correct (task P4-D3). The numbers below are from the git history of `main`.

## Tools

| Tool                                                   | Used for                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Claude Code** (Claude Opus 5.5 and Claude Fable 5.2) | Most implementation work, one TODO.md task at a time: engine rules and content, API routes and verification, screens, tests, and documentation. Also debugging (for example, the demo's 0-energy bug) and layout checks in a browser. 134 commits on `main` carry a `Co-Authored-By: Claude` trailer, and 33 more were committed by Claude directly. |
| **Codex / ChatGPT**                                    | The game art task (P4-C4: card illustrations, enemy portraits, map sprites, and the `/art-demo` page), and design discussion. Codex reads the same rules from [AGENTS.md](../AGENTS.md).                                                                                                                                                             |
| **Claude API** (in the product)                        | Writes each day's dungeon name and one-line theme (task O4-B1) when `ANTHROPIC_API_KEY` is set. The model is told only the date, never the seed. Its answer must pass a strict schema, and any failure falls back to fixed text, so flavor can never affect a run or a score.                                                                        |

## How the work was handed to AI

The team wrote the plan, not the AI. Before any code, the team turned the proposal and the game
design document into [TODO.md](../TODO.md): 157 small tasks, each with a "Do" line, a
"Done when" line, and its dependencies, plus a Reference section (R1 to R7) that fixes the repo
layout, the engine's determinism rules, the game rules, the API, and the database schema.

An agent was given one task ID with a fixed prompt (TODO.md, "Handing a task to a coding agent"),
and the instruction files [CLAUDE.md](../CLAUDE.md) and [AGENTS.md](../AGENTS.md) repeat the
rules every session starts with:

- one task per branch and pull request, cut from an up-to-date `main`; never commit to `main`
  and never merge;
- change only the files the task needs, and **stop and report** instead of changing a type,
  endpoint, or table in the Reference;
- write the tests the "Done when" line asks for, and show the output of
  `npm run lint && npm run typecheck && npm test`;
- engine code follows R2: no `Date`, no `Math.random`, integers only, no outside imports.

## How AI output was checked

**Tests in the same pull request.** Every task ships with the tests its "Done when" line names,
and they are written to fail without the change. The suite has about 1,700 unit and API tests
and Playwright end-to-end tests in three browsers.

**CI on every push.** GitHub Actions runs lint, typecheck, and tests, a solver gate over 200
generated dungeons, the server tests on PostgreSQL, and the end-to-end tests. `main` is protected:
"Lint, typecheck, test" must pass before a merge.

**A person reviews every pull request.** The `main` ruleset requires one approving review from
a teammate other than the author, so AI-written code is always read by a person before it
merges.

**The engine checks itself.** Because the server replays every run, a nondeterministic engine
would reject honest players. Golden replay fixtures pin the engine's exact results, a cross-
browser job compares the RNG in Chromium, Firefox, and WebKit with the server's, a soak test
(`npm run soak -w packages/shared`) replays 2,000 random runs and expects zero hash mismatches,
and tamper tests prove that changed scores and impossible moves are rejected.

**Looking at the running app.** Layout and visual changes were checked in a real browser at
desktop and phone sizes, not just in unit tests.

## Examples of AI output that was wrong or incomplete

These are from the demo feedback fixes (pull request #26 and the final TODO tasks), where the
first AI attempt did not survive the checks above.

1. **A layout change that broke the demo size.** To make card text readable, the agent widened
   the hand's cards, including raising their height cap from 18.5% to 19% of the window. Unit
   tests passed, but the Playwright layout test failed in all three browsers: at 1280×720 the
   fight now scrolled by 2 pixels. The height cap was put back and only the width was raised.
2. **A help dialog hidden behind the header.** The new How to play dialog had a high `z-index`
   and its tests passed in jsdom, but in a real browser its title sat under the app header,
   because the combat screen is its own stacking context. It was moved into a portal on
   `document.body`.
3. **The wrong turn order in the tutorial.** The first draft of the How to play text said Burn
   and Poison tick before the enemies act. Checked against the rules in TODO.md (R3, "Turn order
   in a fight"), the enemies act first. The text was corrected and a test now checks the topic.
4. **A diagnosis, not a guess.** Players at the demo saw some cards stay lit at 0 energy. The
   agent first confirmed that the engine was right (those cards had no legal play), and then
   found the real cause in the stylesheet: the combo glow's CSS rule came after the grey-out
   rule and overrode it. A regression test that fails on the old code went in with the fix.
