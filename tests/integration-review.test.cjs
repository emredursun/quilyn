const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const registry = readJSON('data/registry.json');
const tas1 = registry.tracks.find((t) => t.trackId === 'TAS1');
const cards = tas1.modules.flatMap((meta) => {
  const data = readJSON(meta.file);
  return (data.practiceQuiz || []).map((q) => ({ key: `${data.moduleId || meta.id}::${q.questionId}`, q }));
});
const LETTERS = 'ABCDEF';

const state = (srs) => ({
  pega_universal_state: {
    activeTrack: 'TAS1',
    tracks: srs ? { TAS1: { srs } } : {},
    lms: { userProgress: {} },
    quiz: {},
  },
});
// Card selection shuffles; a fixed sequence keeps every run identical.
const seeded = (window) => {
  let seed = 7;
  window.Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
};

async function open(t, options = {}) {
  const app = await start(t, { hash: '#review', storage: state(), before: seeded, ready: false, ...options });
  await app.waitFor(
    () => app.$('#rv-dashboard') && !app.$('#rv-dashboard').classList.contains('v-hide'),
    'the review dashboard',
  );
  return app;
}
const visible = (app, id) => !app.$(`#rv-${id}`).classList.contains('v-hide');
const stats = (app) =>
  Object.fromEntries(
    app.$$('#rv-stats-row .stat-box').map((box) => [box.lastChild.textContent, box.firstChild.textContent]),
  );

function currentCard(app) {
  const stem = app.$('.qstem').textContent;
  const texts = app.$$('.qcard .ot').map((el) => el.textContent);
  const found = cards.find(
    (c) => c.q.scenario === stem && c.q.options.map((o) => o.text).join('|') === texts.join('|'),
  );
  assert.ok(found, 'the card on screen comes from the content bank');
  return found;
}

/** Answer the card on screen and grade it with the given confidence. */
function grade(app, right, confidence) {
  const card = currentCard(app);
  const { q } = card;
  const need = q.type === 'multi-select' ? q.selectCount || q.correctOptions.length : 1;
  const wrong = q.options.filter((o) => !q.correctOptions.includes(o.id)).map((o) => o.id);
  const ids = right ? q.correctOptions : [...wrong, ...q.correctOptions].slice(0, need);
  ids.forEach((id) => app.click(`.qcard .opt[data-id="${id}"]`));
  assert.ok(app.$('#rv-conf-wrap').classList.contains('show'));
  app.click(`.cbtn[data-conf="${confidence}"]`);
  return card;
}

test('the dashboard counts the cards available for the track', async (t) => {
  const app = await open(t);
  assert.equal(app.document.title, 'Smart Review — Quilyn');
  assert.equal(app.text('#paCrumbs'), 'Smart Review');
  assert.deepEqual(stats(app), {
    'Due Today': '0',
    'New Cards': String(cards.length),
    Mastered: '0',
    'Total Cards': String(cards.length),
    'Day Streak': '0',
  });
  assert.equal(app.text('#rv-dashboard .assessment-scene h2'), 'Smart Review');
  assert.equal(app.document.activeElement, app.$('#rv-lobby-title'));
  assert.equal(app.$('[data-assessment-focus]:not(.v-hide)'), null);
  assert.doesNotMatch(app.text('#rv-dashboard'), /\p{Extended_Pictographic}/u);
  assert.equal(app.text('#rv-btn-start'), 'Review 15 Cards');
  assert.ok(app.$$('#rv-domain-grid .drow').length > 0);
  assert.equal(app.$('#rv-detail').hidden, true);
  app.click('a[href="#track/TAS1/review/progress"]');
  await app.find('#rv-detail:not([hidden])');
  assert.equal(app.document.activeElement, app.$('#rv-progress-title'));
  assert.equal(stats(app)['New Cards'], String(cards.length));
  assert.ok(!visible(app, 'card-surp'));
});

