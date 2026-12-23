const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const registry = readJSON('data/registry.json');
const track = (id) => registry.tracks.find((t) => t.trackId === id);

test('the SSA applied review opens from the track with its study guide and practice quiz', async (t) => {
  const app = await start(t, { hash: '#PSSA' });
  app.click(await app.find('.qh-camp-title a'));
  const card = '#directory a[href="#PSSA/SSA-M26/overview"]';
  await app.find(card);
  app.click(card);
  app.click(await app.find('.chapter-line[href$="/guide"]'));
  await app.find('#tab-quiz');

  const meta = track('PSSA').modules.find((module) => module.id === 'SSA-M26');
  const lesson = readJSON(meta.file);
  assert.equal(app.document.title, `${lesson.moduleTitle} — Quilyn`);
  assert.match(app.text('#v-guide'), /System Administration/i);
  assert.match(app.text('#v-guide'), /User Experience/i);

  app.click('#tab-quiz');
  assert.equal(app.$$('#paQuizMount .pa-q').length, lesson.practiceQuiz.length);
});

test('the study path links to a separate directory for the active track', async (t) => {
  const app = await start(t, { hash: '#PSA' });
  const psa = track('PSA');
  await app.find('quilyn-summit');
  assert.match(app.text('.chapter-caption'), new RegExp(psa.modules[0].name));
  assert.equal(app.$('#directory'), null);
  assert.equal(app.$('#paTrackStudy').getAttribute('aria-current'), 'page');
  assert.equal(app.text('#paCrumbs'), psa.trackName);
  app.click('.qh-camp-title a');
  await app.find('#directory .mname');
  assert.equal(app.$$('#directory a').length, psa.modules.length);
  assert.match(app.text('.module-completion'), new RegExp(`0 of ${psa.modules.length} modules mastered`));
  assert.equal(app.$('#directory a').hash, `#PSA/${psa.modules[0].id}/overview`);
  app.change('#directory input[type="search"]', psa.modules[0].name, 'input');
  assert.match(app.text('#directory .mname'), new RegExp(psa.modules[0].name));
  assert.ok(app.$$('#directory a').length < psa.modules.length);
  app.click('#directory a');
  await app.find('.chapter-line');
  app.click('.route-back');
  await app.find('#directory .mname');
  assert.equal(app.$('#directory input[type="search"]').value, psa.modules[0].name);
});

test('saved results appear in the module directory with suggested focus areas', async (t) => {
  const [first, second] = track('PSA').modules;
  const record = (history) => ({
    highScore: Math.max(...history),
    attempts: history.length,
    lastAttempted: '2026-01-01T00:00:00.000Z',
    scoreHistory: history,
  });
  const app = await start(t, {
    hash: '#modules/PSA',
    storage: {
      pega_lms_state: {
        userProgress: {
          PSA: {
            completedModules: [second.id],
            quizRecords: { [first.id]: record([30, 50]), [second.id]: record([80, 100]) },
          },
        },
      },
    },
  });
  await app.find('.pa-weak-row');
  assert.equal(app.$$('.pa-weak-row').length, 1);
  assert.match(app.text('.pa-weak-row'), new RegExp(`${first.name}.*40%`));
  assert.match(app.text(`#directory a[href="#PSA/${first.id}/overview"]`), /Review suggested/);
  assert.match(app.text(`#directory a[href="#PSA/${second.id}/overview"]`), /Completed/);
  assert.match(app.text('.module-completion'), /1 of \d+ modules mastered/);
});

