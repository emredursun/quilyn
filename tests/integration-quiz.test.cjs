const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const registry = readJSON('data/registry.json');
const meta = registry.tracks.find((t) => t.trackId === 'PSA').modules[0];
const questions = readJSON(meta.file).practiceQuiz;
const LETTERS = 'ABCDEFGH';
const KEY = `pq_state_#PSA/${meta.id}`;

const cardAt = (app, i) => app.$(`.pa-q[data-idx="${i}"]`);
const option = (app, i, id) => app.$(`.pa-opt[data-id="${id}"]`, cardAt(app, i));
const wrongId = (q) => q.options.find((o) => !q.correctOptions.includes(o.id)).id;
const letterOf = (q, id) => LETTERS[q.options.findIndex((o) => o.id === id)];

async function openQuiz(t, options) {
  const app = await start(t, { hash: `#PSA/${meta.id}/quiz`, ...options });
  await app.find('.pa-q');
  return app;
}

function answer(app, i, ids) {
  for (const id of ids) app.click(option(app, i, id));
  app.click(app.$('.check', cardAt(app, i)));
}

test('hint, empty check, a right answer and a wrong answer give the matching feedback', async (t) => {
  const app = await openQuiz(t);
  assert.equal(app.$$('.pa-q').length, questions.length);
  assert.equal(app.text('.pqp-t'), String(questions.length));

  const first = cardAt(app, 0);
  const hint = app.$('.pa-hint-btn', first);
  assert.ok(app.$('.controls .pa-hint-btn', first));
  app.click(hint);
  assert.ok(app.$('.hintbox', first).classList.contains('show'));
  assert.equal(hint.getAttribute('aria-expanded'), 'true');
  assert.ok(app.$('svg.hint-caret', hint));
  app.click(hint);
  assert.equal(hint.getAttribute('aria-expanded'), 'false');
  assert.ok(!app.$('.hintbox', first).classList.contains('show'));

  app.click(app.$('.check', first));
  assert.equal(app.$('.verdict', first).textContent, 'Select an answer first.');

  answer(app, 0, questions[0].correctOptions);
  assert.equal(app.$('.verdict', first).textContent, 'Correct.');
  assert.ok(first.classList.contains('ok'));
  assert.ok(app.$('.rationale', first).classList.contains('show'));
  assert.equal(app.$('.check', first).disabled, true);

  const second = cardAt(app, 1);
  const q = questions[1];
  const bad = wrongId(q);
  const chosen = q.type === 'multi-select' ? [bad, q.correctOptions[0]] : [bad];
  answer(app, 1, chosen);
  const expected = q.correctOptions.map((id) => letterOf(q, id)).join(', ');
  assert.match(app.$('.verdict', second).textContent, /Incorrect/);
  assert.ok(app.$('.correct .key use[href="#i-check"]', second));
  assert.ok(app.$('.wrong .key use[href="#i-close"]', second));
  assert.ok(app.$('.verdict', second).textContent.includes(expected));
  assert.equal(app.$('.key', option(app, 1, bad)).textContent, letterOf(q, bad));
  assert.ok(option(app, 1, bad).classList.contains('wrong'));
  assert.ok(option(app, 1, q.correctOptions[0]).classList.contains('correct'));

  assert.equal(app.text('.pqp-g'), '2');
  assert.equal(app.text('.pqp-s'), '1');
  const saved = app.stored(KEY);
  assert.equal(saved.answers[questions[0].questionId].correct, true);
  assert.equal(saved.answers[q.questionId].correct, false);
  assert.equal(app.stored('quilyn_learning').attempts.at(-1).status, 'in-progress');

  // Graded answers are locked.
  const before = JSON.stringify(app.stored(KEY));
  app.click(option(app, 0, wrongId(questions[0])));
  assert.equal(JSON.stringify(app.stored(KEY)), before);
});

test('multi-select answers can be toggled and radios mirror the selection', async (t) => {
  const index = questions.findIndex((q) => q.type === 'multi-select');
  assert.ok(index >= 0);
  const q = questions[index];
  const app = await openQuiz(t);
  const id = q.options[0].id;
  const row = option(app, index, id);
  const input = await app.waitFor(() => app.$('input', row), 'native inputs');
  assert.equal(input.type, 'checkbox');
  app.click(row);
  await app.tick();
  assert.equal(input.checked, true);
  app.click(row);
  await app.tick();
  assert.equal(input.checked, false);
  assert.deepEqual(app.stored(KEY).answers[q.questionId].selected, []);
  app.click(input);
  assert.deepEqual(app.stored(KEY).answers[q.questionId].selected, [id]);
});

