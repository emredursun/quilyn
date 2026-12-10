// Boots the real application in jsdom: index.html, then its scripts in document order,
// unmodified and through `vm` so coverage is attributed to the source files. Content is
// served from the repository on disk; only browser APIs jsdom lacks are stubbed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.resolve(__dirname, '../..');
const ORIGIN = 'http://localhost/';

const readText = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const readJSON = (file) => JSON.parse(readText(file));

const sources = new Map();
function source(file) {
  if (!sources.has(file)) sources.set(file, readText(file));
  return sources.get(file);
}

function memoryCaches() {
  const stores = new Map();
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const entries = stores.get(name);
    return {
      match: async (url) => entries.get(String(url))?.clone(),
      put: async (url, response) => void entries.set(String(url), response),
    };
  };
  return {
    stores,
    open,
    delete: async (name) => stores.delete(name),
    keys: async () => [...stores.keys()],
  };
}

/** A stand-in for navigator.serviceWorker with a registration the test can drive. */
function fakeServiceWorker({ waiting = false } = {}) {
  const listeners = {};
  const registrationListeners = {};
  const messages = [];
  const worker = { postMessage: (message) => messages.push(message) };
  const registration = {
    waiting: waiting ? worker : null,
    installing: null,
    addEventListener: (type, fn) => (registrationListeners[type] = fn),
  };
  return {
    messages,
    registration,
    worker,
    registrationListeners,
    listeners,
    controller: {},
    registered: [],
    ready: Promise.resolve(registration),
    register(url) {
      this.registered.push(url);
      return Promise.resolve(registration);
    },
    addEventListener: (type, fn) => (listeners[type] = fn),
  };
}

/**
 * @param {object} [options]
 * @param {string} [options.hash] initial location hash
 * @param {Record<string, unknown>} [options.storage] localStorage seed; non-strings are JSON encoded
 * @param {boolean} [options.mobile] answer `max-width` media queries with true
 * @param {(url: string) => (undefined | number | string | Error | Promise<unknown>)} [options.intercept]
 *   override a request: a number is an HTTP status, a string is a body, an Error rejects
 * @param {(window: any) => void} [options.before] runs before any application script
 * @param {boolean} [options.ready] wait for the first screen (default true)
 */
