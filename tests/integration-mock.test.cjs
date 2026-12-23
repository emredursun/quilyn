const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const { chooseExam, startExam } = require('./helpers/exam.cjs');

const bank = readJSON('data/mock-exams.json');
const NAME = 'Mock Exam 1';
const questions = bank.TAS1[NAME];
const KEY = `pegaMock_TAS1_${NAME}`;
const onTrack = (activeTrack) => ({
  pega_universal_state: { activeTrack, tracks: {}, lms: { userProgress: {} }, quiz: {} },
});

async function openList(t, track = 'TAS1', options = {}) {
  const app = await start(t, { hash: '#mock/sets', storage: onTrack(track), ...options });
  await app.find('#mv-examGrid .examcard');
  return app;
}
const visible = (app, id) => !app.$(`#mv-${id}`).classList.contains('v-hide');
const card = (app, i) => app.$(`#mv-questions .q[data-i="${i}"]`);
const option = (app, i, j) => app.$(`.opt[data-j="${j}"]`, card(app, i));
const wrongIndex = (q) => q.o.findIndex((_, j) => !q.a.includes(j));
const answerRight = (app, i, set = questions) => set[i].a.forEach((j) => app.click(option(app, i, j)));
const answerWrong = (app, i, set = questions) => app.click(option(app, i, wrongIndex(set[i])));

const begin = (app, mode = 'practice') => startExam(app, { mode });

test('the exam list shows every bank for the track with its coverage table', async (t) => {
  const app = await openList(t);
  assert.match(app.text('#mv-bankSummary'), new RegExp(Object.keys(bank.TAS1).length + ' practice set'));
  const lobby = await start(t, { hash: '#mock', storage: onTrack('TAS1') });
  await lobby.waitFor(() => lobby.$('#mv-catalogue[hidden]'), 'the exam lobby');
  lobby.click('#mv-browse');
  await lobby.waitFor(() => lobby.$('#mv-catalogue:not([hidden])'), 'the set list');
  assert.doesNotMatch(app.text('#mv-home'), /\p{Extended_Pictographic}/u);
  assert.equal(app.document.title, 'Mock Exams — Quilyn');
  assert.equal(app.text('#paCrumbs'), 'Mock Exams');
  assert.equal(app.$$('.examcard').length, Object.keys(bank.TAS1).length);
  assert.match(app.text('.examcard'), /Mini Practice 1/);
  assert.match(app.text('.examcard'), new RegExp(`${questions.length} questions · 10 min · 65% practice target`));
  assert.match(app.text('.examcard .best'), /Not attempted/);
  assert.equal(app.$$('#mv-domTable tbody tr').length, new Set(questions.map((q) => q.d)).size);
  await chooseExam(app);
  assert.equal(app.document.activeElement, app.$('#mv-brief-title'));
  app.click('#mv-change-set');
  await app.waitFor(() => app.$('#mv-examGrid:not([hidden])'), 'return to set list');
  assert.equal(app.$('#paNavMock').getAttribute('aria-current'), 'page');
});