test('keyboard shortcuts select, reveal the hint and check the active question', async (t) => {
  const app = await openQuiz(t);
  const index = 0;
  const q = questions[index];
  const card = cardAt(app, index);
  app.click(option(app, index, q.options[1].id));
  app.document.activeElement.blur();

  app.key('a', {}, app.document.body);
  assert.ok(option(app, index, q.options[0].id).classList.contains('selected'));
  app.key('h', {}, app.document.body);
  assert.ok(app.$('.hintbox', card).classList.contains('show'));
  // Browser shortcuts are left alone.
  app.key('b', { ctrlKey: true }, app.document.body);
  assert.ok(!option(app, index, q.options[1].id).classList.contains('selected'));
  app.key('Enter', {}, app.document.body);
  assert.ok(card.classList.contains('answered'));

  // Shortcuts stay quiet while a dialog is open.
  app.click('#paSettingsBtn');
  await app.find('#pa-settings-modal.pa-modal-open');
  assert.equal(app.key('h', {}, app.document.body).defaultPrevented, false);
});

test('finishing the quiz records the score, offers a retry of the misses and reset clears it', async (t) => {
  const app = await openQuiz(t);
  const missed = 2;
  questions.forEach((q, i) => answer(app, i, i < missed ? [wrongId(q)] : q.correctOptions));

  const score = questions.length - missed;
  const pct = Math.round((score / questions.length) * 100);
  assert.equal(app.text('.pa-result .big'), `${score} / ${questions.length} (${pct}%)`);
  assert.match(app.text('.pa-result'), /Quiz complete/);
  assert.equal(app.document.activeElement, app.$('.pa-quiz-summary'));
  const progress = app.stored('pega_lms_state').userProgress.PSA;
  assert.equal(progress.quizRecords[meta.id].highScore, pct);
  assert.equal(progress.completedModules.includes(meta.id), pct >= 70);
  app.go('#modules/PSA');
  await app.see(/^1 of \d+ modules mastered/, '.module-completion');

  // The attempt shows up in history, and the misses in the notebook.
  app.go('#history');
  await app.see(`${score}/${questions.length}`);
  app.go('#mistakes');
  await app.see('1 miss(es)');

  app.go(`#PSA/${meta.id}/quiz`);
  await app.find('.pa-retry-wrong');
  assert.notEqual(app.document.activeElement, app.$('.pa-quiz-summary'), 'restoring results does not move focus there');
  assert.equal(app.text('.pa-retry-wrong'), `Retry wrong answers (${missed})`);
  app.click('.pa-retry-wrong');
  assert.equal(app.$$('.pa-q').length, missed);
  assert.equal(app.document.activeElement, app.$('.pa-q .scenario'));
  answer(app, 0, questions[0].correctOptions);
  answer(app, 1, questions[1].correctOptions);
  assert.equal(app.text('.pa-result .big'), `2 / 2 (100%)`);
  // A retry never replaces the stored chapter result.
  assert.equal(app.stored('pega_lms_state').userProgress.PSA.quizRecords[meta.id].attempts, 1);

  app.go('#home');
  await app.see('All modules');
  app.go(`#PSA/${meta.id}/quiz`);
  await app.find('.pa-result.show');
  app.click('.pa-quiz-reset');
  assert.equal(app.$$('.pa-q.answered').length, 0);
  assert.equal(app.text('.pqp-g'), '0');
  assert.equal(app.window.localStorage.getItem(KEY), null);
});

test('mistake search preserves focus and opens the filtered exercise on the first click', async (t) => {
  const app = await openQuiz(t);
  answer(app, 0, [wrongId(questions[0])]);
  answer(app, 1, [wrongId(questions[1])]);
  app.go('#mistakes');
  await app.see('2 matching records', '#jl-count');

  const search = app.$('#jl-search');
  const practice = app.$('#jl-retry');
  search.focus();
  search.value = questions[0].scenario;
  search.dispatchEvent(new app.window.Event('input', { bubbles: true }));
  assert.equal(app.document.activeElement, search);
  assert.equal(app.text('#jl-count'), '1 matching records');
  search.dispatchEvent(new app.window.Event('change', { bubbles: true }));
  assert.equal(app.$('#jl-retry'), practice);

  practice.focus();
  app.click(practice);
  assert.equal(app.$$('.pa-q').length, 1);
  assert.equal(app.text('.pa-q .scenario'), questions[0].scenario);
  assert.equal(app.document.activeElement, app.$('.pa-q .scenario'));
  assert.equal(practice.disabled, true);
});

