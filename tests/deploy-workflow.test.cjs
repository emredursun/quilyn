// Runs the shell script of the workflow's secret check, so the rule is tested and not
// only written down: main must fail without Cloudflare secrets, other branches may skip.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { between } = require('./helpers/source.cjs');

const workflow = fs.readFileSync('.github/workflows/quality.yml', 'utf8');
const step = between(workflow, /- name: Check Cloudflare secrets/, /\n {6}- uses: /);
const script = step.slice(step.indexOf('run: |') + 'run: |'.length).replace(/^ {10}/gm, '');

function run(ref, secrets) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quilyn-deploy-'));
  const output = path.join(dir, 'output');
  fs.writeFileSync(output, '');
  try {
    const result = spawnSync('bash', ['-e', '-c', script], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, GITHUB_OUTPUT: output, REF: ref, ...secrets },
    });
    return { status: result.status, log: result.stdout, output: fs.readFileSync(output, 'utf8') };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const BOTH = { CLOUDFLARE_API_TOKEN: 'test-token', CLOUDFLARE_ACCOUNT_ID: 'test-account' };

test('a push to main without both Cloudflare secrets fails with a clear message', () => {
  for (const secrets of [{}, { CLOUDFLARE_API_TOKEN: 'test-token' }, { CLOUDFLARE_ACCOUNT_ID: 'test-account' }]) {
    const result = run('refs/heads/main', secrets);
    assert.equal(result.status, 1);
    assert.match(result.log, /::error::Nothing was deployed: set the repository secrets CLOUDFLARE_API_TOKEN/);
    assert.equal(result.output, '');
  }
});

test('another branch without secrets skips the deploy and succeeds', () => {
  const result = run('refs/heads/feature', {});
  assert.equal(result.status, 0);
  assert.match(result.log, /::notice::/);
  assert.equal(result.output, '');
});

test('with both secrets the deploy step is switched on', () => {
  for (const ref of ['refs/heads/main', 'refs/heads/feature']) {
    const result = run(ref, BOTH);
    assert.equal(result.status, 0);
    assert.equal(result.output, 'configured=true\n');
  }
  assert.match(workflow, /name: Deploy to Cloudflare Pages\n {8}if: steps\.cloudflare\.outputs\.configured == 'true'/);
});

test('the health check never pipes a download into grep -q, which fails healthy sites', () => {
  const monitor = fs.readFileSync('.github/workflows/monitor.yml', 'utf8');
  assert.match(monitor, /set -euo pipefail/);
  assert.doesNotMatch(monitor, /fetch [^\n]*\|\s*grep -q/);
  assert.doesNotMatch(monitor, /run: \|[\s\S]*\$\{\{ vars\./, 'repository variables reach the script through env');
});
