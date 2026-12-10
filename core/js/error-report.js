/* Opt-in error reports. Nothing is sent unless the learner switches it on in Settings
   and the build has a Sentry DSN. A report holds the error, code locations, the release
   and the screen type. It never holds progress, answers, storage contents or full URLs. */
(function (global) {
  'use strict';

  var KEY = 'quilyn_error_reports';
  var MAX_PER_SESSION = 5;
  var sent = 0;
  /** @type {Record<string, boolean>} */
  var seen = {};

  function config() {
    return global.QuilynConfig || { environment: 'development', release: 'dev', errorDsn: '' };
  }

  /** @param {string} dsn */
  function endpoint(dsn) {
    var m = /^https:\/\/([a-f0-9]+)@([a-z0-9.-]+)\/(\d+)$/i.exec(dsn || '');
    return m ? 'https://' + m[2] + '/api/' + m[3] + '/envelope/?sentry_version=7&sentry_key=' + m[1] : '';
  }

  function enabled() {
    try {
      return global.localStorage.getItem(KEY) === 'on';
    } catch (e) {
      return false;
    }
  }

  /** @param {boolean} on */
  function setEnabled(on) {
    try {
      if (on) global.localStorage.setItem(KEY, 'on');
      else global.localStorage.removeItem(KEY);
    } catch (e) {
      /* Storage is unavailable: reporting stays off. */
    }
  }

  /** Remove query strings, fragments and anything shaped like an email address. */
  /** @param {unknown} value */
  function scrub(value) {
    return String(value)
      .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s):]*/g, '$1')
      .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, '[email]')
      .slice(0, 300);
  }

  /** @param {string} stack */
  function frames(stack) {
    return stack
      .split('\n')
      .map(function (line) {
        var m = /(?:at (?:(.+?) \()?|(.*?)@)(\S+?):(\d+):(\d+)\)?$/.exec(line.trim());
        if (!m) return null;
        return {
          function: m[1] || m[2] || '?',
          filename: scrub(m[3]),
          lineno: Number(m[4]),
          colno: Number(m[5]),
        };
      })
      .filter(Boolean)
      .slice(0, 20)
      .reverse();
  }

  function screenName() {
    var first = String((global.location && global.location.hash) || '')
      .slice(1)
      .split('/')[0];
    if (!first) return 'home';
    return /^(home|plan|mock|review|history|library)$/.test(first) ? first : 'lesson';
  }

  /** @param {unknown} error */
  function report(error) {
    var url = endpoint(config().errorDsn);
    if (!url || !enabled() || sent >= MAX_PER_SESSION || !global.fetch) return false;
    var isError = !!error && typeof error === 'object' && 'message' in error;
    var e = /** @type {{name?: string, message?: string, stack?: string}} */ (isError ? error : {});
    var message = scrub(isError ? e.message : error);
    var type = scrub(e.name || 'Error');
    if (seen[type + message]) return false;
    seen[type + message] = true;
    sent++;
    var id = '';
    while (id.length < 32) id += Math.floor(Math.random() * 16).toString(16);
    var event = {
      event_id: id,
      timestamp: Date.now() / 1000,
      platform: 'javascript',
      level: 'error',
      release: config().release,
      environment: config().environment,
      tags: { screen: screenName() },
      exception: { values: [{ type: type, value: message, stacktrace: { frames: frames(String(e.stack || '')) } }] },
    };
    var body = JSON.stringify({ event_id: id }) + '\n{"type":"event"}\n' + JSON.stringify(event);
    global.fetch(url, { method: 'POST', body: body, keepalive: true, credentials: 'omit' }).catch(function () {
      /* A failed report must never create another error. */
    });
    return true;
  }

  /** Settings panel. Stays empty when this build has nowhere to send reports. */
  /** @param {HTMLElement | null} host */
  function render(host) {
    if (!host || !endpoint(config().errorDsn)) return;
    host.innerHTML =
      '<div class="pa-settings-section"><h4>Error reports</h4>' +
      '<p>Optional. When on, app crashes are sent to Sentry with the error text, code location, app version and screen type. ' +
      'Your progress and answers are never included.</p>' +
      '<label><input type="checkbox"' +
      (enabled() ? ' checked' : '') +
      '> Send anonymous error reports</label></div>';
    var box = host.querySelector('input');
    if (box)
      box.addEventListener('change', function () {
        setEnabled(!!box && box.checked);
      });
  }

  global.addEventListener('error', function (e) {
    report(e.error || e.message);
  });
  global.addEventListener('unhandledrejection', function (e) {
    report(e.reason);
  });

  global.QuilynErrors = { report: report, render: render, enabled: enabled, setEnabled: setEnabled };
})(window);
