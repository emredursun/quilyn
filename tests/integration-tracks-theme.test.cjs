const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const registry = readJSON('data/registry.json');
const bank = readJSON('data/mock-exams.json');
const track = (id) => registry.tracks.find((t) => t.trackId === id);

const switcher = (app) => app.$('pega-track-switcher').shadowRoot;
const trigger = (app) => switcher(app).querySelector('.trigger');
const menuOpen = (app) => switcher(app).querySelector('.dropdown-menu').classList.contains('open');
const pick = (app, id) => app.click(switcher(app).querySelector(`.track-option[data-id="${id}"]`));
async function ready(app) {
  await app.waitFor(() => trigger(app), 'the track switcher');
}

test('the track switcher lists every track and opens and closes accessibly', async (t) => {
  const app = await start(t);
  await ready(app);
  assert.equal(switcher(app).querySelectorAll('.track-option').length, registry.tracks.length);
  assert.equal(trigger(app).getAttribute('aria-label'), `Learning track: ${track('PSA').trackName}`);
  assert.equal(switcher(app).querySelector('[aria-current="true"]').dataset.id, 'PSA');

  app.click(trigger(app));
  assert.ok(menuOpen(app));
  assert.equal(trigger(app).getAttribute('aria-expanded'), 'true');
  app.key('Escape', {}, trigger(app));
  assert.ok(!menuOpen(app));
  assert.equal(switcher(app).activeElement, trigger(app));

  app.click(trigger(app));
  app.click(app.document.body);
  assert.ok(!menuOpen(app));

  // Choosing the current track only closes the menu.
  app.click(trigger(app));
  pick(app, 'PSA');
  assert.ok(!menuOpen(app));
  assert.equal(app.window.location.hash, '');
});

test('opening the track selector places its options immediately after the trigger in tab order', async (t) => {
  const app = await start(t, { mobile: true });
  await ready(app);
  app.click('#paMenuToggle');
  trigger(app).focus();
  app.click(trigger(app));

  const buttons = [...switcher(app).querySelectorAll('button:not([disabled])')];
  assert.equal(buttons[0], trigger(app));
  assert.equal(buttons[1], switcher(app).querySelector('.track-option'));
  assert.ok(menuOpen(app));
  app.key('Escape', {}, buttons[1]);
  assert.ok(!menuOpen(app));
  assert.equal(switcher(app).activeElement, trigger(app));
});

test('switching track updates home, progress and the stored choice', async (t) => {
  const app = await start(t);
  await ready(app);
  for (const id of ['PBA', 'CTFL', 'TESTIM']) {
    app.click(trigger(app));
    pick(app, id);
    await app.waitFor(() => app.$('.qh-camp-title a')?.hash === '#modules/' + id, `home for ${id}`);
    assert.equal(app.window.location.hash, `#${id}`);
    app.click('.qh-camp-title a');
    await app.find('#directory .mname');
    assert.equal(app.$$('#directory .mname').length, track(id).modules.length);
    assert.equal(trigger(app).getAttribute('aria-label'), `Learning track: ${track(id).trackName}`);
    await app.see(/modules mastered/, '.module-completion');
    await app.waitFor(() => app.stored('pega_universal_state')?.activeTrack === id, 'the choice to be saved');
  }
});

test('a deep link to another track moves the switcher with it', async (t) => {
  const app = await start(t);
  await ready(app);
  app.go('#PBA');
  await app.waitFor(
    () => trigger(app).getAttribute('aria-label').endsWith(track('PBA').trackName),
    'the switcher to follow',
  );
});

test('switching track inside Mock Exams reloads that track’s banks without leaving', async (t) => {
  const app = await start(t, { hash: '#mock' });
  await ready(app);
  await app.find('.examcard');
  assert.equal(app.$$('.examcard').length, Object.keys(bank.PSA).length);
  app.click(trigger(app));
  pick(app, 'CTFL');
  await app.waitFor(
    () => app.$$('.examcard').length === Object.keys(bank.CTFL).length && app.$('#mv-duration'),
    'CTFL',
  );
  assert.equal(app.window.location.hash, '#mock');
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
  // `#home` on purpose: with an empty hash home is not re-rendered (engine.js compares
  // the missing track id, null, against '').
  const app = await start(t, { hash: '#home' });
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