test('review progress is scoped to the track in its deep link and unavailable pages return to its lobby', async (t) => {
  const app = await open(t, {
    hash: '#track/TAS1/review/progress',
    storage: { pega_universal_state: { ...state().pega_universal_state, activeTrack: 'PSSA' } },
  });
  assert.equal(app.window.history.state.quilynTrack, 'TAS1');
  assert.equal(app.document.activeElement, app.$('#rv-progress-title'));
  assert.equal(stats(app)['Total Cards'], String(cards.length));
  assert.equal(app.$('#rv-detail .route-back').hash, '#track/TAS1/review');
  app.go('#track/TAS1/review/missing');
  await app.see('Review page unavailable');
  assert.equal(app.$('.pa-empty a').hash, '#track/TAS1/review');
  assert.equal(app.document.activeElement.textContent, 'Review page unavailable');
});

test('a full session grades by confidence, schedules the cards and summarises the result', async (t) => {
  const app = await open(t);
  app.click('#rv-btn-start');
  assert.ok(visible(app, 'session'));
  assert.ok(app.$('#rv-session[data-assessment-focus]:not(.v-hide)'));
  assert.equal(app.text('#rv-session-track'), 'Tricentis / Automation Specialist 1');
  assert.equal(app.text('#rv-scnt-tot'), '15');

  // Confident and right: promoted.
  const promoted = grade(app, true, 'sure');
  assert.equal(app.text('#rv-verdict'), 'Correct · Moved up one box');
  assert.ok(app.$('#rv-rationale').classList.contains('show'));
  assert.equal(app.document.activeElement, app.$('button#rv-btn-next:not(.v-hide)'));
  app.click('#rv-btn-next');
  assert.equal(app.text('#rv-scnt-cur'), '2');
  assert.equal(app.document.activeElement, app.$('#rv-session .qstem'));
  assert.match((await app.find('#rv-session .quilyn-choice-input')).getAttribute('aria-label'), /^A\s+\S/);

  // Guessed and right: stays in its box.
  const guessed = grade(app, true, 'guess');
  assert.equal(app.text('#rv-verdict'), 'Correct · Box unchanged');
  app.click('#rv-btn-next');

  // Confident and wrong: a surprise.
  const surprised = grade(app, false, 'sure');
  const letters = surprised.q.correctOptions
    .map((id) => LETTERS[surprised.q.options.findIndex((o) => o.id === id)])
    .join(', ');
  assert.match(app.text('#rv-verdict'), /Incorrect.*Priority review/);
  assert.ok(app.text('#rv-verdict').includes(letters));
  assert.ok(app.$('.qcard .opt.wrg'));
  assert.ok(app.$('.qcard .opt.cor'));
  // A second grading attempt is ignored.
  app.click('.cbtn[data-conf="guess"]');
  assert.match(app.text('#rv-verdict'), /Priority review/);
  app.click('#rv-btn-next');

  for (let i = 3; i < 15; i++) {
    if (app.$('#rv-hint-btn')) {
      app.click('#rv-hint-btn');
      assert.ok(app.$('#rv-hintbox').classList.contains('show'));
    }
    grade(app, true, 'unsure');
    if (i === 14) {
      assert.equal(app.text('#rv-btn-next'), 'Results');
      assert.equal(app.document.activeElement, app.$('button#rv-btn-next:not(.v-hide)'));
    }
    app.click('#rv-btn-next');
  }

  assert.ok(visible(app, 'summary'));
  assert.equal(app.text('#rv-summary h2'), 'Session complete');
  assert.equal(app.$('[data-assessment-focus]:not(.v-hide)'), null);
  assert.equal(app.document.activeElement, app.$('#rv-summary h2'));
  assert.equal(app.stored('quilyn_learning').attempts.at(-1).status, 'completed');
  const summary = app.text('#rv-sum-grid');
  assert.match(summary, /93%Accuracy/);
  assert.match(summary, /14 \/ 15Correct \/ Total/);
  assert.match(summary, /1Cards promoted/);
  assert.match(summary, /1Confident misses/);
  assert.equal(app.text('#rv-sum-surp-title'), '1 surprise error this session');

  const saved = await app.waitFor(() => {
    const srs = app.stored('pega_universal_state').tracks.TAS1?.srs;
    return srs && Object.keys(srs.cards).length === 15 && srs;
  }, 'the schedule to be saved');
  assert.equal(saved.cards[promoted.key].box, 2);
  assert.equal(saved.cards[guessed.key].box, 1);
  assert.equal(saved.cards[surprised.key].box, 1);
  assert.deepEqual(saved.surpriseIds, [surprised.key]);
  assert.equal(saved.streak, 1);
  assert.ok(saved.cards[promoted.key].dueDate > saved.lastStudyDate);

  app.click('#rv-btn-todash');
  assert.equal(app.document.activeElement, app.$('#rv-lobby-title'));
  assert.equal(stats(app)['Day Streak'], '1');
  assert.equal(stats(app)['New Cards'], String(cards.length - 15));
  assert.ok(visible(app, 'card-surp'));
  assert.ok(app.text('#rv-surp-list').includes(surprised.q.scenario.slice(0, 60)));

  app.click('#rv-btn-todash');
  app.click('#rv-btn-newsess');
  assert.ok(visible(app, 'session'));
  assert.equal(app.text('#rv-scnt-cur'), '1');
});