test('opening a lesson shows the guide and the four tabs switch by click and keyboard', async (t) => {
  const app = await start(t, { hash: '#PSA' });
  const meta = track('PSA').modules[0];
  const data = readJSON(meta.file);
  app.click(await app.find('.qh-camp-title a'));
  app.click(await app.find(`#directory a[href="#PSA/${meta.id}/overview"]`));
  app.click(await app.find('.chapter-line[href$="/guide"]'));
  await app.find('.pa-tabs button .tab-label-full');
  assert.equal(app.$$('.pa-tabs button svg').length, 4);
  assert.equal(app.$$('.pa-tabs button .tab-label-short').length, 4);
  assert.equal(app.$$('.pa-pf-lbl svg').length, data.examPitfalls.length * 2);
  assert.ok(app.$('.pa-recap[aria-label="Quick recap"]'));

  assert.equal(app.document.title, `${data.moduleTitle} — Quilyn`);
  assert.ok(app.text('.pa-h2').startsWith(data.moduleTitle));
  assert.ok(app.text('#v-guide').includes(data.studyGuide[0].sectionTitle));
  assert.equal(app.$('#v-guide').hidden, false);
  assert.equal(app.$('#v-pitfalls').hidden, true);
  assert.equal(app.$('.pa-tabs').getAttribute('role'), 'tablist');
  assert.equal(app.$('#tab-guide').getAttribute('aria-selected'), 'true');
  assert.equal(app.$('#tab-quiz').getAttribute('aria-label'), 'Practice Quiz');

  app.click('#tab-pitfalls');
  assert.equal(app.$('#v-pitfalls').hidden, false);
  assert.equal(app.$('#v-guide').hidden, true);
  assert.equal(app.$$('.pa-pitfall').length, data.examPitfalls.length);

  app.key('ArrowRight', {}, app.$('#tab-pitfalls'));
  assert.equal(app.document.activeElement.id, 'tab-quiz');
  assert.equal(app.$$('#paQuizMount .pa-q').length, data.practiceQuiz.length);
  assert.equal(app.$('.pa-quiz-pill').hidden, false);

  app.key('End', {}, app.$('#tab-quiz'));
  assert.equal(app.$('#v-recap').hidden, false);
  assert.equal(app.$$('.pa-recap tr').length, data.quickRecap.length);
  assert.equal(app.$('.pa-quiz-pill').hidden, true);
  app.key('ArrowRight', {}, app.$('#tab-recap'));
  assert.equal(app.$('#tab-guide').getAttribute('aria-selected'), 'true');
  app.key('ArrowLeft', {}, app.$('#tab-guide'));
  assert.equal(app.$('#tab-recap').getAttribute('aria-selected'), 'true');
  app.key('Home', {}, app.$('#tab-recap'));
  assert.equal(app.document.activeElement.id, 'tab-guide');

  // The breadcrumb expands once the title scrolls out of view, and collapses again.
  const crumbs = app.observers.find((o) => o.targets.includes(app.$('.pa-h2')));
  crumbs.callback([{ isIntersecting: false }]);
  assert.equal(app.text('#paCrumbs'), `${track('PSA').trackName} / ${meta.name}`);
  crumbs.callback([{ isIntersecting: true }]);
  assert.equal(app.text('#paCrumbs'), track('PSA').trackName);
});

/** First module whose study guide contains an element of the given type. */
function lessonWith(type) {
  for (const t of registry.tracks)
    for (const meta of t.modules) {
      const data = readJSON(meta.file);
      const element = (data.studyGuide || []).flatMap((s) => s.elements || []).find((e) => e.type === type);
      if (element) return { track: t, meta, data, element };
    }
  return null;
}