async function boot(options = {}) {
  const errors = [];
  const logged = [];
  const navigations = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => {
    if (/Not implemented: navigation/.test(error.message)) navigations.push(error.message);
    else errors.push(error.cause?.stack || error.stack || error.message);
  });
  for (const level of ['error', 'warn', 'log'])
    virtualConsole.on(level, (...args) => logged.push(args.map(String).join(' ')));

  const html = source('index.html');
  const dom = new JSDOM(html, {
    runScripts: 'outside-only',
    url: ORIGIN + (options.hash || ''),
    pretendToBeVisual: true,
    virtualConsole,
  });
  const { window } = dom;
  const { document } = window;
  const context = dom.getInternalVMContext();
  let closed = false;

  const app = {
    dom,
    window,
    document,
    errors,
    logged,
    navigations,
    requests: [],
    alerts: [],
    confirms: [],
    confirmAnswers: [],
    scripts: [],
    intercept: options.intercept || null,
    mobile: !!options.mobile,
    observers: [],
    downloads: [],
  };

  /* ── Network ─────────────────────────────────────────────────────── */
  window.fetch = async (input, init) => {
    const url = new URL(String(input), ORIGIN);
    const file = decodeURIComponent(url.pathname.slice(1));
    app.requests.push(file);
    if (init?.signal?.aborted) throw new window.DOMException('Aborted', 'AbortError');
    const override = app.intercept ? await app.intercept(file, init) : undefined;
    if (init?.signal?.aborted) throw new window.DOMException('Aborted', 'AbortError');
    if (override instanceof Error) throw override;
    let status = 200;
    let body;
    if (typeof override === 'number') {
      status = override;
      body = Buffer.from('');
    } else if (typeof override === 'string') body = Buffer.from(override);
    else {
      try {
        body = fs.readFileSync(path.join(root, file));
      } catch {
        status = 404;
        body = Buffer.from('');
      }
    }
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => body.toString('utf8'),
      // Parse inside the window so the app receives objects from its own realm.
      json: async () => window.JSON.parse(body.toString('utf8')),
      arrayBuffer: async () => new Uint8Array(body).buffer,
    };
  };

  /* ── Browser APIs jsdom does not implement ───────────────────────── */
  const define = (target, name, value) => Object.defineProperty(target, name, { configurable: true, value });
  define(window, 'crypto', webcrypto);
  define(window, 'isSecureContext', true);
  window.TextEncoder = TextEncoder;
  window.TextDecoder = TextDecoder;
  window.Response = Response;
  window.scrollTo = () => {};
  window.Element.prototype.scrollIntoView = function () {
    app.scrolledTo = this;
  };
  // jsdom has no layout: treat an element as rendered unless it, or an ancestor, is hidden.
  window.Element.prototype.getClientRects = function () {
    if (!this.isConnected) return [];
    for (let node = this; node && node.nodeType === 1; node = node.parentElement)
      if (node.hidden || node.classList.contains('v-hide') || node.style.display === 'none') return [];
    return [{}];
  };
  window.matchMedia = (query) => ({
    media: query,
    get matches() {
      return app.mobile && /max-width/.test(query);
    },
    addEventListener() {},
    removeEventListener() {},
  });
  class Observer {
    constructor(callback) {
      this.callback = callback;
      this.targets = [];
      app.observers.push(this);
    }
    observe(target) {
      this.targets.push(target);
    }
    unobserve() {}
    disconnect() {
      this.targets = [];
    }
  }
  window.IntersectionObserver = class IntersectionObserver extends Observer {};
  window.ResizeObserver = class ResizeObserver extends Observer {};
  window.alert = (message) => app.alerts.push(String(message));
  window.confirm = (message) => {
    app.confirms.push(String(message));
    return app.confirmAnswers.length ? app.confirmAnswers.shift() : true;
  };
  window.URL.createObjectURL = (blob) => {
    app.downloads.push(blob);
    return 'blob:' + ORIGIN + app.downloads.length;
  };
  window.URL.revokeObjectURL = () => {};
  window.HTMLElement.prototype.focus = (function (focus) {
    return function (...args) {
      if (!closed) focus.apply(this, args);
    };
  })(window.HTMLElement.prototype.focus);

  for (const [key, value] of Object.entries(options.storage || {}))
    window.localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));

  /* ── Scripts ─────────────────────────────────────────────────────── */
  const run = (file) => {
    app.scripts.push(file);
    vm.runInContext(source(file), context, { filename: path.join(root, file) });
  };
  // runtime.js adds <script>/<link> tags on demand; jsdom does not fetch them.
  new window.MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes) {
        if (closed || !['SCRIPT', 'LINK'].includes(node.tagName)) continue;
        const url = new URL(node.getAttribute('src') || node.getAttribute('href'), ORIGIN);
        const file = url.pathname.slice(1);
        const failure = app.intercept?.(file);
        if (failure !== undefined) {
          node.onerror?.(new window.Event('error'));
          continue;
        }
        if (node.tagName === 'SCRIPT') run(file);
        node.onload?.(new window.Event('load'));
      }
  }).observe(document.head, { childList: true });

  options.before?.(window, app);
  for (const script of document.querySelectorAll('script[src]'))
    run(new URL(script.getAttribute('src'), ORIGIN).pathname.slice(1));

  /* ── Helpers for tests ───────────────────────────────────────────── */
  app.$ = (selector, scope = document) => scope.querySelector(selector);
  app.$$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  app.text = (selector = '#paContent') => {
    const el = app.$(selector);
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  };
  app.waitFor = async (condition, label = String(condition), timeout = 5000) => {
    const end = Date.now() + timeout;
    for (;;) {
      const value = condition();
      if (value) return value;
      if (Date.now() > end)
        assert.fail(
          `Timed out waiting for ${label}\nScreen: ${app.text().slice(0, 600)}\nErrors: ${errors.join('\n')}`,
        );
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };
  app.find = (selector, label) => app.waitFor(() => app.$(selector), label || selector);
  app.see = (pattern, selector = '#paContent') =>
    app.waitFor(
      () => (typeof pattern === 'string' ? app.text(selector).includes(pattern) : pattern.test(app.text(selector))),
      `${selector} to show ${pattern}`,
    );
  app.tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
  app.click = (target) => {
    const el = typeof target === 'string' ? app.$(target) : target;
    assert.ok(el, `Nothing to click: ${target}`);
    el.click();
    return el;
  };
  app.button = (label, scope = document) => {
    const found = app
      .$$('button, a', scope)
      .find((el) => (typeof label === 'string' ? el.textContent.trim() === label : label.test(el.textContent.trim())));
    assert.ok(found, `No button or link labelled ${label}`);
    return found;
  };
  app.change = (target, value, type = 'change') => {
    const el = typeof target === 'string' ? app.$(target) : target;
    assert.ok(el, `No field: ${target}`);
    el.value = value;
    el.dispatchEvent(new window.Event(type, { bubbles: true }));
    return el;
  };
  app.key = (key, init = {}, target = document.activeElement || document.body) => {
    const event = new window.KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      composed: true,
      ...init,
    });
    target.dispatchEvent(event);
    return event;
  };
  app.go = (hash) => {
    window.location.hash = hash;
  };
  app.stored = (key) => JSON.parse(window.localStorage.getItem(key));
  /** Shift the clock the application sees. */
  app.advanceClock = (ms) => {
    const now = window.Date.now;
    window.Date.now = () => now() + ms;
  };
  app.close = () => {
    if (closed) return;
    closed = true;
    window.close();
    assert.deepEqual(errors, [], 'the application threw');
  };

  if (options.ready !== false) {
    // Registry loaded and the first route rendered something other than a loading message.
    await app.waitFor(() => window.QuilynRegistry, 'the registry');
    await app.waitFor(() => !/^(Initializing|Loading)/.test(app.text()), 'the first screen');
  }
  return app;
}

/** Boot and close automatically when the test ends. */
async function start(t, options) {
  const app = await boot(options);
  t.after(() => app.close());
  return app;
}

module.exports = { boot, start, memoryCaches, fakeServiceWorker, readJSON, readText, root };
