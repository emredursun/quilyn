const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const registry = readJSON('data/registry.json');
const meta = registry.tracks.find((x) => x.trackId === 'PSA').modules[0];

const lmsState = {
  userProgress: {
    PSA: {
      completedModules: [meta.id],
      quizRecords: { [meta.id]: { highScore: 90, attempts: 1, lastAttempted: null, scoreHistory: [90] } },
    },
  },
};

const isOpen = (app) => !!app.$('#pa-settings-modal.pa-modal-open');
async function openSettings(t, options) {
  const app = await start(t, options);
  app.click('#paSettingsBtn');
  await app.waitFor(() => isOpen(app), 'the settings dialog');
  return app;
}
const readBlob = (app, blob) =>
  new Promise((resolve) => {
    const reader = new app.window.FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(blob);
  });
function chooseFile(app, contents, props = {}) {
  const file = new app.window.File([contents], 'backup.json', { type: 'application/json' });
  for (const [key, value] of Object.entries(props)) Object.defineProperty(file, key, { value });
  const input = app.$('#pa-import-file');
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  input.dispatchEvent(new app.window.Event('change'));
}

test('the settings dialog traps focus and closes by button, Escape and backdrop', async (t) => {
  const app = await openSettings(t);
  const modal = app.$('#pa-settings-modal');
  assert.equal(modal.getAttribute('role'), 'dialog');
  assert.equal(modal.getAttribute('aria-label'), 'Settings');
  assert.equal(app.$('.pa-app').inert, true);
  assert.equal(app.document.activeElement.id, 'pa-settings-close');
  assert.match(
    app.text('#pa-settings-body'),
    /Export Progress.*Import Progress.*Keyboard Shortcuts.*Reset All Progress/,
  );
  assert.match(app.text('#pa-heatmap-wrap'), /Study activity will appear after your next quiz or review/);

  // Tab wraps from the last control to the first, and Shift+Tab back again.
  app.key('Tab', { shiftKey: true });
  assert.equal(app.document.activeElement.id, 'pa-reset-btn');
  app.key('Tab');
  assert.equal(app.document.activeElement.id, 'pa-settings-close');

  app.click('#pa-settings-close');
  assert.equal(isOpen(app), false);
  assert.equal(app.$('.pa-app').inert, false);

  app.click('#paSettingsBtn');
  assert.equal(isOpen(app), true);
  app.key('Escape');
  assert.equal(isOpen(app), false);

  app.click('#paSettingsBtn');
  app.click(modal);
  assert.equal(isOpen(app), false);
});

test('study activity is drawn as a twelve week heatmap', async (t) => {
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const events = Array.from({ length: 4 }, (_, i) => ({
    id: `quiz-${i}`,
    at: now.toISOString(),
    day,
    kind: 'quiz',
    track: 'PSA',
    subject: meta.id,
  }));
  const app = await openSettings(t, { storage: { quilyn_activity: { version: 1, events } } });
  assert.equal(app.$$('.pa-heatmap .pa-hm-cell').length, 84);
  const today = app.$$('.pa-heatmap .pa-hm-cell').at(-1);
  assert.equal(today.title, `${day}: 4 activities`);
  assert.ok(today.classList.contains('l2'));
});

test('export downloads the saved progress and keeps unreadable records as recovery text', async (t) => {
  const app = await openSettings(t, { storage: { pega_lms_state: lmsState, pega_theme: 'light' } });
  app.click('#pa-export-btn');
  assert.equal(app.downloads.length, 1);
  const bundle = JSON.parse(await readBlob(app, app.downloads[0]));
  assert.equal(bundle.version, 2);
  assert.equal(bundle.state.pega_theme, 'light');
  assert.deepEqual(bundle.state.pega_lms_state, lmsState);
  assert.equal(bundle.recovery, undefined);
  assert.equal(app.text('.pa-toast'), 'Progress exported successfully');

  app.window.localStorage.setItem(`pq_state_#PSA/${meta.id}`, '{broken');
  app.window.localStorage.setItem('quilyn_recovery_old', 'kept');
  app.click('#pa-export-btn');
  const second = JSON.parse(await readBlob(app, app.downloads[1]));
  assert.equal(second.recovery[`pq_state_#PSA/${meta.id}`], '{broken');
  assert.equal(second.recovery.quilyn_recovery_old, 'kept');
  assert.match(app.$$('.pa-toast').at(-1).textContent, /unreadable records as recovery text/);
});

