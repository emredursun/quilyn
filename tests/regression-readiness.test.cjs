const { startExam } = require('./helpers/exam.cjs');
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
  const app = await start(t, { hash: '#mock/sets', storage: universal('TAPI') });
  await app.find('#mv-examGrid .examcard');
  await startExam(app, { index: Object.keys(bank.TAPI).indexOf(name) });
  await app.waitFor(() => !app.$('#mv-exam').classList.contains('v-hide'), 'the exam screen');
  assert.doesNotMatch(app.$('#mv-questions').textContent, /undefined/);
});

for (const hash of ['#plan', '#history', '#library']) {
  test(`${hash} still opens when the stored track no longer exists`, async (t) => {
    const app = await start(t, { hash, storage: universal('REMOVED-TRACK') });
    if (hash !== '#library') {
      await app.find('.q-folio');
      assert.equal(app.window.location.hash, '#shelf');
      assert.equal(app.window.QuilynActiveTrackId, '');
      app.go('#PSA');
      await app.find('quilyn-summit');
      app.go(hash);
    }
    await app.find({ '#plan': '.sp-view', '#history': '.jl-view', '#library': '.lib-view' }[hash]);
    assert.notEqual(app.$('.drawer-links a[href^="#modules"]').hash, '#modules/REMOVED-TRACK');
  });
}

for (const [track, name] of [
  ['PSA', 'Mock Exam 4'],
  ['PSA', 'Mock Exam 5'],
  ['PSA', 'Mock Exam 6'],
  ['TESTIM', 'Mock Exam 1'],
  ['TESTIM', 'Mock Exam 6'],
])
  test(`an unsigned save of rewritten ${track} ${name} is archived, not regraded`, async (t) => {
    const key = `pegaMock_${track}_${name}`;
    const questions = bank[track][name];
    const app = await start(t, {
      hash: '#mock',
      storage: {
        ...universal(track),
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
    const card = app.$$('#mv-examGrid .examcard')[Object.keys(bank[track]).indexOf(name)];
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
