const { startExam } = require('./helpers/exam.cjs');
// Automated accessibility check: axe-core over the main screens of the real application.
// It finds markup problems only. Layout, focus visibility and screen reader behaviour
// still need a browser and a person.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const axe = require('axe-core');
const { start } = require('./helpers/app.cjs');

const OPTIONS = {
  rules: {
    // jsdom computes no layout or painted colours, so axe cannot evaluate contrast here.
    // Token contrast is checked in tests/app-contract.test.cjs.
    'color-contrast': { enabled: false },
  },
  // jsdom never loads the exercise iframes, so there is no document inside them to check.
  iframes: false,
  resultTypes: ['violations'],
};

async function check(app, screen) {
  if (!app.window.axe) {
    // Stylesheets are not loaded: apply the one rule that decides which of a lesson tab's
    // two labels is visible, as on a wide screen.
    const style = app.document.createElement('style');
    style.textContent = '.tab-label-short { display: none; }';
    app.document.body.appendChild(style);
    // jsdom has no canvas. axe draws text to spot icon fonts, which the app does not use,
    // so answer with a context in which all text paints as ordinary text.
    app.window.HTMLCanvasElement.prototype.getContext = function () {
      return {
        canvas: this,
        measureText: (text) => ({ width: 30 * text.length }),
        fillText() {},
        clearRect() {},
        getImageData: () => ({ data: new app.window.Uint8ClampedArray([1, 1, 1, 1]) }),
      };
    };
    vm.runInContext(axe.source, app.dom.getInternalVMContext());
    // axe recognises a skip link by its off-screen position, which jsdom cannot compute.
    app.window.axe.configure({
      checks: [{ id: 'region', options: { regionMatcher: 'dialog, [role=dialog], svg, iframe, .pa-skip-link' } }],
    });
  }
  const { violations } = await app.window.axe.run(app.document, OPTIONS);
  const found = violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n` +
      v.nodes
        .slice(0, 5)
        .map((n) => `    ${n.target.join(' ')}  ${n.html.slice(0, 160)}`)
        .join('\n'),
  );
  assert.equal(found.length, 0, `${screen}:\n${found.join('\n')}`);
}

const onTrack = (activeTrack) => ({
  pega_universal_state: { activeTrack, tracks: {}, lms: { userProgress: {} }, quiz: {} },
});

test('home has no detectable accessibility violations', async (t) => {
  const app = await start(t);
  await app.find('.q-folio');
  await check(app, 'certification shelf');
  app.go('#home');
  app.click(await app.find('[data-choose-track="PSA"]'));
  await app.see('All modules');
  await check(app, 'home');
});

test('every lesson tab has no detectable accessibility violations', async (t) => {
  const app = await start(t, { hash: '#PSA/SA-M01', storage: onTrack('PSA') });
  await app.find('.pa-tabs');
  const tabs = app.$$('.pa-tabs [data-tab], .pa-tabs button, .pa-tabs a');
  assert.ok(tabs.length >= 3, 'lesson tabs were found');
  for (const tab of tabs) {
    app.click(tab);
    await app.tick(20);
    await check(app, `lesson tab ${tab.textContent.trim()}`);
  }
});

test('mock exam list, exam and results have no detectable accessibility violations', async (t) => {
  const app = await start(t, { hash: '#mock/sets', storage: onTrack('TAS1') });
  await app.find('#mv-examGrid .examcard');
  await check(app, 'mock exam list');
  await startExam(app);
  await app.waitFor(() => !app.$('#mv-exam').classList.contains('v-hide'), 'the exam');
  app.click('#mv-questions .q .opt');
  await check(app, 'mock exam in progress');
  app.click('#mv-submitBtn');
  await app.find('#mv-confirmOk');
  await check(app, 'submit confirmation');
  app.click('#mv-confirmOk');
  await app.waitFor(() => !app.$('#mv-results').classList.contains('v-hide'), 'the results');
  await check(app, 'mock exam results');
});

test('smart review has no detectable accessibility violations', async (t) => {
  // The review view keeps a hidden "Loading" section, so wait for its own button instead.
  const app = await start(t, { hash: '#review', storage: onTrack('PSA'), ready: false });
  const begin = await app.waitFor(
    () => app.$$('button').find((b) => /Review \d+ Cards/.test(b.textContent)),
    'the review dashboard',
  );
  await check(app, 'smart review dashboard');
  app.click(begin);
  await app.tick(50);
  await check(app, 'smart review card');
});

for (const [screen, hash, marker] of [
  ['study plan', '#plan', 'Study plan'],
  ['bookmarks', '#plan/bookmarks', 'Bookmarks'],
  ['attempt history', '#history', 'history'],
  ['mistakes notebook', '#mistakes', 'Mistakes'],
  ['concepts', '#library', 'Concepts'],
  ['updates', '#updates', 'new'],
]) {
  test(`${screen} has no detectable accessibility violations`, async (t) => {
    const app = await start(t, { hash });
    if (app.$('.track-choice')) app.click('[data-choose-track="PSA"]');
    await app.see(new RegExp(marker, 'i'));
    await app.waitFor(() => !/^Loading/.test(app.text()), screen);
    await app.tick(50);
    await check(app, screen);
  });
}

test('search dialog has no detectable accessibility violations', async (t) => {
  const app = await start(t);
  app.click('#paSearchBtn');
  await app.find('[role="dialog"] input');
  await check(app, 'search, empty');
  app.change('[role="dialog"] input', 'case', 'input');
  await app.tick(400);
  await check(app, 'search with results');
});

test('settings dialog has no detectable accessibility violations', async (t) => {
  const app = await start(t);
  app.click('#paSettingsBtn');
  await app.find('[role="dialog"]');
  await app.tick(50);
  await check(app, 'settings');
});