test('answer, check, pause, resume, submit and review a full attempt', async (t) => {
  const app = await openList(t);
  await begin(app);
  assert.match(app.text('#mv-examTitle'), /Learning mode — answer all 5 questions/);
  assert.equal(app.text('#mv-timer'), '10:00');
  assert.equal(app.$$('#mv-questions .q').length, questions.length);

  // Check Answer is only available once something is selected, then locks the question.
  const check = app.$('.check-btn', card(app, 0));
  assert.equal(check.disabled, true);
  answerWrong(app, 0);
  assert.equal(check.disabled, false);
  app.click(check);
  assert.match(app.$('.verdict', card(app, 0)).textContent, /Incorrect — correct answer: /);
  assert.ok(option(app, 0, questions[0].a[0]).classList.contains('correct'));
  answerRight(app, 0);
  assert.deepEqual(app.stored(KEY).answers[0], [wrongIndex(questions[0])]);

  for (let i = 1; i < questions.length - 1; i++) answerRight(app, i);
  assert.equal(app.text('#mv-ansCount'), String(questions.length - 1));

  app.click('#mv-pauseBtn');
  assert.match(app.text('#mv-pauseLayer'), /Exam paused/);
  assert.equal(app.text('#mv-pauseBtn'), 'Resume');
  app.click('#mv-resumeLayer');
  assert.equal(app.$('#mv-pauseLayer'), null);
  assert.equal(app.text('#mv-pauseBtn'), 'Pause');
  // Escape also resumes, and the header button toggles both ways.
  app.click('#mv-pauseBtn');
  app.key('Escape');
  assert.equal(app.$('#mv-pauseLayer'), null);
  app.click('#mv-pauseBtn');
  app.click('#mv-pauseBtn');
  assert.equal(app.$('#mv-pauseLayer'), null);

  // Submitting with a gap asks first; Cancel keeps the exam open.
  app.click('#mv-submitBtn');
  assert.match(app.document.body.textContent, /1 question\(s\) unanswered\. Submit anyway\?/);
  app.click('#mv-confirmCancel');
  assert.ok(visible(app, 'exam'));
  app.click('#mv-submitBtn2');
  app.click('#mv-confirmOk');

  const correct = questions.length - 2;
  const pct = Math.round((correct / questions.length) * 100);
  assert.ok(visible(app, 'results'));
  assert.equal(app.text('#mv-resScore'), `${correct} / ${questions.length}`);
  assert.equal(app.text('#mv-resPct'), `${pct}% (pass mark 65%)`);
  assert.equal(app.document.activeElement, app.$('#mv-resTitle'));
  assert.equal(app.text('#mv-resPill'), pct >= 65 ? 'PASS' : 'FAIL');
  assert.match(app.text('#mv-resTime'), /Time used: 0m 0\ds/);
  assert.equal(app.$$('#mv-domBreak .dombar').length, new Set(questions.map((q) => q.d)).size);
  assert.equal(app.window.localStorage.getItem(KEY), null, 'the finished session is cleared');
  assert.equal(app.stored('quilyn_learning').attempts.at(-1).status, 'completed');
  await app.waitFor(() => app.stored('pega_universal_state').tracks.TAS1?.mock?.[NAME] === pct, 'the best score');

  app.click('#mv-reviewBtn');
  assert.ok(visible(app, 'exam'));
  assert.equal(app.document.activeElement, app.$('#mv-questions .q:not([hidden]) .stem'));
  assert.equal(app.text('#mv-timer'), 'Review');
  assert.equal(app.text('#mv-quitBtn'), 'Back to results');
  assert.equal(app.text('#mv-examTitle'), 'Review your answers for Mini Practice 1.');
  assert.ok(app.$('#mv-submitBtn').classList.contains('v-hide'));
  assert.equal(app.$$('#mv-questions .q.reviewed').length, questions.length);
  assert.equal(app.$$('#mv-questions .q.no').length, 2);
  assert.ok(app.text('#mv-questions').includes(questions[1].r.slice(0, 60)));
  app.click('#mv-quitBtn');
  assert.ok(visible(app, 'results'));
  assert.equal(app.document.activeElement, app.$('#mv-resTitle'));

  app.click('#mv-homeBtn');
  await app.waitFor(() => visible(app, 'home'), 'the lobby');
  assert.equal(app.text('.examcard .best'), `Best: ${pct}%`);
});

test('a perfect attempt passes and can be retaken from the results screen', async (t) => {
  const app = await openList(t);
  await begin(app);
  questions.forEach((_, i) => answerRight(app, i));
  app.click('#mv-submitBtn');
  assert.equal(app.text('#mv-resPill'), 'PASS');
  assert.equal(app.text('#mv-resScore'), '5 / 5');
  app.click('#mv-retryBtn');
  assert.ok(visible(app, 'exam'));
  assert.equal(app.text('#mv-ansCount'), '0');
});