test('every kind of study guide element in the content renders', async (t) => {
  const expected = {
    concept: '.pa-concept .term',
    analogy: '.pa-analogy',
    note: '.pa-note',
    warning: '.pa-warning',
    list: '.pa-list li',
    steps: '.pa-steps li',
    table: '.pa-inline-table td',
    links: '.pa-links a[href^="https://"]',
    diagram: '.pa-figure svg',
    exercise: '.pa-exercise details summary',
    text: '.pa-section > p',
    interactive: 'iframe.pa-interactive[sandbox="allow-scripts"]',
    pdf: '.pa-pdf-wrap iframe.pa-pdf-frame',
    'pdf-library': '.pa-pdf-lib .pa-pdf-lib-item.active',
  };
  const app = await start(t, { storage: { pega_theme: 'dark' } });
  let checked = 0;
  for (const [type, selector] of Object.entries(expected)) {
    const found = lessonWith(type);
    if (!found) continue;
    app.go(`#${found.track.trackId}/${found.meta.id}`);
    await app.waitFor(
      () => app.document.title === `${found.data.moduleTitle || found.meta.name} — Quilyn`,
      `lesson ${found.meta.id}`,
    );
    assert.ok(app.$(`#v-guide ${selector}`), `${type} renders in ${found.meta.id}`);
    checked++;
  }
  assert.ok(checked >= 9, 'most element types exist in the content');

  const interactive = lessonWith('interactive');
  app.go(`#${interactive.track.trackId}/${interactive.meta.id}`);
  const frame = await app.waitFor(() => {
    const el = app.$('iframe.pa-interactive');
    return el && el.srcdoc && el;
  }, 'the exercise to hydrate');
  assert.match(frame.srcdoc, /<script src="http:\/\/localhost\/core\/interactives\//);
  assert.doesNotMatch(frame.srcdoc, /__THEME__|\son[a-z]+="/);

  // A theme change is forwarded to the running exercise.
  const posted = [];
  Object.defineProperty(frame, 'contentWindow', {
    configurable: true,
    value: { postMessage: (message) => posted.push(message) },
  });
  app.click('#paThemeToggle');
  await app.waitFor(() => posted.length, 'the theme message');
  assert.equal(posted[0].type, 'pa-theme');
  assert.equal(posted[0].theme, 'light');
  frame.dispatchEvent(new app.window.Event('load'));
  assert.equal(posted.at(-1).theme, 'light');
});

test('rarely used content types render and a PDF library swaps its viewer', async (t) => {
  const meta = track('PSA').modules[0];
  const data = {
    moduleId: meta.id,
    moduleTitle: 'Synthetic lesson',
    learningObjectives: ['Read a document'],
    topics: [{ title: 'No source topic' }],
    studyGuide: [
      {
        sectionId: 'docs',
        sectionTitle: 'Documents',
        elements: [
          { type: 'pdf', title: 'Handbook', src: 'assets/a.pdf', filename: 'a.pdf', caption: 'First caption' },
          {
            type: 'pdf-library',
            items: [
              { title: 'One', src: 'assets/one.pdf', filename: 'one.pdf', caption: 'Caption one' },
              { title: 'Two', src: 'assets/two.pdf', filename: 'two.pdf', caption: 'Caption two' },
            ],
          },
          { type: 'note', text: 'See https://example.com/<x> & more' },
        ],
        bulletPoints: ['Bullet <b>not markup</b>'],
      },
    ],
    quickRecap: ['A plain recap line'],
    practiceQuiz: [],
  };
  const app = await start(t, { intercept: (file) => (file === meta.file ? JSON.stringify(data) : undefined) });
  app.go(`#PSA/${meta.id}`);
  await app.see('Synthetic lesson');

  assert.equal(app.text('.pa-pdf-title'), 'Handbook');
  assert.ok(app.$('.pa-pdf-title use[href="#i-file"]'));
  assert.match(app.text('.pa-pdf-caption'), /First caption/);
  assert.equal(app.$('a[href*="No source topic"]'), null);
  assert.equal(app.$('.pa-note a').getAttribute('href'), 'https://example.com/');
  assert.equal(app.$('.pa-bullets b'), null, 'authored text is escaped');

  const lib = app.$('.pa-pdf-lib');
  app.click(app.$$('.pa-pdf-lib-item', lib)[1]);
  assert.equal(app.$('.pa-pdf-lib-title-text', lib).textContent, 'Two');
  assert.equal(app.$('.pa-pdf-lib-caption', lib).textContent, 'Caption two');
  assert.match(app.$('.pa-pdf-frame', lib).getAttribute('src'), /two\.pdf$/);
  assert.equal(app.$('.pa-pdf-btn', lib).getAttribute('download'), 'two.pdf');

  app.click('#tab-pitfalls');
  assert.match(app.text('#v-pitfalls'), /No exam pitfalls listed/);
  app.click('#tab-recap');
  assert.equal(app.text('#v-recap'), 'A plain recap line');
  app.click('#tab-quiz');
  assert.match(app.text('#paQuizMount'), /No quiz for this module/);
});

test('topic practice narrows the quiz to one learning objective', async (t) => {
  const ctfl = track('CTFL');
  const meta = ctfl.modules.find((m) => readJSON(m.file).quizTopics?.length);
  const data = readJSON(meta.file);
  const app = await start(t, { hash: `#CTFL/${meta.id}/quiz` });
  const scope = await app.find('#paQuizScope');
  assert.equal(app.$$('.pa-q').length, data.practiceQuiz.length);

  const topic = data.quizTopics[0];
  app.change(scope, topic.id);
  const expected = data.practiceQuiz.filter((q) => q.learningObjectiveId === topic.id).length;
  assert.equal(app.$$('.pa-q').length, expected);
  assert.match(app.text('#paQuizMount'), /Only a full chapter quiz updates module mastery/);
});

test('a deep link opens the section, and unknown sections and modules degrade gracefully', async (t) => {
  const meta = track('PSSA').modules[0];
  const section = readJSON(meta.file).studyGuide.find((s) => s.sectionId);
  const app = await start(t, { hash: `#PSSA/${meta.id}/guide/${section.sectionId}` });
  await app.find('.pa-section');
  await app.waitFor(() => app.document.activeElement.tagName === 'H3', 'the section heading to take focus');
  assert.ok(app.document.activeElement.textContent.includes(section.sectionTitle));

  app.go(`#PSSA/${meta.id}/guide/no-such-section`);
  await app.see('This lesson section is no longer available');

  app.go('#PSSA/NOPE');
  await app.see('Module unavailable');
  app.click('a[href="#modules/PSSA"]');
  await app.find('#directory .mname');
});

test('a module that is not ready shows a coming soon notice', async (t) => {
  const edited = structuredClone(registry);
  const meta = edited.tracks.find((x) => x.trackId === 'PSA').modules[1];
  meta.ready = false;
  const app = await start(t, {
    hash: '#modules/PSA',
    intercept: (file) => (file === 'data/registry.json' ? JSON.stringify(edited) : undefined),
  });
  await app.find('#directory .mname');
  assert.match(app.text(`#directory a[href="#PSA/${meta.id}/overview"]`), /Coming soon/);
  app.go(`#PSA/${meta.id}`);
  await app.see('queued for the next content batch');
  assert.equal(app.text('.pa-h2'), meta.name);
});

test('the SSA class hierarchy deep link renders both diagrams and a closed retrieval exercise', async (t) => {
  const app = await start(t, { hash: '#PSSA/SSA-M01/guide/topic-1' });
  await app.find('#v-guide .pa-figure svg');
  const diagrams = app.$$('#v-guide .pa-figure svg');
  assert.equal(diagrams.length, 2);
  assert.ok(diagrams.every((svg) => svg.getAttribute('role') === 'img' && svg.getAttribute('aria-label')));
  assert.match(diagrams[0].textContent, /Refrigerated cargo/);
  assert.match(diagrams[1].textContent, /DX API/);
  assert.equal(app.$('#v-guide .pa-exercise-solution').open, false);
  assert.match(app.text('#v-guide .pa-exercise-solution'), /Division/);
});
