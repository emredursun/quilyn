const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.resolve('core/js/error-report.js');
const source = fs.readFileSync(file, 'utf8');
const DSN = 'https://0123abc@o1.ingest.sentry.io/42';

function load({ dsn = DSN, stored = null, hash = '#PSA/SA-M01', storageThrows = false } = {}) {
  const calls = [];
  const lines = [];
  const write = (level) => (line) => lines.push({ level, line });
  const listeners = {};
  const storage = new Map(stored ? [['quilyn_error_reports', stored]] : []);
  const guard = () => {
    if (storageThrows) throw new Error('blocked');
  };
  const window = {
    QuilynConfig: { environment: 'production', release: 'abc123', errorDsn: dsn },
    location: { hash },
    localStorage: {
      getItem: (k) => (guard(), storage.get(k) ?? null),
      setItem: (k, v) => (guard(), storage.set(k, v)),
      removeItem: (k) => (guard(), storage.delete(k)),
    },
    fetch: (url, options) => {
      calls.push({ url, options });
      return Promise.reject(new Error('offline'));
    },
    addEventListener: (type, fn) => (listeners[type] = fn),
  };
  const console = { warn: write('warn'), error: write('error') };
  vm.runInNewContext(source, { window, console }, { filename: file });
  return { api: window.QuilynErrors, log: window.QuilynLog, calls, lines, listeners, storage };
}
const event = (call) => JSON.parse(call.options.body.split('\n')[2]);

test('nothing is sent until the learner opts in', () => {
  const { api, calls, listeners } = load();
  listeners.error({ error: new Error('boom') });
  assert.equal(calls.length, 0);
  api.setEnabled(true);
  listeners.error({ error: new Error('boom') });
  assert.equal(calls.length, 1);
  api.setEnabled(false);
  assert.equal(api.report(new Error('other')), false);
});

test('nothing is sent when the build has no DSN', () => {
  const { api, calls } = load({ dsn: '', stored: 'on' });
  assert.equal(api.report(new Error('boom')), false);
  assert.equal(calls.length, 0);
});

test('reports carry release and screen type but no email, query string or lesson id', () => {
  const { api, calls } = load({ stored: 'on' });
  const error = new Error('failed for a.person@example.com at https://x.test/data/a.json?token=1');
  error.stack = 'Error\n    at render (https://x.test/core/js/engine.js?v=1:10:5)';
  api.report(error);
  assert.match(calls[0].url, /^https:\/\/o1\.ingest\.sentry\.io\/api\/42\/envelope\//);
  assert.equal(calls[0].options.credentials, 'omit');
  const body = event(calls[0]);
  assert.equal(body.release, 'abc123');
  assert.equal(body.tags.screen, 'lesson');
  assert.doesNotMatch(calls[0].options.body, /a\.person|token=1|SA-M01|\?v=1/);
  assert.equal(body.exception.values[0].stacktrace.frames[0].lineno, 10);
});

test('duplicates are dropped and a session sends at most five reports', () => {
  const { api, calls, listeners } = load({ stored: 'on', hash: '' });
  api.report(new Error('same'));
  api.report(new Error('same'));
  assert.equal(calls.length, 1);
  listeners.unhandledrejection({ reason: 'a plain rejection' });
  for (let i = 0; i < 10; i++) api.report(new Error('n' + i));
  assert.equal(calls.length, 5);
  assert.equal(event(calls[0]).tags.screen, 'home');
});

test('blocked storage keeps reporting off without throwing', () => {
  const { api, calls } = load({ storageThrows: true });
  api.setEnabled(true);
  assert.equal(api.enabled(), false);
  assert.equal(api.report(new Error('boom')), false);
  assert.equal(calls.length, 0);
});

test('settings offers the switch only when reports can be sent', () => {
  const on = [];
  const box = { checked: false, addEventListener: (_, fn) => on.push(fn) };
  const host = { innerHTML: '', querySelector: () => box };
  load({ dsn: '' }).api.render(host);
  assert.equal(host.innerHTML, '');
  const { api, storage } = load();
  api.render(host);
  assert.match(host.innerHTML, /Send error reports/);
  box.checked = true;
  on[0]();
  assert.equal(storage.get('quilyn_error_reports'), 'on');
  api.render(null);
});

const logged = (entry) => JSON.parse(entry.line.replace(/^quilyn /, ''));

test('the logger writes one structured line with level, event, release and scrubbed context', () => {
  const { log, lines, calls } = load({ stored: 'on' });
  log('warn', 'module-load-failed', { module: 'SA-M01', who: 'a.person@example.com' }, new Error('offline'));
  assert.equal(lines.length, 1);
  assert.equal(lines[0].level, 'warn');
  assert.deepEqual(logged(lines[0]), {
    level: 'warn',
    event: 'module-load-failed',
    release: 'abc123',
    context: { module: 'SA-M01', who: '[email]' },
    error: 'offline',
  });
  assert.equal(calls.length, 0, 'warnings are never sent');
});

test('logged errors become reports only after opt-in, named by event and without the context', () => {
  const off = load();
  off.log('error', 'store-listener-failed', {}, new Error('boom'));
  assert.equal(off.lines.length, 1);
  assert.equal(off.calls.length, 0);

  const on = load({ stored: 'on' });
  on.log('error', 'mock-exam-load-failed', { track: 'PRIVATE-TRACK' }, new Error('boom'));
  assert.equal(on.lines[0].level, 'error');
  assert.equal(on.calls.length, 1);
  assert.equal(event(on.calls[0]).tags.event, 'mock-exam-load-failed');
  assert.doesNotMatch(on.calls[0].options.body, /PRIVATE-TRACK/);
  on.log('error', 'storage-write-failed');
  assert.equal(event(on.calls[1]).exception.values[0].value, 'storage-write-failed');
});
