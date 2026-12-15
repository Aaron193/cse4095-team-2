// `npm run -s bot:run -w packages/shared -- <api base>` (docs/api.md, task P4-B3): prints a
// SubmitRunRequest for today's dungeon, played by the greedy bot, as a practice run. It reads
// the day's date, seed, engine version, and modifiers from GET <base>/dungeons/today, so the
// body verifies on that server. Used by the POST /runs example in docs/api.md.
import type { SubmitRunRequest, TodayResponse } from '@daily-delve/shared';
import { playRun } from './bot.ts';

const base = (process.argv[2] ?? 'http://localhost:3000/api').replace(/\/+$/, '');
const today = (await (await fetch(`${base}/dungeons/today`)).json()) as TodayResponse;
const run = playRun(today.seed, 'greedy', 'bot', { modifiers: today.modifiers });
const body: SubmitRunRequest = {
  date: today.date,
  official: false,
  engineVersion: today.engineVersion,
  actions: run.actions,
  claimed: run.result,
};
console.log(JSON.stringify(body));
