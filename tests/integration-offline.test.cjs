const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { start, memoryCaches, fakeServiceWorker, readText } = require('./helpers/app.cjs');

const sha = (text) => createHash('sha256').update(text).digest('hex');
const FILES = ['data/registry.json', 'core/js/config.js'];

/** A small manifest with true checksums, so the test does not depend on the published one. */
function manifest(version = 'v1') {
  const files = FILES.map((path) => ({ path, sha256: sha(readText(path)) }));
  return {
    version: 1,
    tracks: ['PSA', 'PBA'].map((id) => ({ id, name: `${id} pack`, version, bytes: 2500000, modules: 2, files })),
  };
}

async function openPanel(t, { caches = memoryCaches(), content = manifest(), intercept, locks } = {}) {
  const app = await start(t, {
    intercept: (file, init) => {
      if (file === 'data/content-manifest.json') return JSON.stringify(content);
      return intercept?.(file, init);
    },
    before(window) {
      window.caches = caches;
      Object.defineProperty(window.navigator, 'serviceWorker', { value: fakeServiceWorker() });
      Object.defineProperty(window.navigator, 'storage', {
        value: { estimate: async () => ({ usage: 1500000, quota: 500000000 }) },
      });
      if (locks) Object.defineProperty(window.navigator, 'locks', { value: locks });
    },
  });
  app.click('#paSettingsBtn');
  await app.find('#quilyn-offline-download');
  await app.see('Browser storage', '#quilyn-offline-panel');
  app.caches = caches;
  return app;
}
const status = (app) => app.text('#quilyn-offline-status');
const info = (app) => app.text('#quilyn-offline-info');
async function download(app, expected) {
  app.click('#quilyn-offline-download');
  await app.see(expected, '#quilyn-offline-status');
  await app.waitFor(() => !app.$('#quilyn-offline-download').disabled, 'the download to finish');
}

test('a track downloads, is reported ready, survives reopening and can be removed', async (t) => {
  const app = await openPanel(t);
  assert.equal(app.$('#quilyn-offline-track').value, 'PSA');
  assert.equal(info(app), '2 modules · 2.50 MB content · Not downloaded');
  assert.equal(app.$('#quilyn-offline-remove').disabled, true);
  assert.match(app.text('#quilyn-offline-storage'), /1\.5 MB used of approximately 500 MB/);

  await download(app, 'Offline ready: 2 modules, mock bank and review questions.');
  assert.match(info(app), /Offline ready$/);
  assert.equal(app.$('#quilyn-offline-cancel').hidden, true);
  const cache = app.caches.stores.get('quilyn-package-PSA-v1');
  assert.deepEqual(
    [...cache.keys()],
    FILES.map((path) => `http://localhost/${path}`),
  );

  await download(app, 'Already up to date.');

  app.change('#quilyn-offline-track', 'PBA');
  assert.match(info(app), /Not downloaded$/);
  app.change('#quilyn-offline-track', 'PSA');

  app.click('#quilyn-offline-remove');
  await app.see('Downloaded package removed. Learning progress is kept.', '#quilyn-offline-status');
  assert.match(info(app), /Not downloaded$/);
  assert.equal(app.caches.stores.has('quilyn-package-PSA-v1'), false);
});

test('a newer version is offered as an update and replaces the old package', async (t) => {
  const caches = memoryCaches();
  const first = await openPanel(t, { caches });
  await download(first, 'Offline ready');

  const app = await openPanel(t, { caches, content: manifest('v2') });
  assert.match(info(app), /Update available$/);
  await download(app, 'Offline ready: 2 modules');
  assert.equal(caches.stores.has('quilyn-package-PSA-v1'), false);
  assert.equal(caches.stores.has('quilyn-package-PSA-v2'), true);
});

test('package changes are serialised through the Web Locks API when it exists', async (t) => {
  const requested = [];
  const locks = {
    request: async (name, run) => {
      requested.push(name);
      return run();
    },
  };
  const app = await openPanel(t, { locks });
  await download(app, 'Offline ready');
  app.click('#quilyn-offline-remove');
  await app.see('Downloaded package removed', '#quilyn-offline-status');
  assert.deepEqual(requested, ['quilyn-offline-packages', 'quilyn-offline-packages']);
});

for (const [name, response, message] of [
  ['a server error', 503, 'Download unavailable. Connect and try again.'],
  ['content that changed on the server', 'tampered', 'Content changed during download. Reload the app and try again.'],
  ['a dropped connection', new TypeError('Failed to fetch'), 'Failed to fetch'],
]) {
  test(`${name} fails the download and leaves nothing half saved`, async (t) => {
    let broken = true;
    const app = await openPanel(t, {
      intercept: (file) => (broken && file === 'core/js/config.js' ? response : undefined),
    });
    await download(app, message);
    assert.match(info(app), /Not downloaded$/);
    assert.equal(app.caches.stores.has('quilyn-package-PSA-v1'), false);

    broken = false;
    await download(app, 'Offline ready');
    assert.match(info(app), /Offline ready$/);
  });
}

test('a download can be cancelled', async (t) => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const app = await openPanel(t, {
    intercept: (file) => (file === 'core/js/config.js' ? held.then(() => undefined) : undefined),
  });
  app.click('#quilyn-offline-download');
  await app.see('Downloading 2 / 2', '#quilyn-offline-status');
  assert.equal(app.$('#quilyn-offline-track').disabled, true);
  assert.equal(app.$('#quilyn-offline-cancel').hidden, false);
  app.click('#quilyn-offline-cancel');
  release();
  await app.see('Download cancelled.', '#quilyn-offline-status');
  await app.waitFor(() => !app.$('#quilyn-offline-download').disabled, 'the controls to return');
  assert.equal(status(app), 'Download cancelled.');
  assert.equal(app.caches.stores.has('quilyn-package-PSA-v1'), false);
});

test('a package that cannot be removed reports it', async (t) => {
  const caches = memoryCaches();
  const app = await openPanel(t, { caches });
  await download(app, 'Offline ready');
  caches.delete = async () => {
    throw new Error('storage locked');
  };
  app.click('#quilyn-offline-remove');
  await app.see('The download could not be removed. Try again.', '#quilyn-offline-status');
});

test('a package with an evicted file is no longer reported as ready', async (t) => {
  const caches = memoryCaches();
  const first = await openPanel(t, { caches });
  await download(first, 'Offline ready');
  caches.stores.get('quilyn-package-PSA-v1').delete('http://localhost/core/js/config.js');
  const app = await openPanel(t, { caches });
  assert.match(info(app), /Not downloaded$/);
});

test('without the content list the panel explains that offline settings are unavailable', async (t) => {
  const app = await start(t, {
    intercept: (file) => (file === 'data/content-manifest.json' ? 500 : undefined),
    before(window) {
      window.caches = memoryCaches();
      Object.defineProperty(window.navigator, 'serviceWorker', { value: fakeServiceWorker() });
    },
  });
  app.click('#paSettingsBtn');
  await app.see('Offline settings unavailable. Connect and reopen Settings.', '#pa-settings-body');
});
