// `npm run fixtures:generate -w packages/shared`: rewrites fixtures/replays/ from the bot.
// Run it whenever ENGINE_VERSION changes (R2 rule 10), and commit the result.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureFiles } from './fixtures.ts';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/replays');
mkdirSync(dir, { recursive: true });
for (const name of readdirSync(dir)) {
  if (name.endsWith('.json')) rmSync(path.join(dir, name));
}
const files = fixtureFiles();
for (const { name, text } of files) writeFileSync(path.join(dir, name), text);
console.log(`Wrote ${files.length} replay fixtures to ${path.relative(process.cwd(), dir)}`);
