const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON } = require('./helpers/app.cjs');

const track = readJSON('data/registry.json').tracks.find((entry) => entry.trackId === 'PSSA');
const moduleSpec = track.modules[0];
const moduleFile = readJSON(moduleSpec.file);
const moduleHash = '#PSSA/' + moduleSpec.id;

function trackScroll(window) {
  let scroll = 0;
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scroll });
  window.scrollTo = (x, y) => {
    scroll = typeof x === 'object' ? x.top : y;
  };
}

test('returning to Shelf restores its page, scroll and clicked book and Library remembers List', async (t) => {
  const app = await start(t, { before: trackScroll });
  await app.find('.q-folio');
  app.click('.view-select [data-view="shelf"]');
  app.click('[data-shift="1"]');
  const cover = app.$('.volume.front').hash;
  assert.notEqual(cover, '#PSSA');
  app.window.scrollTo(0, 115);
  app.click('.volume.front');
  await app.find('quilyn-summit');
  app.window.history.back();
  await app.find('.q-folio');
  assert.equal(app.$('.volume.front').hash, cover);
  assert.equal(app.document.activeElement, app.$('.volume.front'));
  assert.equal(app.window.scrollY, 115);
  app.click('.view-select [data-view="list"]');
  app.click('.flatlist a[href="#TESTIM"]');
  await app.find('quilyn-summit');
  app.click('.wordmark');
  await app.find('.q-folio');
  assert.equal(app.$('.view-select [data-view="list"]').getAttribute('aria-pressed'), 'true');
  assert.equal(app.$('.flatlist').hidden, false);
});

test('opening Library from another screen starts with the featured books on a new entry', async (t) => {
  const app = await start(t, { before: trackScroll });
  const featured = ['#CTFL', '#PSSA', '#TDS1'];
  app.click('.view-select [data-view="shelf"]');
  await app.find('.volume.front');
  app.click('[data-shift="1"]');
  assert.notDeepEqual(
    app.$$('.volume').map((book) => book.hash),
    featured,
  );
  app.window.scrollTo(0, 115);
  app.click('.volume.front');
  await app.find('quilyn-summit');
  app.click('.wordmark');
  await app.find('.volume.front');
  assert.deepEqual(
    app.$$('.volume').map((book) => book.hash),
    featured,
  );
  assert.equal(app.$('.volume.front').hash, '#PSSA');
  assert.equal(app.window.scrollY, 0);
});

for (const mobile of [false, true]) {
  test(
    'Folio ' + (mobile ? 'touch swipe' : 'mouse drag') + ' changes the books and preserves ordinary activation',
    async (t) => {
      const app = await start(t, { mobile });
      app.click('.view-select [data-view="shelf"]');
      await app.find('.volume.front');
      const before = app.$('.volume.front').hash;
      const shelf = app.$('.volumes');
      const pointer = (kind, x, y = 110, id = 1) =>
        app.$('.volume.front').dispatchEvent(
          new app.window.PointerEvent(kind, {
            pointerId: id,
            pointerType: mobile ? 'touch' : 'mouse',
            isPrimary: true,
            bubbles: true,
            cancelable: true,
            button: 0,
            clientX: x,
            clientY: y,
          }),
        );
      const clickBook = () =>
        app.$('.volume.front').dispatchEvent(
          new app.window.MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            detail: 1,
          }),
        );
      pointer('pointerdown', 210);
      pointer('pointermove', 125);
      assert.ok(shelf.hasAttribute('data-dragging'));
      if (mobile) {
        // Touch starts with implicit capture on the cover before the shelf takes it.
        shelf.onlostpointercapture({ target: app.$('.volume.front'), pointerId: 1 });
        assert.ok(shelf.hasAttribute('data-dragging'));
      }
      pointer('pointerup', 125);
      assert.ok(!shelf.hasAttribute('data-dragging'));
      const after = app.$('.volume.front').hash;
      assert.notEqual(after, before);
      assert.equal(clickBook(), false, 'a drag must suppress its trailing click');
      await app.tick();
      assert.equal(app.window.location.hash, '');

      pointer('pointerdown', 210);
      assert.equal(pointer('pointermove', 217, 180), true, 'vertical input must not be prevented');
      pointer('pointerup', 217, 180);
      assert.equal(app.$('.volume.front').hash, after);

      pointer('pointerdown', 170);
      pointer('pointerup', 170);
      assert.equal(clickBook(), true);
      await app.find('quilyn-summit');
      assert.equal(app.window.location.hash, after);
    },
  );
}

test('Back returns to the catalogue scroll and exact book after opening its track', async (t) => {
  const app = await start(t, { before: trackScroll });
  const book = '.flatlist a[href="#TESTIM"]';
  await app.find(book);
  assert.equal(app.$('.q-folio').dataset.presentation, 'list');
  app.window.scrollTo(0, 360);
  app.click(book);
  await app.find('.qh-camp-title a[href="#modules/TESTIM"]');
  app.window.history.back();
  await app.find(book);
  assert.equal(app.document.activeElement, app.$(book));
  assert.equal(app.window.scrollY, 360);
});