test('leaving and returning offers to resume the saved answers or start fresh', async (t) => {
  const app = await openList(t);
  await begin(app);
  answerRight(app, 0);
  app.click(app.$('.check-btn', card(app, 0)));
  answerWrong(app, 1);

  app.go('#home');
  await app.find('quilyn-summit');
  app.go('#mock/sets');
  await app.see('In progress');

  app.click('.examcard');
  assert.match(app.document.body.textContent, /Resume saved progress\?Learning mode · 2 of 5 answered/);
  app.key('Escape');
  assert.equal(app.$('#mv-rdResume'), null);

  app.click('.examcard');
  assert.equal(app.document.activeElement, app.$('#mv-rdResume'));
  app.click(app.document.activeElement);
  assert.equal(app.text('#mv-ansCount'), '2');
  assert.ok(card(app, 0).classList.contains('reviewed'));
  assert.match(app.$('.verdict', card(app, 0)).textContent, /Correct/);
  assert.ok(option(app, 1, wrongIndex(questions[1])).classList.contains('sel'));

  // The saved set offers a fresh attempt.
  app.go('#home');
  await app.see('All modules');
  app.go('#mock/sets');
  await app.see('In progress');
  app.click('.examcard[data-saved]');
  app.click('#mv-rdFresh');
  assert.equal(app.document.activeElement, app.$('#mv-confirmCancel'));
  assert.equal(app.stored(KEY).answers.filter((answer) => answer.length).length, 2);
  app.click('#mv-confirmCancel');
  assert.equal(app.stored(KEY).answers.filter((answer) => answer.length).length, 2);
  app.click('.examcard[data-saved]');
  app.click('#mv-rdFresh');
  app.click('#mv-confirmOk');
  assert.equal(app.text('#mv-ansCount'), '0');
  assert.deepEqual(app.stored(KEY).answers.flat(), []);
});

test('a rounded near-pass result shows the percentage below the pass mark', async (t) => {
  const app = await openList(t, 'TESTIM');
  const items = bank.TESTIM['Mock Exam 4'];
  await startExam(app, { index: Object.keys(bank.TESTIM).indexOf('Mock Exam 4') });
  items.slice(0, 20).forEach((_, i) => answerRight(app, i, items));
  app.click('#mv-submitBtn');
  app.click('#mv-confirmOk');
  assert.equal(app.text('#mv-resScore'), '20 / 31');
  assert.equal(app.text('#mv-resPct'), '64.52% (pass mark 65%)');
  assert.equal(app.text('#mv-resPill'), 'FAIL');
  await app.waitFor(
    () => app.stored('pega_universal_state').tracks.TESTIM?.mock?.['Mock Exam 4'] === 64.52,
    'the saved near-pass score',
  );
  app.go('#mock/sets');
  await app.find('#mv-examGrid:not([hidden]) .examcard');
  assert.equal(app.$$('.examcard .best')[3].textContent, 'Best: 64.52%');
});

test('quitting asks for confirmation and clears the saved session', async (t) => {
  const app = await openList(t);
  await begin(app);
  answerRight(app, 0);
  app.click('#mv-actionToggle');
  assert.equal(app.$('#mv-actionToggle').getAttribute('aria-expanded'), 'true');
  app.key('Escape', {}, app.$('#mv-actionToggle'));
  assert.equal(app.$('#mv-actionToggle').getAttribute('aria-expanded'), 'false');
  app.click('#mv-actionToggle');
  app.document.body.dispatchEvent(new app.window.Event('pointerdown', { bubbles: true }));
  assert.equal(app.$('#mv-actionToggle').getAttribute('aria-expanded'), 'false');

  app.click('#mv-quitBtn');
  assert.match(app.document.body.textContent, /Quit this exam\? Your saved progress will be cleared\./);
  app.key('Escape');
  assert.equal(app.$('#mv-confirmOk'), null);
  app.click('#mv-quitBtn');
  app.click('#mv-confirmOk');
  await app.waitFor(() => visible(app, 'home'), 'the lobby');
  assert.equal(app.window.localStorage.getItem(KEY), null);
  assert.equal(app.stored('quilyn_learning').attempts.at(-1).status, 'abandoned');
});

test('the timer warns, then submits automatically when time runs out', async (t) => {
  const app = await openList(t);
  await begin(app);
  const pauseResume = () => {
    app.click('#mv-pauseBtn');
    app.click('#mv-resumeLayer');
  };
  app.advanceClock(6 * 60000);
  pauseResume();
  assert.equal(app.$('#mv-timer').className, 'timer warn');
  app.advanceClock(210000);
  pauseResume();
  assert.equal(app.$('#mv-timer').className, 'timer crit');
  app.advanceClock(60000);
  app.click('#mv-pauseBtn');
  assert.ok(visible(app, 'results'));
  assert.match(app.text('#mv-resTime'), /Time used: 10m 00s \(time expired — auto-submitted\)/);
});

