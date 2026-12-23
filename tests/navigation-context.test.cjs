const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers/app.cjs');

function onTrack(activeTrack) {
  return { pega_universal_state: { activeTrack, tracks: {}, lms: { userProgress: {} }, quiz: {} } };
}

function assertTrackLinks(app, track) {
  assert.deepEqual(
    ['paTrackStudy', 'paNavReview', 'paNavMock'].map((id) => app.$('#' + id)?.hash),
    ['#' + track, '#track/' + track + '/review', '#track/' + track + '/mock'],
  );
  for (const id of ['paTrackStudy', 'paNavReview', 'paNavMock']) {
    assert.ok(app.$('#' + id).getClientRects().length, id + ' is available in the track workspace');
  }
  assert.equal(
    app.$('#paNavHome')?.getClientRects().length || 0,
    0,
    'there is only one Study Path link in the workspace',
  );
  assert.equal(app.$('#paContent .track-choice, #paContent [data-choose-track]'), null);
}

test('fresh legacy learning links converge on Library without choosing or loading a track', async (t) => {
  for (const hash of ['#home', '#review', '#review/progress', '#mock', '#mock/sets/2']) {
    const app = await start(t, { hash });
    assert.equal(app.window.location.hash, '#shelf', hash);
    assert.ok(app.$('.q-folio'), hash);
    assert.equal(app.window.history.length, 1, 'a legacy alias is replaced in place');
    assert.equal(app.stored('pega_universal_state'), null);
    assert.equal(app.$('.track-choice, [data-choose-track]'), null);
    assert.equal(
      app.$$('#paNavHome, #paTrackStudy, #paNavReview, #paNavMock').some((a) => a.getClientRects().length),
      false,
    );
    assert.equal(
      app.requests.some((file) => file.startsWith('data/mock-exams/')),
      false,
    );
  }
});

test('Shelf and List open Study Path and its tabs stay with the chosen track', async (t) => {
  for (const mobile of [false, true]) {
    const app = await start(t, { mobile });
    await app.find('.q-folio');
    assert.equal(app.stored('pega_universal_state'), null);
    app.click('.view-select [data-view="shelf"]');
    app.click('.volumes a[href="#PSSA"]');
    await app.find('.qh-camp-title a[href="#modules/PSSA"]');
    assert.equal(app.window.location.hash, '#PSSA');
    assertTrackLinks(app, 'PSSA');
    app.click('#paNavReview');
    await app.find('#rv-lobby .assessment-scene');
    assert.equal(app.window.location.hash, '#track/PSSA/review');
    assertTrackLinks(app, 'PSSA');
    app.click('#paNavMock');
    await app.find('#mv-lobby .assessment-scene');
    assert.equal(app.window.location.hash, '#track/PSSA/mock');
    assertTrackLinks(app, 'PSSA');
    app.click('#paTrackStudy');
    await app.find('.qh-camp-title a[href="#modules/PSSA"]');
    app.click('.wordmark');
    await app.find('.q-folio');
    assert.equal(app.$('#paShelf').getAttribute('aria-current'), 'page');
    assert.equal(app.$('#paNavHome').hash, '#PSSA');
    assert.equal(app.window.PegaStore.state.activeTrack, 'PSSA');
    app.click('.view-select [data-view="list"]');
    app.click('.flatlist a[href="#TDS1"]');
    await app.find('.qh-camp-title a[href="#modules/TDS1"]');
    assert.equal(app.window.location.hash, '#TDS1');
    assert.equal(app.text('.qh-track'), 'Tricentis / Test Design Specialist 1');
    assertTrackLinks(app, 'TDS1');
  }
});

test('legacy aliases prefer their own valid history context, otherwise the last explicit track', async (t) => {
  const app = await start(t, {
    hash: '#review/progress',
    ready: false,
    storage: onTrack('TESTIM'),
    before(window) {
      window.history.replaceState({ quilynTrack: 'PSSA', quilynEntry: 'legacy-entry' }, '');
    },
  });
  await app.find('#rv-detail:not([hidden])');
  assert.equal(app.window.location.hash, '#track/PSSA/review/progress');
  assert.equal(app.window.history.length, 1);
  assert.equal(app.window.history.state.quilynEntry, 'legacy-entry');
  assertTrackLinks(app, 'PSSA');

  const setup = await start(t, {
    hash: '#mock/sets/1',
    storage: onTrack('TAS1'),
    before(window) {
      window.history.replaceState({ quilynTrack: 'MISSING' }, '');
    },
  });
  await setup.find('#mv-setup:not([hidden]) #mv-start');
  assert.equal(setup.window.location.hash, '#track/TAS1/mock/sets/1');
  assertTrackLinks(setup, 'TAS1');

  const home = await start(t, { hash: '#home', storage: onTrack('TESTIM') });
  await home.find('.qh-camp-title a[href="#modules/TESTIM"]');
  assert.equal(home.window.location.hash, '#TESTIM');
  assertTrackLinks(home, 'TESTIM');
});

