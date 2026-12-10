// Runs the tests with coverage over every app source file and fails below the target.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const TARGET = { lines: 80, branches: 70, functions: 75 };
const tests = readdirSync(join(root, 'tests'))
  .filter((file) => /\.test\.(?:cjs|mjs|js)$/.test(file))
  .sort()
  .map((file) => join('tests', file));
const result = spawnSync(
  process.execPath,
  [
    '--require',
    join(root, 'scripts/coverage-vm.cjs'),
    '--test',
    '--experimental-test-coverage',
    '--test-coverage-include=core/js/**',
    '--test-coverage-include=sw.js',
    `--test-coverage-lines=${TARGET.lines}`,
    `--test-coverage-branches=${TARGET.branches}`,
    `--test-coverage-functions=${TARGET.functions}`,
    ...tests,
  ],
  { cwd: root, stdio: 'inherit' },
);
process.exit(result.status ?? 1);