test('auto-submit dismisses Quit and a stale confirmation cannot overwrite the result', async (t) => {
  const app = await openList(t);
  await begin(app, 'simulation');
  answerRight(app, 0);
  app.click('#mv-quitBtn');
  const staleConfirm = app.$('#mv-confirmOk');
  assert.ok(staleConfirm);

  app.advanceClock(10 * 60000 + 1000);
  await app.waitFor(() => visible(app, 'results'), 'auto-submitted results');
  const completed = app.stored('quilyn_learning').attempts.at(-1);
  assert.equal(completed.status, 'completed');
  assert.match(app.text('#mv-resTime'), /time expired — auto-submitted/);

  staleConfirm.click();
  assert.deepEqual(app.stored('quilyn_learning').attempts.at(-1), completed);
  assert.equal(app.$('#mv-confirmOk'), null);
  assert.equal(app.window.localStorage.getItem(KEY), null);
  assert.ok(visible(app, 'results'));
  await app.waitFor(() => !app.$('.pa-app').inert, 'interactive results');
});

test('Quit confirmed after the deadline and before the next timer tick auto-submits', async (t) => {
  const app = await openList(t);
  await begin(app, 'simulation');
  app.click('#mv-quitBtn');
  app.advanceClock(10 * 60000 + 1000);
  app.click('#mv-confirmOk');

  assert.ok(visible(app, 'results'));
  assert.match(app.text('#mv-resTime'), /time expired — auto-submitted/);
  assert.equal(app.stored('quilyn_learning').attempts.at(-1).status, 'completed');
});

test('simulation mode hides answers and cannot be paused, and keeps its deadline on resume', async (t) => {
  const app = await openList(t);
  await begin(app, 'simulation');
  assert.match(app.text('#mv-examTitle'), /Exam simulation/);
  assert.ok(app.$('#mv-pauseBtn').classList.contains('v-hide'));
  assert.ok(app.$$('.check-wrap').every((el) => el.hidden));
  assert.equal(app.$('.rat', card(app, 0)).textContent.trim(), 'Rationale:');
  answerRight(app, 0);
  const deadline = app.stored(KEY).deadline;
  assert.ok(deadline > Date.now());

  app.go('#home');
  await app.see('All modules');
  app.go('#mock/sets');
  await app.see('In progress');
  app.click('.examcard');
  assert.match(app.document.body.textContent, /Exam simulation · 1 of 5 answered/);
  app.click('#mv-rdResume');
  assert.equal(app.stored(KEY).deadline, deadline);

  questions.forEach((_, i) => i && answerRight(app, i));
  app.click('#mv-submitBtn');
  app.click('#mv-reviewBtn');
  assert.ok(app.text('#mv-questions').includes(questions[0].r.slice(0, 60)));
  app.click('#mv-quitBtn');
  assert.ok(app.$('#mv-pauseBtn').classList.contains('v-hide'));
});

test('a multi-answer question toggles choices and needs the whole set', async (t) => {
  const [track, name, index] = Object.entries(bank)
    .flatMap(([trackId, exams]) =>
      Object.entries(exams).map(([exam, set]) => [trackId, exam, set.findIndex((q) => q.a.length > 1)]),
    )
    .find((entry) => entry[2] >= 0);
  const q = bank[track][name][index];
  const app = await openList(t, track);
  await startExam(app, { index: Object.keys(bank[track]).indexOf(name) });
  app.click(option(app, index, q.a[0]));
  app.click(option(app, index, q.a[0]));
  assert.equal(app.text('#mv-ansCount'), '0');
  q.a.forEach((j) => app.click(option(app, index, j)));
  app.click(app.$('.check-btn', card(app, index)));
  assert.equal(app.$('.verdict', card(app, index)).textContent, 'Correct');
});

