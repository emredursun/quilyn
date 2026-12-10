// Splits data/mock-exams.json, the authoring source, into one file per track under
// data/mock-exams/, so the app downloads only the exams it needs. The output is committed
// because GitHub Pages serves the repository without a build. `--check` fails when stale.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));
const bank = read('data/mock-exams.json');
const tracks = new Set([...read('data/registry.json').tracks.map((t) => t.trackId), ...Object.keys(bank)]);
const dir = join(root, 'data/mock-exams');
const expected = new Map([...tracks].map((id) => [`${id}.json`, JSON.stringify({ [id]: bank[id] || {} }) + '\n']));
const present = existsSync(dir) ? readdirSync(dir) : [];
const extra = present.filter((name) => !expected.has(name));

if (process.argv.includes('--check')) {
  const stale = [...expected].filter(
    ([name, text]) => !present.includes(name) || readFileSync(join(dir, name), 'utf8') !== text,
  );
  if (stale.length || extra.length) {
    console.error('Per-track mock exam files are stale. Run npm run manifest:content.');
    process.exitCode = 1;
  }
} else {
  mkdirSync(dir, { recursive: true });
  for (const name of extra) rmSync(join(dir, name), { recursive: true });
  for (const [name, text] of expected) writeFileSync(join(dir, name), text);
  console.log(`Mock exam files generated for ${expected.size} tracks.`);
}
