const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers/app.cjs');

const library = ['#shelf', 'Library'];
const path = ['#PSSA', 'Study Path'];
const review = '#track/PSSA/review';
const mock = '#track/PSSA/mock';
const trackLinks = [path, [review, 'Smart Review'], [mock, 'Mock Exams']];

for (const mobile of [false, true]) {
  test(`Library and preparation track have distinct navigation in ${mobile ? 'mobile' : 'desktop'} mode`, async (t) => {
    const app = await start(t, { hash: '#PSSA', mobile });
    const mainNav = () => app.$$('.pa-nav a:not([hidden])').map((link) => [link.hash, link.getAttribute('aria-label')]);
    const workspaceNav = () =>
      app.$$('#paWorkspace:not([hidden]) .track-nav a').map((link) => [link.hash, link.textContent.trim()]);
    const current = () =>
      app
        .$$('.pa-nav [aria-current], .track-nav [aria-current]')
        .map((link) => [link.hash, link.getAttribute('aria-current')]);

    assert.deepEqual(mainNav(), [library]);
    assert.deepEqual(workspaceNav(), trackLinks);
    assert.deepEqual(current(), [[path[0], 'page']]);
    await app.see('Pega / Senior System Architect', '#paWorkspaceName');
    assert.equal(app.$('.wordmark .insignia').getAttribute('aria-hidden'), 'true');
    assert.deepEqual(
      app.$$('.pa-topbar-tools > :not([hidden])').map((el) => el.getAttribute('aria-label')),
      ['Search learning content', 'Bookmarks', 'Menu'],
    );

    app.click('.wordmark');
    await app.find('.q-folio');
    assert.deepEqual(mainNav(), [library, path]);
    assert.deepEqual(workspaceNav(), []);
    assert.deepEqual(current(), [[library[0], 'page']]);

    app.click('#paNavHome');
    await app.find('quilyn-summit');
    assert.deepEqual(mainNav(), [library]);
    assert.deepEqual(workspaceNav(), trackLinks);
    assert.equal(app.window.PegaStore.state.activeTrack, 'PSSA');

    app.go('#modules/PSSA');
    await app.find('#directory .mname');
    assert.deepEqual(current(), [[path[0], 'location']]);
    assert.equal(app.$('.drawer-links a[aria-current="page"]').hash, '#modules/PSSA');

    app.go('#PSSA/SSA-M01/guide');
    await app.find('#tab-guide');
    assert.deepEqual(current(), [[path[0], 'location']]);
    assert.ok(app.$('#paBookmarksLink:not([hidden])'));

    app.go(review + '/progress');
    await app.find('#rv-detail:not([hidden])');
    assert.deepEqual(current(), [[review, 'location']]);
    app.click('#paNavMock');
    await app.find('#mv-browse');
    assert.equal(app.window.location.hash, mock);
    assert.deepEqual(current(), [[mock, 'page']]);
    app.go(mock + '/sets');
    await app.find('#mv-catalogue:not([hidden]) #mv-examGrid:not([hidden])');
    assert.deepEqual(current(), [[mock, 'location']]);
    assert.deepEqual(workspaceNav(), trackLinks);

    app.go('#library');
    await app.find('#lib-results');
    assert.deepEqual(current(), []);
    assert.deepEqual(mainNav(), [library, path]);
    assert.deepEqual(workspaceNav(), []);
    assert.equal(app.$('.drawer-links a[aria-current="page"]').hash, '#library');

    app.click('#paBookmarksLink');
    await app.find('#sp-bookmarks');
    assert.deepEqual(current(), [[path[0], 'location']]);
    assert.equal(app.$('.drawer-links a[aria-current="page"]').hash, '#plan/bookmarks');
  });
}

test('a review session keeps its parent destination selected and returning restores the exact page', async (t) => {
  const app = await start(t, { hash: '#TAS1' });
  app.click('#paNavReview');
  await app.find('#rv-btn-start');
  assert.equal(app.$('#paNavReview').getAttribute('aria-current'), 'page');
  app.click('#rv-btn-start');
  await app.find('#rv-session[data-assessment-focus]:not(.v-hide)');
  assert.equal(app.$('#paNavReview').getAttribute('aria-current'), 'location');
  app.click('#rv-btn-quit');
  await app.find('#rv-dashboard:not(.v-hide)');
  assert.equal(app.$('#paNavReview').getAttribute('aria-current'), 'page');
});

test('first-visit assessment aliases open Library and Menu offers one way to change tracks', async (t) => {
  const app = await start(t, { hash: '#mock' });
  await app.find('.q-folio');
  assert.equal(app.window.location.hash, '#shelf');
  assert.ok(app.$('#paWorkspace').hidden);
  assert.ok(app.$('#paNavHome').hidden);
  assert.ok(app.$('#paBookmarksLink').hidden);
  assert.equal(app.$('pega-track-switcher'), null);
  assert.equal(app.$('.track-choice'), null);

  app.click('#paMenuToggle');
  assert.equal(app.$('#paMenuToggle').getAttribute('aria-expanded'), 'true');
  assert.equal(app.document.activeElement.id, 'quilyn-sidebar-close');
  app.click('#quilyn-sidebar-close');
  assert.equal(app.document.activeElement.id, 'paMenuToggle');

  app.click('[data-view="list"]');
  app.click('.flatlist a[href="#TAS1"]');
  await app.find('quilyn-summit');
  assert.ok(!app.$('#paWorkspace').hidden);
  assert.equal(app.$('#paTrackStudy').getAttribute('aria-current'), 'page');

  app.click('#paMenuToggle');
  assert.equal(app.text('#paTrackTools a[href="#shelf"]').trim(), 'Change track');
  app.click('#paTrackTools a[href="#shelf"]');
  await app.find('.q-folio');
  assert.ok(app.$('#paWorkspace').hidden);
  assert.equal(app.$('#paNavHome').hash, '#TAS1');
  assert.ok(!app.$('#paNavHome').hidden);
});