test('explicit mock URLs keep the set with its track on reload, Back and Forward', async (t) => {
  const pssa = '#track/PSSA/mock/sets/1';
  const tas1 = '#track/TAS1/mock/sets/1';
  const app = await start(t, { hash: pssa, storage: onTrack('TAS1') });
  const setup = '#mv-setup:not([hidden]) #mv-start';
  await app.find(setup);
  assertTrackLinks(app, 'PSSA');
  assert.ok(app.requests.includes('data/mock-exams/PSSA.json'));
  assert.ok(!app.requests.includes('data/mock-exams/TAS1.json'));

  app.go(tas1);
  await app.waitFor(() => app.$(setup) && app.$('#paNavMock').hash === '#track/TAS1/mock', 'TAS1 set setup');
  assert.equal(app.window.PegaStore.state.activeTrack, 'TAS1');
  assert.ok(app.requests.includes('data/mock-exams/TAS1.json'));
  app.window.history.back();
  await app.waitFor(
    () => app.window.location.hash === pssa && app.$(setup) && app.$('#paNavMock').hash === '#track/PSSA/mock',
    'PSSA set setup after Back',
  );
  assert.equal(app.window.history.state.quilynTrack, 'PSSA');
  assert.equal(app.window.PegaStore.state.activeTrack, 'PSSA');
  app.window.history.forward();
  await app.waitFor(
    () => app.window.location.hash === tas1 && app.$(setup) && app.$('#paNavMock').hash === '#track/TAS1/mock',
    'TAS1 set setup after Forward',
  );
  assert.equal(app.window.history.state.quilynTrack, 'TAS1');

  const reloaded = await start(t, {
    hash: app.window.location.hash,
    storage: onTrack('PSSA'),
    before(window) {
      window.history.replaceState({ quilynTrack: 'PSSA' }, '');
    },
  });
  await reloaded.find(setup);
  assertTrackLinks(reloaded, 'TAS1');
  assert.ok(!reloaded.requests.includes('data/mock-exams/PSSA.json'));
});

test('switching assessment URLs cannot move one track’s simulation draft into another track', async (t) => {
  const tas1 = '#track/TAS1/mock/sets/1';
  const app = await start(t, { hash: tas1 });
  await app.find('#mv-setup:not([hidden]) #mv-start');
  app.click('#mv-simulation');
  app.click('#mv-start');
  app.click(await app.find('#mv-exam:not(.v-hide) .q[data-i="0"] .opt'));
  const key = 'pegaMock_TAS1_Mock Exam 1';
  const original = app.stored(key);
  assert.ok(original.deadline);
  assert.ok(original.answers[0].length);
  app.go('#track/PSSA/mock/sets/1');
  await app.waitFor(
    () => app.$('#paNavMock').hash === '#track/PSSA/mock' && app.$('#mv-setup:not([hidden]) #mv-start'),
    'PSSA set setup with no TAS1 draft',
  );
  assert.equal(app.stored('pegaMock_PSSA_Mock Exam 1'), null);
  assert.equal(app.$('.examcard[data-saved]'), null);
  assert.equal(app.stored(key).deadline, original.deadline);
  assert.deepEqual(app.stored(key).answers, original.answers);

  app.window.history.back();
  await app.waitFor(
    () => app.window.location.hash === tas1 && app.$('.examcard[data-saved]'),
    'TAS1 set with the original simulation draft',
  );
  app.click('.examcard[data-saved]');
  app.click(await app.find('#mv-rdResume'));
  await app.find('#mv-exam:not(.v-hide)');
  assert.equal(app.stored(key).attemptId, original.attemptId);
  assert.equal(app.stored(key).deadline, original.deadline);
  assert.deepEqual(app.stored(key).answers, original.answers);
  assert.deepEqual(
    app.stored('quilyn_learning').attempts.map(({ id, status }) => [id, status]),
    [[original.attemptId, 'in-progress']],
  );
});

