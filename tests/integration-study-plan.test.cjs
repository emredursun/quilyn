const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const registry = readJSON('data/registry.json');
const pba = registry.tracks.find((x) => x.trackId === 'PBA');
const meta = pba.modules[0];
const data = readJSON(meta.file);
const section = data.studyGuide.find((s) => s.sectionId && s.elements.some((e) => e.type === 'concept'));
const concept = section.elements.find((e) => e.type === 'concept').term;

const storage = (extra = {}) => ({
  pega_universal_state: { activeTrack: 'PBA', tracks: {}, lms: { userProgress: {} }, quiz: {} },
  ...extra,
});
const prefs = (app) => app.stored('quilyn_study').tracks.PBA;
const localDay = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};
const record = (score) => ({ highScore: score, attempts: 1, lastAttempted: null, scoreHistory: [score] });
const plan = async (t, options = {}) => {
  const app = await start(t, { hash: '#plan', storage: storage(), ...options });
  await app.find('.sp-view');
  return app;
};

test('the plan suggests activities, saves preferences and rejects a past exam date', async (t) => {
  const app = await plan(t);
  assert.equal(app.document.title, 'Study plan — Quilyn');
  assert.match(app.text('.sp-heading'), /Study plan/);
  assert.equal(app.text('.sp-time'), '30 / 30 min');
  assert.equal(app.text('.sp-task-next h4'), meta.name);
  assert.match(app.text('.sp-outlook'), /Add an exam date/);

  app.change('#sp-minutes', '60');
  app.change('#sp-date', localDay(9));
  app.click('#sp-form button');
  assert.equal(app.text('#sp-notice'), 'Plan saved. Suggestions updated.');
  assert.equal(app.text('.sp-time'), '60 / 60 min');
  assert.match(app.text('.sp-outlook'), /600 min available across 10 calendar days at 60 min per day/);
  assert.equal(prefs(app).minutes, 60);
  assert.equal(prefs(app).examDate, localDay(9));

  app.$('#sp-date').removeAttribute('min');
  app.change('#sp-date', localDay(-3));
  app.$('#sp-form').dispatchEvent(new app.window.Event('submit', { cancelable: true }));
  assert.equal(app.text('#sp-notice'), 'Choose today or a future date.');
  assert.equal(prefs(app).examDate, localDay(9));
});

test('a suggestion can be skipped for today and restored', async (t) => {
  const app = await plan(t);
  const first = app.text('.sp-task-next h4');
  app.click('.sp-task-next [data-skip]');
  assert.equal(app.text('#sp-notice'), 'Suggestion skipped for today.');
  assert.notEqual(app.text('.sp-task-next h4'), first);
  assert.deepEqual(prefs(app).skipped.ids, [`lesson:${meta.id}`]);
  app.click('#sp-reset-skips');
  assert.equal(app.text('.sp-task-next h4'), first);
  assert.deepEqual(prefs(app).skipped.ids, []);
});

test('due cards and weak modules come first, and a passed exam date is flagged', async (t) => {
  const app = await plan(t, {
    storage: storage({
      pega_universal_state: {
        activeTrack: 'PBA',
        tracks: {
          PBA: {
            srs: { cards: { [`${meta.id}::Q1`]: { box: 1, dueDate: '2000-01-01', totalSeen: 1, totalCorrect: 0 } } },
          },
        },
        lms: {
          userProgress: { PBA: { completedModules: [], quizRecords: { [pba.modules[2].id]: record(40) } } },
        },
        quiz: {},
      },
      quilyn_study: {
        version: 1,
        tracks: {
          PBA: { examDate: '2000-01-01', minutes: 45, bookmarks: [], positions: {}, skipped: { day: null, ids: [] } },
        },
      },
    }),
  });
  assert.equal(app.text('.sp-task-next h4'), 'Scheduled review');
  assert.equal(app.$('.sp-task-next .sp-task-actions a').hash, '#track/PBA/review');
  assert.match(app.text('.sp-agenda'), /1 previously studied cards are due/);
  assert.match(app.text('.sp-outlook'), /Your saved exam date has passed/);
});

test('a finished track is offered recall practice', async (t) => {
  const done = { completedModules: pba.modules.map((m) => m.id), quizRecords: {} };
  const app = await plan(t, {
    storage: storage({
      pega_universal_state: { activeTrack: 'PBA', tracks: {}, lms: { userProgress: { PBA: done } }, quiz: {} },
      quilyn_study: {
        version: 1,
        tracks: {
          PBA: { examDate: null, minutes: 120, bookmarks: [], positions: {}, skipped: { day: null, ids: [] } },
        },
      },
    }),
  });
  assert.match(app.text('.sp-agenda'), /Full mock practice/);
  assert.ok(app.$('.sp-agenda a[href="#track/PBA/mock"]'));
  assert.match(app.text('.sp-agenda'), /Recall: /);
});