test('exiting early shows what was answered, or returns to the dashboard', async (t) => {
  const app = await open(t);
  app.click('#rv-btn-start');
  assert.ok(visible(app, 'session'));
  app.click('#rv-btn-quit');
  assert.ok(visible(app, 'dashboard'));
  assert.equal(app.document.activeElement, app.$('#rv-lobby-title'));
  assert.equal(app.$('[data-assessment-focus]:not(.v-hide)'), null);
  assert.equal(visible(app, 'summary'), false);
  app.click('#rv-btn-start');
  grade(app, false, 'unsure');
  app.click('#rv-btn-quit');
  assert.ok(visible(app, 'summary'));
  assert.equal(app.text('#rv-summary h2'), 'Session ended early');
  assert.equal(app.document.activeElement, app.$('#rv-summary h2'));
  assert.match(app.text('#rv-sum-grid'), /0 \/ 1Correct/);
  assert.equal(app.$('#rv-sum-surp').classList.contains('v-hide'), true);
  assert.equal(app.stored('quilyn_learning').attempts.at(-1).status, 'abandoned');
});

test('exiting after the last graded card reports a completed session', async (t) => {
  const app = await open(t);
  app.click('#rv-btn-start');
  const total = Number(app.text('#rv-scnt-tot'));
  for (let i = 0; i < total; i++) {
    grade(app, true, 'sure');
    if (i < total - 1) app.click('#rv-btn-next');
  }
  app.click('#rv-btn-quit');
  assert.ok(visible(app, 'summary'));
  assert.equal(app.text('#rv-summary h2'), 'Session complete');
  assert.equal(app.stored('quilyn_learning').attempts.at(-1).status, 'completed');
});

test('resetting review progress needs confirmation', async (t) => {
  const card = cards[0];
  const app = await open(t, {
    storage: state({
      cards: { [card.key]: { box: 5, dueDate: '2000-01-01', totalSeen: 4, totalCorrect: 4 } },
      streak: 3,
      lastStudyDate: '2000-01-01',
      surpriseIds: [],
    }),
  });
  assert.equal(stats(app)['Due Today'], '1');
  assert.equal(stats(app).Mastered, '1');
  assert.equal(stats(app)['Day Streak'], '0', 'an old streak has lapsed');

  app.confirmAnswers.push(false);
  app.click('#rv-btn-reset');
  assert.equal(stats(app).Mastered, '1');
  app.click('#rv-btn-reset');
  assert.match(app.confirms.at(-1), /Reset review progress/);
  assert.equal(stats(app).Mastered, '0');
  await app.waitFor(
    () => Object.keys(app.stored('pega_universal_state').tracks.TAS1.srs.cards).length === 0,
    'the reset to be saved',
  );
});

