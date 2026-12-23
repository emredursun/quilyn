const test = require('node:test');
const assert = require('node:assert/strict');
const { start, readJSON, readText } = require('./helpers/app.cjs');

test('the first visit opens Folio, then the current track and its real quiz', async (t) => {
  const app = await start(t);
  await app.find('.q-folio');
  assert.equal(app.document.documentElement.dataset.theme, 'light');
  assert.equal(app.$('#paShelf').getAttribute('aria-current'), 'page');
  app.click('.volume[href="#PSSA"]');
  await app.find('quilyn-summit');
  assert.equal(app.window.PegaStore.state.activeTrack, 'PSSA');
  app.click('.qh-pin[aria-label="Show Practice quiz"]');
  app.click('.qh-panel:not([hidden]) .qh-call');
  await app.find('#paQuizMount .pa-q');
  assert.equal(app.window.location.hash, '#PSSA/SSA-M01/quiz');
  app.go('#shelf');
  await app.find('.q-folio .continue a');
  assert.equal(app.$('.q-folio .continue a').getAttribute('href'), '#PSSA/SSA-M01/quiz');
  app.click('.continue a');
  await app.find('#paQuizMount .pa-q');
  assert.equal(app.$('#tab-quiz').getAttribute('aria-selected'), 'true');
});

for (const id of ['TAS1', 'TAS2']) {
  test(id + ' reference guide has no empty practice stops', async (t) => {
    const app = await start(t, { hash: '#' + id + '/' + id + '-M10/overview' });
    await app.find('.chapter-line');
    assert.equal(app.$$('.chapter-line').length, 1);
    assert.equal(app.$('.chapter-line').hash, '#' + id + '/' + id + '-M10/guide');
    app.click('.chapter-line');
    await app.find('#tab-guide');
    assert.equal(app.$('#tab-quiz'), null);
    assert.equal(app.$('#tab-pitfalls'), null);
  });
}

test('the shell and the shared offline package together cover every design asset', () => {
  const shell = readText('sw.js');
  const art = readJSON('data/content-manifest.json').artwork;
  const paths = art.files.map((f) => f.path);
  for (const file of [
    'ql-books.webp',
    'ql-ridge.webp',
    'z-land.webp',
    'z-more.webp',
    'ql-dm.woff2',
    'ql-manrope.woff2',
    'ql-roman.woff2',
    'ql-italic.woff2',
  ]) {
    const path = 'assets/design/' + file;
    assert.ok(shell.includes("'./" + path + "'") || paths.includes(path), path);
  }
});
