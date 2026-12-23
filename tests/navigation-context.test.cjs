const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers/app.cjs');

test('a first visit keeps the requested destination and the selected track after returning to Library', async (t) => {
  const app = await start(t);
  await app.find('.q-folio');
  assert.equal(app.stored('pega_universal_state'), null);
  app.click('#paNavReview');
  await app.see('Continue to Smart Review');
  assert.equal(app.document.activeElement.tagName, 'H1');
  app.click('[data-choose-track="TESTIM"]');
  await app.find('#rv-btn-start');
  assert.equal(app.window.location.hash, '#review');
  assert.equal(app.window.PegaStore.state.activeTrack, 'TESTIM');
  app.window.history.back();
  await app.find('.q-folio');
  app.click('#paNavHome');
  await app.find('.qh-camp-title a[href="#modules/TESTIM"]');
  app.click('.wordmark');
  await app.find('.q-folio');
  assert.equal(app.$('#paShelf').getAttribute('aria-current'), 'page');
  assert.equal(app.window.PegaStore.state.activeTrack, 'TESTIM');
});

test('track changes within assessments retain the original track for Back and Forward', async (t) => {
  const app = await start(t, { hash: '#PSSA' });
  app.click('#paNavMock');
  await app.find('#mv-browse');
  assert.equal(app.window.history.state.quilynTrack, 'PSSA');
  assert.match(app.text('#mv-home'), /Senior System Architect/);
  app.window.dispatchEvent(new app.window.CustomEvent('pega-track-changed', { detail: 'TESTIM' }));
  await app.see(/Tricentis Testim/, '#mv-home');
  assert.equal(app.window.location.hash, '#mock');
  assert.equal(app.window.history.state.quilynTrack, 'TESTIM');
  app.window.history.back();
  await app.see(/Senior System Architect/, '#mv-home');
  assert.equal(app.window.PegaStore.state.activeTrack, 'PSSA');
  app.window.history.forward();
  await app.see(/Tricentis Testim/, '#mv-home');
  assert.equal(app.window.PegaStore.state.activeTrack, 'TESTIM');
});

test('invalid tracks and modules name a safe parent without changing the last chosen track', async (t) => {
  const app = await start(t, { hash: '#TESTIM' });
  await app.find('quilyn-summit');
  app.go('#MISSING-TRACK');
  await app.see('Preparation track unavailable');
  assert.equal(app.window.PegaStore.state.activeTrack, 'TESTIM');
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
