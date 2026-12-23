const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const registry = readJSON('data/registry.json');
const bank = readJSON('data/mock-exams.json');
const track = (id) => registry.tracks.find((t) => t.trackId === id);

test('changing track through Library opens the new Study Path before opening its exams', async (t) => {
  const app = await start(t, { hash: '#track/PSA/mock' });
  await app.find('.examcard');
  assert.equal(app.$$('.examcard').length, Object.keys(bank.PSA).length);
  app.click('#paMenuToggle');
  app.click('#paSidebar a[href="#shelf"]');
  await app.find('.q-folio');
  app.click('.flatlist a[href="#CTFL"]');
  await app.find('.qh-camp-title a[href="#modules/CTFL"]');
  assert.equal(app.window.location.hash, '#CTFL');
  assert.equal(app.$('#mv-home'), null);
  assert.equal(app.stored('pega_universal_state').activeTrack, 'CTFL');
  app.click('#paNavMock');
  await app.find('#mv-duration');
  assert.equal(app.$$('.examcard').length, Object.keys(bank.CTFL).length);
  assert.equal(app.window.location.hash, '#track/CTFL/mock');
});

test('the theme button toggles, persists and is applied before first paint on the next visit', async (t) => {
  const app = await start(t, { storage: { pega_theme: 'dark' } });
  const root = app.document.documentElement;
  const icon = () => app.$('#paThemeIcon use').getAttribute('href');
  assert.equal(root.getAttribute('data-theme'), 'dark');
  assert.equal(icon(), '#i-moon');
  app.click('#paThemeToggle');
  assert.equal(root.getAttribute('data-theme'), 'light');
  assert.equal(icon(), '#i-sun');
  assert.equal(app.window.localStorage.getItem('pega_theme'), 'light');
  app.click('#paThemeToggle');
  assert.equal(app.window.localStorage.getItem('pega_theme'), 'dark');

  const next = await start(t, { storage: { pega_theme: 'light' } });
  assert.equal(next.document.documentElement.getAttribute('data-theme'), 'light');
  assert.equal(next.$('#paThemeIcon use').getAttribute('href'), '#i-sun');
});

test('a theme or progress change made in another tab is picked up', async (t) => {
  const app = await start(t, { hash: '#PSA' });
  await app.see('All modules');
  const external = (key, value) => {
    app.window.localStorage.setItem(key, value);
    app.window.dispatchEvent(new app.window.StorageEvent('storage', { key, newValue: value }));
  };
  external('pega_theme', 'light');
  assert.equal(app.document.documentElement.getAttribute('data-theme'), 'light');
  assert.equal(app.$('#paThemeIcon use').getAttribute('href'), '#i-sun');

  const [first] = track('PSA').modules;
  external(
    'pega_lms_state',
    JSON.stringify({ userProgress: { PSA: { completedModules: [first.id], quizRecords: {} } } }),
  );
  app.go('#modules/PSA');
  await app.see(/1 of \d+ modules mastered/, '.module-completion');
});

test('on a narrow screen the menu opens as a dialog, closes, and lessons start collapsed', async (t) => {
  const app = await start(t, { mobile: true });
  const drawer = app.$('#paSidebar');
  assert.equal(drawer.inert, true);
  app.click('#paMenuToggle');
  assert.equal(drawer.getAttribute('aria-modal'), 'true');
  assert.equal(app.$('.pa-main').inert, true);
  assert.ok(app.document.body.classList.contains('quilyn-menu-open'));
  app.key('Escape', {}, app.document.activeElement);
  assert.equal(drawer.hasAttribute('aria-modal'), false);
  assert.equal(app.document.activeElement.id, 'paMenuToggle');

  const [first] = track('PSA').modules;
  app.go(`#PSA/${first.id}`);
  await app.find('.quilyn-module-details');
  assert.equal(app.$('.quilyn-module-details').open, false);
});

test('unreadable saved progress shows a warning and the app still works', async (t) => {
  const app = await start(t, {
    hash: '#PSA',
    storage: { pega_lms_state: '{broken' },
  });
  const notice = await app.find('#quilyn-storage-error');
  assert.equal(notice.getAttribute('role'), 'alert');
  assert.match(notice.textContent, /Saved progress could not be read/);
  await app.find('quilyn-summit');
});
