const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers/app.cjs');

const destinations = [
  ['#shelf', 'Library'],
  ['#home', 'Study Path'],
  ['#review', 'Smart Review'],
  ['#mock', 'Mock Exams'],
];

for (const mobile of [false, true]) {
  test(`persistent primary navigation in ${mobile ? 'mobile' : 'desktop'} mode`, async (t) => {
    const app = await start(t, { hash: '#PSSA', mobile });
    const nav = () => app.$$('.pa-nav a').map((link) => [link.hash, link.getAttribute('aria-label')]);
    const current = () =>
      app.$$('.pa-nav [aria-current]').map((link) => [link.hash, link.getAttribute('aria-current')]);
    assert.deepEqual(nav(), destinations);
    assert.deepEqual(current(), [['#home', 'page']]);
    assert.equal(app.$('.wordmark img').getAttribute('src'), 'icon.svg');
    assert.equal(app.$('.wordmark img').getAttribute('alt'), '');
    assert.deepEqual(
      app.$$('.pa-topbar-tools > *').map((el) => el.getAttribute('aria-label')),
      ['Search learning content', 'Bookmarks', 'Menu'],
    );

    app.click('.wordmark');
    await app.find('.q-folio');
    assert.deepEqual(nav(), destinations);
    assert.deepEqual(current(), [['#shelf', 'page']]);
    assert.equal(app.$('.wordmark img').getAttribute('src'), 'icon.svg');
    app.click('#paNavHome');
    await app.find('quilyn-summit');
    assert.equal(app.window.PegaStore.state.activeTrack, 'PSSA');

    app.go('#modules/PSSA');
    await app.find('#directory .mname');
    assert.deepEqual(current(), [['#home', 'location']]);
    assert.equal(app.$('.drawer-links a[aria-current="page"]').hash, '#modules/PSSA');

    app.go('#PSSA/SSA-M01/guide');
    await app.find('#tab-guide');
    assert.deepEqual(current(), [['#home', 'location']]);
    assert.ok(app.$('.pa-topbar-tools a[aria-label="Bookmarks"]'));
    app.go('#review/progress');
    await app.find('#rv-detail:not([hidden])');
    assert.deepEqual(current(), [['#review', 'location']]);
    app.go('#mock');
    await app.find('#mv-browse');
    assert.deepEqual(current(), [['#mock', 'page']]);
    app.go('#mock/sets');
    await app.find('#mv-catalogue:not([hidden]) #mv-examGrid:not([hidden])');
    assert.deepEqual(current(), [['#mock', 'location']]);

    app.go('#library');
    await app.find('#lib-results');
    assert.deepEqual(current(), []);
    assert.equal(app.$('.drawer-links a[aria-current="page"]').hash, '#library');
    app.click('.pa-topbar-tools a[aria-label="Bookmarks"]');
    await app.find('#sp-bookmarks');
    assert.deepEqual(current(), [['#home', 'location']]);
    assert.equal(app.$('.drawer-links a[aria-current="page"]').hash, '#plan/bookmarks');
    assert.deepEqual(nav(), destinations);
  });
}

test('a review session keeps its parent destination selected and returning restores the exact page', async (t) => {
  const app = await start(t, { hash: '#TAS1' });
  app.click('#paNavReview');
  await app.find('#rv-btn-start');
  assert.equal(app.$('#paNavReview').getAttribute('aria-current'), 'page');
  app.click('#rv-btn-start');
  await app.find('#rv-session:not(.v-hide)');
  assert.equal(app.$('#paNavReview').getAttribute('aria-current'), 'location');
  app.click('#rv-btn-quit');
  await app.find('#rv-dashboard:not(.v-hide)');
  assert.equal(app.$('#paNavReview').getAttribute('aria-current'), 'page');
});

test('a first-visit track picker keeps the requested destination and the shell controls', async (t) => {
  const app = await start(t);
  app.click('#paNavMock');
  await app.find('.track-choice h1');
  assert.match(app.text('.track-choice p'), /Mock Exams/);
  assert.equal(app.$('#paNavMock').getAttribute('aria-current'), 'location');
  app.click('#paMenuToggle');
  assert.equal(app.$('#paMenuToggle').getAttribute('aria-expanded'), 'true');
  assert.equal(app.document.activeElement.id, 'quilyn-sidebar-close');
  app.click('#quilyn-sidebar-close');
  assert.equal(app.document.activeElement.id, 'paMenuToggle');
  app.click('[data-choose-track="TAS1"]');
  await app.find('#mv-browse');
  assert.equal(app.$('#paNavMock').getAttribute('aria-current'), 'page');
});