test('Back to a search origin restores the query, scrolled list and exact result focus', async (t) => {
  const app = await start(t, { hash: '#PSSA' });
  await app.find('quilyn-summit');
  app.click('#paSearchBtn');
  await app.find('#pa-srch-input');
  app.change('#pa-srch-input', moduleSpec.name, 'input');
  const hit = await app.find('#pa-srch-results a[href="' + moduleHash + '"]');
  const title = hit.querySelector('.pa-srch-name').textContent;
  app.$('#pa-srch-results').scrollTop = 34;
  app.click(hit);
  await app.find('.pa-tabs');
  app.window.history.back();
  await app.waitFor(() => app.document.activeElement?.hash === moduleHash, 'selected search result focus');
  assert.equal(app.$('#pa-srch-input').value, moduleSpec.name);
  assert.equal(app.document.activeElement.querySelector('.pa-srch-name').textContent, title);
  assert.equal(app.$('#pa-srch-results').scrollTop, 34);
  assert.equal(app.$('.pa-app').inert, true);
  app.key('Escape');
  assert.equal(app.document.activeElement, app.$('#paSearchBtn'));
  assert.equal(app.$('.pa-app').inert, false);
  assert.equal(app.window.history.state.quilynSearch, undefined);
  app.click('#paNavReview');
  await app.find('#rv-btn-start');
  app.window.history.back();
  await app.find('quilyn-summit');
  await app.tick(30);
  assert.equal(app.$('.pa-app').inert, false, 'a dismissed search is not reopened on a later visit');
});

test('a search result for a certification opens its Study Path and restores the Library search on Back', async (t) => {
  const app = await start(t);
  await app.find('.q-folio');
  app.click('#paSearchBtn');
  await app.find('#pa-srch-input');
  app.change('#pa-srch-input', 'Senior System Architect', 'input');
  const hit = await app.find('#pa-srch-results a[href="#PSSA"]');
  app.click(hit);
  await app.find('.qh-camp-title a[href="#modules/PSSA"]');
  assert.equal(app.window.location.hash, '#PSSA');
  assert.equal(app.window.PegaStore.state.activeTrack, 'PSSA');
  app.window.history.back();
  await app.waitFor(() => app.document.activeElement?.hash === '#PSSA', 'selected certification search result');
  assert.ok(app.$('.q-folio'));
  assert.equal(app.$('#pa-srch-input').value, 'Senior System Architect');
});

test('Back from a saved lesson restores the track bookmark filter, scroll and activating link', async (t) => {
  const app = await start(t, { hash: moduleHash, before: trackScroll });
  app.click(await app.find('#sp-bookmark'));
  app.go('#plan/bookmarks');
  await app.find('#sp-search');
  const query = moduleSpec.name.toLowerCase();
  app.change('#sp-search', query, 'input');
  const lesson = '.sp-saved-card h4 a[href="' + moduleHash + '"]';
  app.window.scrollTo(0, 105);
  app.click(lesson);
  await app.find('.pa-tabs');
  app.window.history.back();
  await app.find('#sp-search');
  assert.equal(app.$('#sp-search').value, query);
  assert.equal(app.window.scrollY, 105);
  assert.equal(app.document.activeElement, app.$(lesson));
  assert.equal(app.window.history.state.quilynTrack, 'PSSA');
});

for (const view of ['history', 'mistakes']) {
  test('Back to ' + view + ' restores its filters, scroll and exact lesson link', async (t) => {
    const app = await start(t, { hash: '#PSSA', before: trackScroll });
    await app.find('quilyn-summit');
    const journal = await app.window.QuilynRuntime.learning();
    const question = moduleFile.practiceQuiz[0];
    const snapshot = journal.quizQuestion('PSSA', moduleSpec.id, question, moduleSpec.examDomain);
    const wrong = question.options.find((item) => !question.correctOptions.includes(item.id));
    const meta = { id: 'test-attempt', track: 'PSSA', kind: 'quiz', name: 'Test quiz', status: 'completed', total: 1 };
    assert.ok(journal.record(meta, [{ snapshot, selected: [wrong.id], conf: 'sure' }]));
    app.go('#' + view);
    await app.find('.jl-view');
    app.change('#jl-kind', 'quiz');
    if (view === 'mistakes') {
      app.change('#jl-search', question.scenario.slice(0, 24), 'input');
      app.change('#jl-confidence', 'sure');
    }
    const record = app.$('#jl-results details');
    record.open = true;
    const link = app.$('.jl-lesson-link', record);
    app.window.scrollTo(0, 143);
    app.click(link);
    await app.find('.pa-tabs');
    app.window.history.back();
    await app.find('.jl-view');
    assert.equal(app.$('#jl-kind').value, 'quiz');
    assert.equal(app.window.scrollY, 143);
    assert.equal(app.document.activeElement, app.$('.jl-lesson-link'));
    assert.equal(app.$('#jl-results details').open, true);
    if (view === 'mistakes') {
      assert.equal(app.$('#jl-search').value, question.scenario.slice(0, 24));
      assert.equal(app.$('#jl-confidence').value, 'sure');
    }
  });
}
