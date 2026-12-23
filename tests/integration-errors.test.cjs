const { startExam } = require('./helpers/exam.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, fakeServiceWorker, readJSON } = require('./helpers/app.cjs');

const registry = readJSON('data/registry.json');
const meta = registry.tracks.find((x) => x.trackId === 'PSA').modules[0];
const failing = (target) => (file) => (file === target ? 503 : undefined);

test('if the course list cannot be loaded the screen explains why', async (t) => {
  const app = await start(t, { ready: false, intercept: failing('data/registry.json') });
  await app.see('Could not load data/registry.json');
  assert.match(app.text(), /Content unavailable \(503\)/);
});

test('a lesson that fails to load can be retried', async (t) => {
  const app = await start(t, { intercept: failing(meta.file) });
  app.go(`#PSA/${meta.id}`);
  await app.find('#quilyn-retry-module');
  assert.equal(app.$('.pa-empty').getAttribute('role'), 'alert');
  assert.match(app.text(), /This module is unavailable/);
  app.intercept = null;
  app.click('#quilyn-retry-module');
  await app.find('.pa-tabs');
});

for (const [name, hash, file] of [
  ['home', '#home', 'core/js/home-view.js'],
  ['library', '#library', 'core/js/library.js'],
]) {
  test(`the ${name} screen reports a feature that fails to download`, async (t) => {
    const app = await start(t, {
      hash,
      ready: false,
      storage: { pega_universal_state: { activeTrack: 'PSA', tracks: {}, lms: { userProgress: {} }, quiz: {} } },
      intercept: failing(file),
    });
    await app.see(`Unable to load ${file.slice(8, -3)}. Reopen this page to retry.`);
    app.intercept = null;
    app.go('#PSA');
    app.go(hash);
    await app.waitFor(() => app.$('#paContent h2'), `${name} after retrying`);
  });
}

test('an exercise whose script is unknown is labelled unavailable', async (t) => {
  const withExercise = registry.tracks
    .find((x) => x.trackId === 'PSA')
    .modules.find((m) => JSON.stringify(readJSON(m.file)).includes('"type":"interactive"'));
  const app = await start(t, {
    intercept: (file) => (file === 'data/interactive-manifest.json' ? '{}' : undefined),
  });
  app.go(`#PSA/${withExercise.id}`);
  await app.waitFor(
    () => app.$('iframe.pa-interactive')?.title === 'Exercise unavailable. Connect and reload this module.',
    'the fallback title',
  );
});

test('only safe links survive content loading', async (t) => {
  const app = await start(t);
  const { safeUrl, cleanContent } = app.window.QuilynRuntime;
  assert.equal(safeUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeUrl('learn/'), 'http://localhost/learn/');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('http://elsewhere.example/'), '');
  assert.equal(safeUrl('http://['), '');
  assert.equal(cleanContent({ items: [{ url: 'javascript:alert(1)' }] }).items[0].url, '');
});

async function withWorker(t, worker, options) {
  const app = await start(t, {
    before(window) {
      Object.defineProperty(window.navigator, 'serviceWorker', { value: worker });
    },
    ...options,
  });
  return app;
}

test('a waiting app update is offered, held back during an exam, then applied', async (t) => {
  const worker = fakeServiceWorker({ waiting: true });
  const app = await withWorker(t, worker, { hash: '#mock/sets' });
  await app.find('#quilyn-update');
  app.click(await app.find('[data-choose-track="PSA"]'));
  assert.deepEqual(worker.registered, ['sw.js']);
  assert.match(app.text('#quilyn-update'), /An app update is ready/);

  await app.find('.examcard');
  await startExam(app);
  app.click('#quilyn-update button');
  assert.match(app.text('#quilyn-update'), /Return to the exam list before updating/);
  assert.deepEqual(worker.messages, []);

  app.go('#home');
  await app.see('All modules');
  app.click('#quilyn-update button');
  assert.equal(worker.messages[0].type, 'ACTIVATE_UPDATE');
  worker.listeners.controllerchange();
  assert.equal(app.navigations.length, 1, 'the page reloads once the new worker takes over');
});

test('an update found while the app is open is offered once installed', async (t) => {
  const worker = fakeServiceWorker();
  const app = await withWorker(t, worker);
  await app.waitFor(() => worker.registrationListeners.updatefound, 'registration');
  assert.equal(app.$('#quilyn-update'), null);

  let onState;
  const installing = { state: 'installing', addEventListener: (type, fn) => (onState = fn) };
  worker.registration.installing = installing;
  worker.registrationListeners.updatefound();
  worker.registration.waiting = worker.worker;
  installing.state = 'installed';
  onState();
  assert.ok(app.$('#quilyn-update'));
  onState();
  assert.equal(app.$$('#quilyn-update').length, 1);
});

test('a failed service worker registration is logged and the app carries on', async (t) => {
  const worker = fakeServiceWorker();
  worker.register = () => Promise.reject(new Error('blocked'));
  const app = await withWorker(t, worker);
  await app.waitFor(() => app.logged.some((line) => line.includes('"event":"sw-registration-failed"')), 'the log line');
  await app.find('.q-folio');
});

test('the sticky header height is published for in-page tabs, including after resize', async (t) => {
  const app = await start(t);
  const height = () => app.document.documentElement.style.getPropertyValue('--pa-topbar-h');
  const topbar = app.$('.pa-topbar');
  Object.defineProperty(topbar, 'offsetHeight', { configurable: true, value: 64 });
  topbar.style.position = 'sticky';
  app.window.dispatchEvent(new app.window.Event('resize'));
  assert.equal(height(), '64px');
  topbar.style.position = 'static';
  app.observers.find((o) => o.targets.includes(topbar)).callback([]);
  assert.equal(height(), '0px');
});

test('local diagnostics load only when asked for on localhost', async (t) => {
  const app = await start(t, {
    hash: '?diagnostics=1',
    intercept: (file) => (file === 'tools/diagnostics.js' ? 404 : undefined),
  });
  assert.ok(app.$('script[src="tools/diagnostics.js"]'));
});