test('CTFL offers an extended timer and reports K-levels', async (t) => {
  const app = await openList(t, 'CTFL');
  const spec = readJSON('data/registry.json').tracks.find((x) => x.trackId === 'CTFL').exam;
  assert.match(app.text('.examcard'), new RegExp(`40 questions · ${spec.timeMinutes} min`));
  await chooseExam(app);
  app.change('#mv-duration', String(spec.extendedTimeMinutes));
  assert.match(app.text('#mv-brief-info'), new RegExp(`40 questions · ${spec.extendedTimeMinutes} minutes`));
  app.click('#mv-start');
  await app.waitFor(() => visible(app, 'exam'), 'the exam screen');
  assert.equal(app.text('#mv-timer'), `${spec.extendedTimeMinutes}:00`);
  app.click('#mv-submitBtn');
  app.click('#mv-confirmOk');
  assert.equal(app.text('#mv-resScore'), '0 / 40');
  assert.match(app.text('#mv-domBreak'), /K-level breakdown/);
  assert.ok(app.text('#mv-revision').length > 0, 'a revision plan is suggested');
});

test('a change from another tab freezes the exam until the learner returns to the list', async (t) => {
  const app = await openList(t);
  await begin(app);
  answerRight(app, 0);
  app.click('#mv-pauseBtn');
  assert.equal(app.$('.pa-app').inert, true);
  app.window.dispatchEvent(new app.window.StorageEvent('storage', { key: KEY, newValue: '{}' }));
  assert.equal(app.$('#mv-pauseLayer'), null);
  assert.equal(app.$('.pa-app').inert, false);
  assert.match(app.text('#mv-exam [role="alert"]'), /This exam changed in another tab/);
  assert.equal(app.$('#mv-submitBtn').disabled, true);
  assert.ok(option(app, 1, 0).classList.contains('disabled'));
  assert.equal(app.document.activeElement, app.button('Return to practice list'));
  app.click(app.button('Return to practice list'));
  await app.waitFor(() => app.$('#mv-examGrid:not([hidden])'), 'the practice list');
  assert.equal(app.window.location.hash, '#mock/sets');
});

for (const action of ['Resume', 'Start fresh', 'Submit']) {
  test(`stale ${action} cannot replace another tab’s exam completion`, async (t) => {
    const app = await openList(t);
    await begin(app);
    answerWrong(app, 0);
    if (action === 'Submit') {
      app.click('#mv-submitBtn');
    } else {
      app.go('#mock/sets');
      await app.see('In progress');
      app.click('.examcard[data-saved]');
      if (action === 'Start fresh') app.click('#mv-rdFresh');
    }

    const other = await openList(t, 'TAS1', {
      storage: { ...onTrack('TAS1'), [KEY]: app.stored(KEY), quilyn_learning: app.stored('quilyn_learning') },
    });
    other.click('.examcard[data-saved]');
    other.click('#mv-rdResume');
    answerRight(other, 1);
    other.click('#mv-submitBtn');
    other.click('#mv-confirmOk');
    assert.equal(other.text('#mv-resScore'), `1 / ${questions.length}`);
    const completed = other.window.localStorage.getItem('quilyn_learning');
    // Install the other tab's writes without delivering a storage event.
    app.window.localStorage.setItem('quilyn_learning', completed);
    app.window.localStorage.removeItem(KEY);

    if (action === 'Submit') {
      app.window.dispatchEvent(new app.window.Event('pagehide'));
      assert.equal(app.window.localStorage.getItem(KEY), null, 'a stale pagehide does not recreate the save');
    }
    app.click(action === 'Resume' ? '#mv-rdResume' : '#mv-confirmOk');
    assert.equal(app.window.localStorage.getItem('quilyn_learning'), completed);
    assert.equal(app.window.localStorage.getItem(KEY), null);
    assert.equal(app.$('.exam-dialog'), null);
    assert.equal(visible(app, 'results'), false);
    if (action === 'Submit') {
      assert.equal(app.$('#mv-submitBtn').disabled, true);
      app.click(app.button('Return to practice list'));
      await app.waitFor(() => app.$('#mv-examGrid:not([hidden])') && visible(app, 'home'), 'the practice list');
    }
    assert.ok(visible(app, 'home'));
    assert.equal(app.$('.examcard[data-saved]'), null);
  });
}