for (const [name, misses, message] of [
  ['a perfect score', 0, /Strong module result/],
  ['about four in five', Math.round(questions.length * 0.2), /Solid\. Review the misses/],
  ['about two in three', Math.round(questions.length * 0.35), /Getting there/],
  ['everything wrong', questions.length, /Work through the Study Guide again/],
]) {
  test(`the closing advice matches ${name}`, async (t) => {
    const app = await openQuiz(t);
    questions.forEach((q, i) => answer(app, i, i < misses ? [wrongId(q)] : q.correctOptions));
    assert.match(app.text('.pa-result'), message);
  });
}

test('saved selections and grades are restored on the next visit', async (t) => {
  const first = await openQuiz(t);
  answer(first, 0, questions[0].correctOptions);
  first.click(option(first, 1, questions[1].options[0].id));
  const storage = { [KEY]: first.window.localStorage.getItem(KEY) };

  const app = await openQuiz(t, { storage });
  assert.ok(cardAt(app, 0).classList.contains('answered'));
  assert.ok(option(app, 1, questions[1].options[0].id).classList.contains('selected'));
  assert.ok(!cardAt(app, 1).classList.contains('answered'));
  assert.equal(app.text('.pqp-g'), '1');
});

test('answers saved in the old format are restored with a note and archived', async (t) => {
  const storage = { [KEY]: { 0: { selected: questions[0].correctOptions, graded: true, correct: true } } };
  const app = await openQuiz(t, { storage });
  assert.match(app.text('#paQuizMount'), /Older answers/);
  assert.ok(
    Object.keys(app.window.localStorage).some((key) => key.startsWith('quilyn_recovery_')),
    'the original record is kept for recovery',
  );
});

test('a change from another tab locks the quiz instead of overwriting it', async (t) => {
  const app = await openQuiz(t);
  app.click(option(app, 0, questions[0].options[0].id));
  const event = new app.window.StorageEvent('storage', { key: KEY, newValue: '{}' });
  app.window.dispatchEvent(event);
  assert.match(app.text('#paQuizMount [role="alert"]'), /changed in another tab/);
  assert.ok(app.$$('#paQuizMount button').every((b) => b.disabled));
  assert.ok(option(app, 0, questions[0].options[0].id).classList.contains('disabled'));
});

test('SSA applied review reports and records the missed domain even above 70%', async (t) => {
  const review = registry.tracks.find((track) => track.trackId === 'PSSA').modules.find((m) => m.id === 'SSA-M26');
  const items = readJSON(review.file).practiceQuiz;
  const app = await start(t, { hash: '#PSSA/SSA-M26/quiz' });
  await app.find('.pa-q');
  const missedDomain = 'Data and Integration';
  items.forEach((q, i) => answer(app, i, q.examDomain === missedDomain ? [wrongId(q)] : q.correctOptions));

  assert.equal(app.text('.pa-result .big'), '10 / 12 (83%)');
  assert.match(app.text('.pa-result'), /Data and Integration · 0 of 2 · Review suggested/);
  assert.equal(app.$$('.pa-result li').length, 6);
  assert.equal(app.stored('pega_lms_state').userProgress.PSSA.completedModules.includes(review.id), false);

  app.go('#mistakes');
  await app.find('#jl-domain');
  assert.deepEqual(
    Array.from(app.$('#jl-domain').options, (o) => o.textContent),
    ['All domains', missedDomain],
  );
  app.change('#jl-domain', missedDomain);
  await app.see('1 miss(es)');

  app.go('#PSSA/SSA-M26/quiz');
  await app.find('.pa-quiz-reset');
  app.click('.pa-quiz-reset');
  await app.find('.pa-q:not(.answered)');
  items.forEach((q, i) => answer(app, i, q.correctOptions));
  assert.match(app.text('.pa-result'), /Review requirements met/);
  assert.equal(app.stored('pega_lms_state').userProgress.PSSA.completedModules.includes(review.id), true);
});