test('bookmarking a module, a section and a concept collects them under Bookmarks', async (t) => {
  const app = await start(t, { hash: `#PBA/${meta.id}`, storage: storage() });
  await app.find('#sp-bookmark');
  app.click('#sp-bookmark');
  assert.equal(app.$('#sp-bookmark').getAttribute('aria-pressed'), 'true');
  assert.equal(app.text('#sp-tool-status'), 'Saved to Bookmarks in the navigation menu.');

  app.click(`[aria-label="Save section: ${section.sectionTitle}"]`);
  assert.equal(app.text('#sp-tool-status'), 'Saved to Bookmarks.');
  app.click(`[aria-label="Save concept: ${concept}"]`);
  assert.ok(app.$(`[aria-label="Remove saved concept: ${concept}"]`));
  assert.deepEqual(prefs(app).bookmarks, [meta.id]);
  assert.equal(prefs(app).savedSections.length, 2);

  // The contents list links to each section of the lesson.
  assert.ok(app.$$('.sp-contents a').length > 0);

  app.go('#plan/bookmarks');
  await app.find('#sp-search');
  assert.equal(app.document.title, 'Bookmarks — Quilyn');
  assert.equal(app.$$('.sp-saved-card').length, 3);
  assert.equal(app.text('#sp-search-count'), '3 saved items');

  app.change('#sp-search', concept.toLowerCase(), 'input');
  assert.ok(app.$$('.sp-saved-card').some((card) => !card.hidden));
  app.change('#sp-search', 'no such thing', 'input');
  assert.equal(app.text('#sp-search-count'), '0 of 3 saved items');
  assert.equal(app.$('#sp-no-results').hidden, false);
  app.change('#sp-search', '', 'input');

  app.click('[data-remove-section]');
  assert.equal(app.text('#sp-notice'), 'Saved item removed.');
  app.click('[data-remove-section]');
  app.click('[data-remove]');
  assert.equal(app.text('#sp-notice'), 'Bookmark removed.');
  assert.match(app.text('.sp-view'), /No bookmarks yet/);
  assert.deepEqual(prefs(app).bookmarks, []);
});

test('a saved concept link focuses the concept, and removing it in the lesson works', async (t) => {
  const app = await start(t, {
    hash: `#PBA/${meta.id}/guide/${section.sectionId}/${encodeURIComponent(concept)}`,
    storage: storage(),
  });
  await app.waitFor(() => app.document.activeElement.className === 'term', 'the concept to take focus');
  assert.equal(app.document.activeElement.textContent, concept);

  app.click(`[aria-label="Save concept: ${concept}"]`);
  app.click(`[aria-label="Remove saved concept: ${concept}"]`);
  assert.equal(app.text('#sp-tool-status'), 'Removed from Bookmarks.');
  app.click('#sp-bookmark');
  app.click('#sp-bookmark');
  assert.equal(app.text('#sp-tool-status'), 'Bookmark removed.');
});

test('the lesson remembers the open tab and the plan links back to it', async (t) => {
  const app = await start(t, { hash: `#PBA/${meta.id}`, storage: storage() });
  await app.find('#sp-bookmark');
  assert.equal(app.$('#sp-resume').hidden, true);
  app.click('#tab-recap');
  app.go('#plan');
  await app.find('.sp-reading-link');
  assert.match(app.text('.sp-reading-link'), new RegExp(`${meta.name}Quick Recap`));
  assert.equal(prefs(app).positions[meta.id].tab, 'recap');

  app.click('.sp-reading-link');
  await app.find('#sp-resume');
  assert.equal(app.$('#tab-recap').getAttribute('aria-selected'), 'true', 'the tab is restored');
  app.click('#tab-guide');
  app.click('#sp-resume');
  assert.equal(app.document.activeElement.id, 'tab-recap');
});

test('the module directory filters modules by progress and groups them by topic', async (t) => {
  const [first, second] = pba.modules;
  const app = await start(t, {
    hash: `#PBA/${first.id}`,
    storage: storage({
      pega_universal_state: {
        activeTrack: 'PBA',
        tracks: {},
        lms: {
          userProgress: {
            PBA: { completedModules: [first.id], quizRecords: { [second.id]: record(20) } },
          },
        },
        quiz: {},
      },
      pega_lms_state: {
        userProgress: { PBA: { completedModules: [first.id], quizRecords: { [second.id]: record(20) } } },
      },
    }),
  });
  app.go('#modules/PBA');
  await app.find('.sp-module-status');
  const count = () => app.text('.sp-module-count');
  const total = pba.modules.length;
  assert.equal(count(), `${total} of ${total} modules`);

  app.change('.sp-module-status', 'complete');
  assert.equal(count(), `1 of ${total} modules`);
  app.change('.sp-module-status', 'review');
  assert.equal(count(), `1 of ${total} modules`);
  assert.equal(app.$('.sp-module-explanation').hidden, false);
  assert.match(app.text('.sp-module-results'), /Review suggested/);
  app.click('.sp-module-clear');
  assert.equal(count(), `${total} of ${total} modules`);

  app.change('.sp-module-view', 'topic');
  assert.equal(app.$$('.sp-module-group').length, new Set(pba.modules.map((m) => m.studyArea)).size);
  assert.ok(app.$('.sp-module-group summary'));
  app.change('.sp-module-status', 'new');
  assert.equal(count().startsWith(`${total - 2} of ${total}`), true);
});

test('if the study feature cannot be downloaded the directory and plan explain what happened', async (t) => {
  const app = await start(t, { intercept: (file) => (file === 'core/js/study-plan.js' ? 503 : undefined) });
  app.go('#modules/PSA');
  await app.see('Could not load the module index.');
  assert.equal(app.$('#directory select'), null);
  app.go('#plan');
  await app.see('Unable to load study-plan. Reopen this page to retry.');
  app.click('#paSettingsBtn');
  await app.see('Unable to load study-plan', '.pa-toast');
  assert.equal(app.$('#pa-settings-modal'), null);
});