test('a leftover save for a completed attempt can be cleared by starting fresh', async (t) => {
  const app = await openList(t);
  await begin(app);
  answerRight(app, 0);
  const saved = app.stored(KEY);
  app.click('#mv-submitBtn');
  app.click('#mv-confirmOk');
  const completed = app.stored('quilyn_learning').attempts.at(-1);
  assert.equal(completed.status, 'completed');
  // The attempt was recorded, but a storage failure could have left the session key behind.
  app.window.localStorage.setItem(KEY, JSON.stringify(saved));
  app.go('#mock/sets');
  await app.see('In progress');
  app.click('.examcard[data-saved]');
  app.click('#mv-rdResume');
  assert.ok(visible(app, 'home'));
  assert.match(app.text('#mv-saved-exam-notice'), /This attempt has ended/);
  app.click('.examcard[data-saved]');
  app.click('#mv-rdFresh');
  app.click('#mv-confirmOk');
  assert.ok(visible(app, 'exam'));
  assert.notEqual(app.stored(KEY).attemptId, completed.id);
  assert.deepEqual(
    app.stored('quilyn_learning').attempts.find((attempt) => attempt.id === completed.id),
    completed,
  );
});

test('Start fresh confirmation cannot clear newly saved answers to the same attempt', async (t) => {
  const app = await openList(t);
  await begin(app);
  answerWrong(app, 0);
  app.go('#mock/sets');
  await app.see('In progress');
  app.click('.examcard[data-saved]');
  app.click('#mv-rdFresh');
  const newer = app.stored(KEY);
  newer.answers[1] = questions[1].a;
  app.window.localStorage.setItem(KEY, JSON.stringify(newer));
  const journal = app.window.localStorage.getItem('quilyn_learning');

  app.click('#mv-confirmOk');
  assert.equal(app.window.localStorage.getItem('quilyn_learning'), journal);
  assert.deepEqual(app.stored(KEY), newer);
  assert.match(app.text('#mv-saved-exam-notice'), /This saved exam changed in another tab/);
  assert.equal(app.document.activeElement, app.$('#mv-saved-exam-notice'));
  app.click('.examcard[data-saved]');
  app.click('#mv-rdResume');
  assert.ok(visible(app, 'exam'));
  assert.equal(app.text('#mv-ansCount'), '2');
});

test('hiding the page saves the exam in progress', async (t) => {
  const app = await openList(t);
  await begin(app);
  app.advanceClock(30000);
  app.window.dispatchEvent(new app.window.Event('pagehide'));
  assert.ok(app.stored(KEY).remaining <= 570);
});

test('a saved attempt from changed exam content is archived rather than resumed', async (t) => {
  const stale = {
    name: NAME,
    optionOrderVersion: 1,
    answers: questions.map(() => [0]),
    checked: questions.map(() => false),
    remaining: 100,
    durationMinutes: 10,
    mode: 'practice',
    attemptId: 'stale-attempt',
    startedAt: '2026-01-01T00:00:00.000Z',
    deadline: 0,
    signature: 'previous-content',
    flags: questions.map(() => false),
    index: 0,
    view: 'list',
  };
  const app = await openList(t, 'TAS1', { storage: { ...onTrack('TAS1'), [KEY]: stale } });
  app.click('.examcard');
  assert.match(app.text('#mv-bankDisclosure'), /This exam content changed/);
  assert.equal(app.window.localStorage.getItem(KEY), null);
  assert.ok(Object.keys(app.window.localStorage).some((key) => key.startsWith('quilyn_recovery_')));
});

test('a failed exam download explains what to do', async (t) => {
  const app = await start(t, {
    hash: '#mock',
    intercept: (file) => (file === 'data/mock-exams/PSA.json' ? 503 : undefined),
    ready: false,
  });
  await app.see('Unable to load exam settings. Connect to the internet and reopen Mock Exams.');
  assert.ok(app.logged.some((line) => line.includes('"event":"mock-exam-load-failed"') && line.includes('(503)')));

  app.intercept = null;
  app.go('#home');
  await app.find('quilyn-summit');
  app.go('#mock');
  await app.find('.examcard');
});