test('when every card is scheduled for later there is nothing to start', async (t) => {
  const scheduled = Object.fromEntries(
    cards.map((c) => [c.key, { box: 2, dueDate: '2999-01-01', totalSeen: 1, totalCorrect: 1 }]),
  );
  const app = await open(t, { storage: state({ cards: scheduled, surpriseIds: [] }) });
  assert.equal(app.text('#rv-btn-start'), 'All caught up today');
  assert.equal(app.$('#rv-btn-start').disabled, true);
});

test('leaving the view and returning mounts a fresh dashboard', async (t) => {
  const app = await open(t);
  app.click('#rv-btn-start');
  grade(app, true, 'sure');
  app.go('#mock');
  await app.find('.examcard');
  app.go('#review');
  await app.waitFor(() => app.$('#rv-dashboard') && visible(app, 'dashboard'), 'the dashboard again');
  assert.equal(stats(app)['New Cards'], String(cards.length - 1));
});

test('a module that cannot be loaded shows the error state', async (t) => {
  const app = await start(t, {
    hash: '#review',
    storage: state(),
    ready: false,
    intercept: (file) => (file === tas1.modules[0].file ? 500 : undefined),
  });
  await app.see('Failed to load');
  await app.see('Content unavailable (500)', '#rv-err-detail');
  assert.ok(visible(app, 'error'));
});

for (const [name, edit] of [
  ['no ready modules', (modules) => modules.forEach((m) => (m.ready = false))],
  ['no questions', (modules) => modules.splice(0, modules.length, { id: 'EMPTY', name: 'Empty', file: 'e.json' })],
]) {
  test(`a track with ${name} says content is coming soon`, async (t) => {
    const edited = structuredClone(registry);
    edit(edited.tracks.find((x) => x.trackId === 'TAS1').modules);
    const app = await start(t, {
      hash: '#review',
      storage: state(),
      ready: false,
      intercept: (file) => {
        if (file === 'data/registry.json') return JSON.stringify(edited);
        if (file === 'e.json') return '{}';
      },
    });
    await app.waitFor(() => app.$('#rv-empty') && visible(app, 'empty'), 'the empty state');
    assert.match(app.text('#rv-empty'), /Coming soon/);
    assert.equal(app.$('#rv-dashboard').classList.contains('v-hide'), true);
  });
}

test('if the review feature cannot be downloaded the view says so', async (t) => {
  const app = await start(t, {
    hash: '#review',
    ready: false,
    storage: state(),
    intercept: (file) => (file === 'core/js/review-view.js' ? 503 : undefined),
  });
  await app.see('Unable to load review-view. Reopen this page to retry.');

  app.intercept = null;
  app.go('#home');
  await app.find('quilyn-summit');
  app.go('#review');
  await app.find('#rv-btn-start');
});

test('Smart Review keeps the applied review question domain in the mistakes filter', async (t) => {
  const track = registry.tracks.find((entry) => entry.trackId === 'PSSA');
  const review = track.modules.find((m) => m.id === 'SSA-M26');
  const data = readJSON(review.file);
  const question = data.practiceQuiz.find((q) => q.examDomain === 'Data and Integration');
  const app = await open(t, {
    storage: { pega_universal_state: { ...state().pega_universal_state, activeTrack: 'PSSA' } },
    intercept: (path) => {
      if (path === 'data/registry.json') {
        return JSON.stringify({ ...registry, tracks: [{ ...track, modules: [review] }] });
      }
      if (path === review.file) return JSON.stringify({ ...data, practiceQuiz: [question] });
    },
  });
  assert.match(app.text('#rv-domain-grid'), /Data and Integration/);
  app.click('#rv-btn-start');
  await app.see(question.scenario);
  app.click(app.$$('.qcard .opt')[question.options.findIndex((o) => !question.correctOptions.includes(o.id))]);
  app.click('.cbtn[data-conf="unsure"]');
  app.go('#mistakes');
  await app.find('#jl-domain');
  assert.deepEqual(
    Array.from(app.$('#jl-domain').options, (o) => o.textContent),
    ['All domains', 'Data and Integration'],
  );
});
