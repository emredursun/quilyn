// Regressions for defects found while adding strict types and integration tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const bank = readJSON('data/mock-exams.json');
const universal = (activeTrack) => ({
  pega_universal_state: { activeTrack, tracks: {}, lms: { userProgress: {} }, quiz: {} },
});

test('a question with six options labels every option with a letter', async (t) => {
  const name = 'Mock Exam 2';
  assert.ok(
    bank.TAPI[name].some((q) => q.o.length === 6),
    'fixture bank no longer has a six-option question',
  );
  const app = await start(t, { hash: '#mock', storage: universal('TAPI') });
  await app.find('#mv-examGrid .examcard');
  const card = app.$$('#mv-examGrid .examcard')[Object.keys(bank.TAPI).indexOf(name)];
  app.change('#mv-mode', 'practice');
  app.click(card);
  await app.waitFor(() => !app.$('#mv-exam').classList.contains('v-hide'), 'the exam screen');
  assert.doesNotMatch(app.$('#mv-questions').textContent, /undefined/);
});

for (const hash of ['#plan', '#history', '#library']) {
  test(`${hash} still opens when the stored track no longer exists`, async (t) => {
    const app = await start(t, { hash, storage: universal('REMOVED-TRACK') });
    await app.waitFor(() => app.$$('#paModList a').length > 0, 'the module list');
  });
}

for (const name of ['Mock Exam 4', 'Mock Exam 5', 'Mock Exam 6'])
  test(`an unsigned save of rewritten PSA ${name} is archived, not regraded`, async (t) => {
    const key = `pegaMock_PSA_${name}`;
    const questions = bank.PSA[name];
    const app = await start(t, {
      hash: '#mock',
      storage: {
        ...universal('PSA'),
        [key]: {
          name,
          optionOrderVersion: 1,
          answers: questions.map(() => [0]),
          checked: questions.map(() => true),
          remaining: 600,
        },
      },
    });
    await app.find('#mv-examGrid .examcard');
    const card = app.$$('#mv-examGrid .examcard')[Object.keys(bank.PSA).indexOf(name)];
    app.click(card);
    await app.waitFor(() => /content changed/.test(app.$('#mv-bankDisclosure').textContent), 'the notice');
    assert.equal(app.window.localStorage.getItem(key), null);
  });

test('PSA mock questions cite only official Pega sources', () => {
  for (const [name, questions] of Object.entries(bank.PSA))
    for (const q of questions)
      if (q.src) assert.match(q.src, /^https:\/\/(academy|docs)\.pega\.com\//, `${name}: ${q.src}`);
  assert.doesNotMatch(JSON.stringify(bank), /exact2pass|proprofs|marks4sure|processexam|certshero|pass4/i);
});