test('an exact completed result keeps its owner when the last selected track differs', async (t) => {
  const seed = await start(t, { hash: '#TAS1' });
  const journal = await seed.window.QuilynRuntime.learning();
  const [name, questions] = Object.entries(require('../data/mock-exams/TAS1.json').TAS1)[0];
  const id = 'a stored mock / 1';
  assert.equal(
    journal.record(
      { id, track: 'TAS1', name, kind: 'mock', mode: 'simulation', total: questions.length, status: 'completed' },
      [{ slot: '0', snapshot: journal.mockQuestion('TAS1', name, questions[0], 0), selected: [], conf: null }],
    ),
    true,
  );
  const previous = seed.stored('quilyn_learning');
  const hash = '#history/' + encodeURIComponent(id);
  const app = await start(t, { hash: hash + '/', storage: { ...onTrack('PSSA'), quilyn_learning: previous } });
  await app.see('Completed result');
  assert.equal(app.window.location.hash, hash);
  assert.match(app.text('.jl-view'), /TAS1.*0 \/ 5 correct/);
  assertTrackLinks(app, 'TAS1');
  assert.equal(app.$('#paNavMock').getAttribute('aria-current'), 'location');
  assert.equal(app.$('#mv-submitBtn'), null);
  assert.deepEqual(app.stored('quilyn_learning'), previous);

  app.go('#CTFL');
  await app.find('.qh-camp-title a[href="#modules/CTFL"]');
  app.window.localStorage.removeItem('quilyn_learning');
  app.window.history.back();
  await app.see('Completed result unavailable');
  assert.equal(app.window.location.hash, hash);
  assertTrackLinks(app, 'TAS1');
  assert.equal(app.$('#paNavMock').getAttribute('aria-current'), 'location');
  assert.equal(app.$('.jl-view a[href="#track/TAS1/mock/sets"]').textContent, 'Practice sets');
  app.click('.jl-view a[href="#history"]');
  await app.find('.jl-view');
  assert.equal(app.window.history.state.quilynTrack, 'TAS1');
});

test('invalid tracks and modules name a safe parent without changing the last chosen track', async (t) => {
  const app = await start(t, { hash: '#TESTIM' });
  await app.find('quilyn-summit');
  app.go('#track/MISSING-TRACK/mock/sets/1');
  await app.see('Preparation track unavailable');
  assert.equal(app.window.PegaStore.state.activeTrack, 'TESTIM');
  assert.equal(
    app.requests.some((file) => file.startsWith('data/mock-exams/')),
    false,
  );
  app.click('#paContent a[href="#shelf"]');
  await app.find('.q-folio');
  app.click('#paNavHome');
  await app.find('.qh-camp-title a[href="#modules/TESTIM"]');
  app.go('#TESTIM/UNKNOWN/guide');
  await app.see('Module unavailable');
  app.click('#paContent a[href="#modules/TESTIM"]');
  await app.find('#directory .mname');
});

test('Back to a directory history entry restores its search and focused module', async (t) => {
  const app = await start(t, { hash: '#modules/PSSA' });
  const firstModule = '#directory a[href="#PSSA/SSA-M01/overview"]';
  await app.find(firstModule);
  app.change('.find-module', 'creating a pega platform application', 'input');
  assert.equal(app.$$('#directory a').length, 1);
  app.click(firstModule);
  await app.find('.chapter-line');
  app.click(await app.find('.chapter-line[href$="/guide"]'));
  await app.find('#v-guide');
  app.click('#tab-quiz');
  await app.find('#v-quiz.active');
  app.window.history.back();
  await app.find('.chapter-line');
  app.window.history.back();
  await app.find(firstModule);
  assert.equal(app.$('.find-module').value, 'creating a pega platform application');
  assert.equal(app.document.activeElement, app.$(firstModule));
});

test('focused assessment blocks global search and its summary can reopen the same-hash lobby', async (t) => {
  const app = await start(t, { hash: '#PSSA' });
  app.click('#paNavReview');
  app.click(await app.find('#rv-btn-start'));
  app.key('k', { ctrlKey: true });
  await app.tick();
  assert.equal(app.$('#pa-srch'), null);
  assert.ok(!app.scripts.includes('core/js/search-view.js'));
  app.click(await app.find('#rv-session .opt'));
  app.click(await app.find('.conf-btns .cbtn'));
  app.click('#rv-btn-quit');
  await app.find('#rv-summary:not(.v-hide)');
  assert.equal(app.$('#paNavReview').getAttribute('aria-current'), 'location');
  app.click('#paNavReview');
  await app.find('#rv-dashboard:not(.v-hide) #rv-btn-start');
  assert.equal(app.$('#paNavReview').getAttribute('aria-current'), 'page');
  app.key('k', { ctrlKey: true });
  await app.find('#pa-srch-results');
});