test('import shows a preview first, can be cancelled, and applies only when confirmed', async (t) => {
  const app = await openSettings(t, { storage: { pega_theme: 'dark' } });
  const bundle = {
    version: 2,
    state: {
      pega_theme: 'light',
      pega_lms_state: lmsState,
      'pq_state_#PSA/GONE': { version: 2, answers: {} },
    },
  };
  let picked = false;
  app.$('#pa-import-file').click = () => (picked = true);
  app.click('#pa-import-trigger');
  assert.ok(picked, 'the button opens the file picker');

  chooseFile(app, JSON.stringify(bundle));
  await app.find('#pa-import-confirm');
  const preview = app.text('#pa-import-preview');
  assert.match(preview, /This file will replace 3 saved entries/);
  assert.match(preview, /1 unmatched content entries will be preserved/);
  assert.match(preview, /pega_theme — replace/);
  assert.match(preview, /pega_lms_state — add/);
  assert.equal(app.window.localStorage.getItem('pega_theme'), 'dark', 'nothing is written yet');

  app.click('#pa-import-cancel');
  assert.equal(app.$('#pa-import-preview').hidden, true);
  assert.equal(app.window.localStorage.getItem('pega_lms_state'), null);

  chooseFile(app, JSON.stringify(bundle));
  await app.waitFor(() => !app.$('#pa-import-preview').hidden, 'the preview again');
  app.click('#pa-import-confirm');
  assert.equal(app.window.localStorage.getItem('pega_theme'), 'light');
  assert.deepEqual(app.stored('pega_lms_state'), lmsState);
  assert.equal(app.navigations.length, 1, 'the app reloads');
});

for (const [name, contents, message] of [
  ['text that is not JSON', 'not json', /^Import failed: /],
  ['an old backup version', '{"version":1,"state":{}}', /Unsupported or invalid progress file/],
  ['values of the wrong shape', '{"version":2,"state":{"pega_theme":"purple"}}', /No changes were made/],
]) {
  test(`import rejects ${name} without touching saved data`, async (t) => {
    const app = await openSettings(t, { storage: { pega_theme: 'dark' } });
    chooseFile(app, contents);
    await app.waitFor(() => app.alerts.length, 'the error');
    assert.match(app.alerts[0], message);
    assert.equal(app.window.localStorage.getItem('pega_theme'), 'dark');
    assert.equal(app.navigations.length, 0);
  });
}

test('import refuses files over 20 MB', async (t) => {
  const app = await openSettings(t);
  chooseFile(app, '{}', { size: 21 * 1024 * 1024 });
  assert.deepEqual(app.alerts, ['Import failed: file is larger than 20 MB.']);
});

test('reset needs two confirmations, then removes progress and reloads', async (t) => {
  const app = await openSettings(t, {
    storage: {
      pega_lms_state: lmsState,
      [`pq_state_#PSA/${meta.id}`]: { version: 2, answers: {} },
      quilyn_recovery_old: 'x',
      unrelated_key: 'keep me',
    },
  });
  app.confirmAnswers.push(false);
  app.click('#pa-reset-btn');
  app.confirmAnswers.push(true, false);
  app.click('#pa-reset-btn');
  assert.equal(app.confirms.length, 3);
  assert.deepEqual(app.stored('pega_lms_state'), lmsState);

  app.click('#pa-reset-btn');
  assert.equal(isOpen(app), false);
  assert.equal(app.text('.pa-toast'), 'All progress reset. Reloading…');
  for (const key of ['pega_lms_state', `pq_state_#PSA/${meta.id}`, 'quilyn_recovery_old'])
    assert.equal(app.window.localStorage.getItem(key), null, key);
  assert.equal(app.window.localStorage.getItem('unrelated_key'), 'keep me');
  await app.waitFor(() => app.navigations.length === 1, 'the reload', 3000);
  assert.equal(app.window.localStorage.getItem('pega_lms_state'), null, 'nothing is written back');
});

test('browsers without offline support are told why downloads are unavailable', async (t) => {
  const app = await openSettings(t);
  assert.equal(
    app.text('#quilyn-offline-panel'),
    'Offline downloads require HTTPS or localhost and service worker support.',
  );
});
