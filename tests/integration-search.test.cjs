const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const registry = readJSON('data/registry.json');
const meta = registry.tracks.find((t) => t.trackId === 'PSA').modules[0];

const overlay = (app) => app.$('#pa-search-overlay');
const isOpen = (app) => !!overlay(app) && overlay(app).style.display !== 'none';
const type = (app, value) => app.change('#pa-srch-input', value, 'input');
async function openSearch(app) {
  app.click('#paSearchBtn');
  await app.waitFor(() => isOpen(app), 'the search overlay');
}

test('searching finds a module, highlights the match and opens it', async (t) => {
  const app = await start(t);
  await openSearch(app);
  assert.equal(overlay(app).getAttribute('role'), 'dialog');
  assert.equal(app.document.activeElement.id, 'pa-srch-input');
  assert.equal(app.$('.pa-app').inert, true);
  assert.match(app.text('#pa-srch-results'), /Search preparation tracks, modules, topics and concepts/);

  type(app, meta.name);
  await app.find('.pa-srch-item');
  const hit = app.$$('.pa-srch-item').find((a) => a.getAttribute('href') === `#PSA/${meta.id}`);
  assert.ok(hit, 'the module is among the results');
  assert.equal(hit.querySelector('.pa-srch-hl').textContent.toLowerCase(), meta.name.toLowerCase());
  assert.equal(hit.querySelector('.pa-srch-badge').textContent, 'PSA');

  app.click(hit);
  assert.equal(isOpen(app), false);
  assert.equal(app.$('.pa-app').inert, false);
  await app.waitFor(() => app.window.location.hash === `#PSA/${meta.id}`, 'navigation');
  await app.find('.pa-tabs');
});

test('a preparation track search result opens its own Study Path', async (t) => {
  const app = await start(t, { hash: '#CTFL' });
  await openSearch(app);
  type(app, 'Senior System Architect');
  const book = await app.find('.pa-srch-item[href="#PSSA"]');
  assert.match(book.textContent, /Preparation track/);
  app.click(book);
  await app.find('.qh-camp-title a[href="#modules/PSSA"]');
  assert.equal(app.$('#paNavReview').hash, '#track/PSSA/review');
  app.window.history.back();
  await app.waitFor(() => isOpen(app), 'the originating search');
  assert.equal(app.$('#pa-srch-input').value, 'Senior System Architect');
});

test('no matches, clearing the field, and closing by button, Escape or backdrop', async (t) => {
  const app = await start(t);
  await openSearch(app);
  type(app, 'zzzz<nothing>');
  await app.see('No learning content found for "zzzz<nothing>"', '#pa-srch-results');
  type(app, '   ');
  await app.see('Search preparation tracks, modules, topics and concepts', '#pa-srch-results');

  app.click('.pa-srch-close');
  assert.equal(isOpen(app), false);

  app.key('k', { ctrlKey: true }, app.document.body);
  await app.waitFor(() => isOpen(app), 'reopening with the shortcut');
  assert.equal(app.$('#pa-srch-input').value, '', 'the previous query is cleared');
  app.key('Escape');
  assert.equal(isOpen(app), false);

  app.key('k', { metaKey: true }, app.document.body);
  await app.waitFor(() => isOpen(app), 'reopening');
  app.click(overlay(app));
  assert.equal(isOpen(app), false);
});

test('without the concept index the search still lists modules and says so', async (t) => {
  const app = await start(t, { intercept: (file) => (file === 'data/library-index.json' ? 404 : undefined) });
  await openSearch(app);
  type(app, meta.name);
  await app.see('Topics and concepts are unavailable. Showing preparation tracks and modules.', '#pa-srch-results');
  assert.ok(app.$('.pa-srch-item'));
});

test('if search cannot be downloaded the learner is told, and the next attempt works', async (t) => {
  const app = await start(t, { intercept: (file) => (file === 'core/js/search-view.js' ? 503 : undefined) });
  app.click('#paSearchBtn');
  await app.waitFor(() => app.alerts.length, 'the alert');
  assert.deepEqual(app.alerts, ['Search is unavailable. Check your connection and try again.']);
  app.intercept = null;
  await openSearch(app);
});

test('a failing search catalogue shows an error inside the overlay and recovers', async (t) => {
  const app = await start(t, { intercept: (file) => (file === 'core/js/library.js' ? 503 : undefined) });
  await openSearch(app);
  await app.see('Search is unavailable. Check your connection and try again.', '#pa-srch-results');
  app.key('Escape');
  await openSearch(app);
  await app.see('Search is unavailable.', '#pa-srch-results');
  app.key('Escape');
  app.intercept = null;
  await openSearch(app);
  type(app, meta.name);
  await app.find('.pa-srch-item');
});

test('the learning library filters entries and the updates page lists what is new', async (t) => {
  const app = await start(t, { hash: '#library' });
  await app.find('#lib-results .lib-entry');
  assert.equal(app.$('#lib-track').value, '', 'Concepts starts with all tracks before a track is chosen');
  assert.equal(app.$$('.lib-entry').length, 30);
  app.click('#lib-more');
  assert.equal(app.$$('.lib-entry').length, 60);
  app.change('#lib-query', 'qqqq-no-such-thing', 'input');
  assert.match(app.text('#lib-results'), /No matching content/);

  app.go('#updates');
  await app.waitFor(() => app.$('.lib-view article'), 'the updates page');
  assert.equal(app.document.title, 'What’s new — Quilyn');
  assert.equal(app.text('.lib-view h2'), 'What’s new');
  for (const route of ['#shelf', '#plan', '#plan/bookmarks', '#history', '#mistakes', '#library']) {
    assert.ok(app.$('.lib-view article a[href="' + route + '"]'), route);
  }
});
