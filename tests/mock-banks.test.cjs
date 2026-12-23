const { startExam } = require('./helpers/exam.cjs');
// The mock exam bank is authored as one file and shipped as one file per track, so that
// a first visit does not download every track's exams.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { start, readJSON, readText } = require('./helpers/app.cjs');

const bank = readJSON('data/mock-exams.json');
const trackIds = readJSON('data/registry.json').tracks.map((t) => t.trackId);
const onTrack = (activeTrack) => ({
  pega_universal_state: { activeTrack, tracks: {}, lms: { userProgress: {} }, quiz: {} },
});
const mockRequests = (app) => app.requests.filter((file) => file.includes('mock-exams'));

test('the generated per-track files match the authoring source exactly', () => {
  const ids = new Set([...trackIds, ...Object.keys(bank)]);
  assert.deepEqual(fs.readdirSync('data/mock-exams').sort(), [...ids].map((id) => `${id}.json`).sort());
  for (const id of ids) assert.deepEqual(readJSON(`data/mock-exams/${id}.json`), { [id]: bank[id] || {} }, id);
});

test('each offline package holds its own exam file and no other', () => {
  for (const track of readJSON('data/content-manifest.json').tracks)
    assert.deepEqual(
      track.files.map((f) => f.path).filter((p) => p.includes('mock-exams')),
      [`data/mock-exams/${track.id}.json`],
    );
});

test('a first visit downloads no exams; Mock Exams loads only the active track', async (t) => {
  const app = await start(t);
  await app.find('.q-folio');
  assert.deepEqual(mockRequests(app), []);
  app.click('#paContent button[data-view="list"]');
  app.click(await app.find('.flatlist a[href="#PSA"]'));
  await app.see('All modules');
  assert.deepEqual(mockRequests(app), []);
  app.click('#paNavMock');
  app.click(await app.find('#mv-browse'));
  await app.find('#mv-examGrid .examcard');
  assert.deepEqual(mockRequests(app), ['data/mock-exams/PSA.json']);
});

test('saved exams keep the content signature they had with the single file', async (t) => {
  const app = await start(t, { hash: '#mock/sets', storage: onTrack('TAS1') });
  await app.find('#mv-examGrid .examcard');
  await startExam(app);
  const key = 'pegaMock_TAS1_Mock Exam 1';
  await app.waitFor(() => app.stored(key), 'the saved session');
  // Round trip through the window so both sides are plain objects of the same realm.
  const source = app.window.JSON.parse(JSON.stringify(bank.TAS1['Mock Exam 1']));
  assert.equal(app.stored(key).signature, app.window.QuilynJournal.bankSignature('TAS1', 'Mock Exam 1', source));
});

/* ── Service worker ───────────────────────────────────────────────── */
const SCOPE = 'https://example.test/quilyn/';

/** Runs sw.js with an in-memory CacheStorage and a network that can be switched off. */
function worker() {
  const stores = new Map();
  const added = [];
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      const url = (key) => (typeof key === 'string' ? key : key.url);
      return {
        match: async (key) => entries.get(url(key))?.clone(),
        put: async (key, response) => void entries.set(url(key), response),
        keys: async () => [...entries.keys()].map((u) => new Request(u)),
        addAll: async (requests) => void added.push(...requests.map((r) => r.url)),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
  };
  const handlers = {};
  const network = { online: true };
  const self = {
    location: { origin: 'https://example.test' },
    registration: { scope: SCOPE },
    clients: { claim: async () => {} },
    addEventListener: (type, fn) => (handlers[type] = fn),
  };
  vm.runInNewContext(readText('sw.js'), {
    self,
    caches,
    URL,
    Request,
    Response,
    console,
    fetch: async (request) => {
      if (!network.online) throw new TypeError('offline');
      return new Response(readText(new URL(request.url).pathname.replace('/quilyn/', '')));
    },
  });
  async function lifecycle(type) {
    const waits = [];
    handlers[type]({ waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  }
  async function get(file) {
    const waits = [];
    let response;
    handlers.fetch({
      request: { url: SCOPE + file, method: 'GET', mode: 'cors' },
      respondWith: (p) => (response = p),
      waitUntil: (p) => waits.push(p),
    });
    const result = await response;
    await Promise.all(waits);
    return result;
  }
  const save = async (cache, file, body) =>
    (await caches.open(cache)).put(new Request(SCOPE + file), new Response(body));
  return { added, caches, stores, network, lifecycle, get, save };
}

test('the service worker precache holds no mock exam file', async () => {
  const sw = worker();
  await sw.lifecycle('install');
  assert.ok(sw.added.includes(SCOPE + 'data/registry.json'), 'the precache list was read');
  assert.deepEqual(
    sw.added.filter((url) => url.includes('mock-exams')),
    [],
  );
});

test('the search index is fetched on first use, then works offline and survives an update', async () => {
  const sw = worker();
  await sw.lifecycle('install');
  assert.equal(sw.added.includes(SCOPE + 'data/library-index.json'), false);
  await sw.save('quilyn-v245', 'data/library-index.json', '{"entries":[]}');
  await sw.lifecycle('activate');
  sw.network.online = false;
  assert.deepEqual(await (await sw.get('data/library-index.json')).json(), { entries: [] });
});

test('a visited track keeps working offline; an unvisited one says it is not downloaded', async () => {
  const sw = worker();
  await sw.get('data/mock-exams/PBA.json');
  sw.network.online = false;
  const visited = await sw.get('data/mock-exams/PBA.json');
  assert.deepEqual(await visited.json(), { PBA: bank.PBA });
  assert.equal((await sw.get('data/mock-exams/PSA.json')).status, 503);
});

test('a track downloaded by an earlier version still has its exams offline', async () => {
  const sw = worker();
  await sw.save('quilyn-package-PBA-old', 'data/mock-exams.json', JSON.stringify(bank));
  await sw.save(
    'quilyn-package-index',
    'data/offline-packages',
    JSON.stringify({ PBA: { cache: 'quilyn-package-PBA-old' } }),
  );
  sw.network.online = false;
  const response = await sw.get('data/mock-exams/PBA.json');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { PBA: bank.PBA });
  assert.equal((await sw.get('data/mock-exams/NONE.json')).status, 503);
});

test('an app update keeps the exam files already on the device and drops the rest', async () => {
  const sw = worker();
  await sw.save('quilyn-v243', 'data/mock-exams.json', JSON.stringify(bank));
  await sw.save('quilyn-v243', 'data/mock-exams/PBA.json', JSON.stringify({ PBA: bank.PBA }));
  await sw.save('quilyn-v243', 'core/js/engine.js', 'old');
  await sw.lifecycle('activate');
  assert.equal(sw.stores.has('quilyn-v243'), false);
  const [current] = [...sw.stores.keys()].filter((name) => /^quilyn-v\d+$/.test(name));
  assert.deepEqual(
    [...sw.stores.get(current).keys()].sort(),
    [SCOPE + 'data/mock-exams.json', SCOPE + 'data/mock-exams/PBA.json'].sort(),
  );
  sw.network.online = false;
  assert.deepEqual(await (await sw.get('data/mock-exams/PSA.json')).json(), { PSA: bank.PSA });
});
