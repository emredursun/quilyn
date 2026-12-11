// Keeps the README claims about privacy, deployment and layout from drifting.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const readme = fs.readFileSync('README.md', 'utf8');
const section = (title) => readme.split(`\n## ${title}\n`)[1]?.split('\n## ')[0] || '';

test('the privacy section says what an error report sends, including what any request reveals', () => {
  const privacy = section('Privacy');
  assert.match(privacy, /off unless you switch them on/);
  assert.match(privacy, /IP address and your browser's User-Agent/);
  assert.match(privacy, /never contains your progress or answers/);
});

test('the deployment section names Cloudflare as the live site and keeps the old address', () => {
  const deployment = section('Deployment');
  assert.match(deployment, /\[live app\]\(https:\/\/quilyn\.pages\.dev\/\) is on Cloudflare Pages/);
  assert.match(deployment, /only after every check passed/);
  assert.match(deployment, /emredursun\.github\.io\/quilyn\/, is still served by GitHub Pages/);
});

test('the old verification plan is not presented as the release gate', () => {
  const link = readme.split('\n').find((line) => line.includes('docs/verification-plan.md'));
  assert.match(link, /historical/);
  assert.doesNotMatch(link, /release gate/i);
});

test('every data folder and exam file named in the project structure exists', () => {
  const structure = section('Project structure');
  for (const name of [
    'mock-exams.json',
    'mock-exams',
    'istqb-ctfl',
    'business-architect',
    'system-architect',
    'senior-system-architect',
  ]) {
    assert.ok(structure.includes(name), `${name} is listed`);
    assert.ok(fs.existsSync(`data/${name}`), `data/${name} exists`);
  }
});
