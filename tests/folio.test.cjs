const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { tracks } = require('../data/registry.json');

function shelf(phone = false, preferences = {}, registry = tracks) {
  const window = { matchMedia: () => ({ matches: phone }), QuilynStudy: { read: () => ({ tracks: preferences }) } };
  vm.runInNewContext(fs.readFileSync('core/js/folio.js', 'utf8'), { window });
  const result = {};
  const root = {
    dataset: {},
    querySelector(s) {
      return {
        insertAdjacentHTML(where, html) {
          result.covers = html;
        },
        toggleAttribute(name, value) {
          result.hidden = value;
        },
        focus() {
          result.focus = s;
        },
      };
    },
    querySelectorAll(s) {
      return s === '.volumes,.ledge'
        ? [
            {
              toggleAttribute(name, value) {
                result.shelfHidden = value;
              },
            },
          ]
        : [];
    },
  };
  const host = { firstElementChild: root };
  window.QuilynFolio.mount(host, registry, 'PSA');
  result.html = host.innerHTML;
  result.click = (dataset) =>
    root.onclick({ target: { closest: () => ({ dataset, classList: { contains: () => true } }) } });
  result.key = (key) => root.onkeydown({ key, target: { closest: () => true }, preventDefault() {} });
  return result;
}
test('Folio defaults to the illustrated catalogue and Shelf exposes the same registry', () => {
  const view = shelf();
  assert.equal(view.shelfHidden, true);
  assert.equal(view.hidden, false);
  assert.match(view.html, /data-presentation="list".*Preparation tracks/s);
  assert.equal((view.html.match(/class="book-preview"/g) || []).length, tracks.length);
  view.click({ view: 'shelf' });
  assert.match(view.covers, /#CTFL.*volume front" href="#PSSA".*#TDS1/s);
  assert.match(view.html, /Choose a book to start/);
  for (const track of tracks) assert.ok(view.html.includes('href="#' + track.trackId + '"'));
  const seen = new Set();
  for (let i = 0; i < Math.ceil(tracks.length / 3); i++) {
    for (const match of view.covers.matchAll(/href="#([^"]+)"/g)) seen.add(match[1]);
    view.click({ shift: '1' });
  }
  assert.deepEqual(seen, new Set(tracks.map((t) => t.trackId)));
  assert.match(view.covers, /#CTFL/);
  view.click({ view: 'list' });
  assert.equal(view.shelfHidden, true);
  assert.equal(view.hidden, false);
  assert.equal(view.focus, '.flatlist a');
  view.click({ view: 'shelf' });
  assert.equal(view.hidden, true);
});
test('Phone arrows and keyboard move a single book, wrap, and retain focus', () => {
  const view = shelf(true);
  view.click({ view: 'shelf' });
  view.key('ArrowLeft');
  assert.match(view.covers, /front" href="#CTFL"/);
  assert.equal(view.focus, '.front');
  view.click({ shift: '-1' });
  assert.match(view.covers, /front" href="#TAS2"/);
  view.key('ArrowRight');
  assert.match(view.covers, /front" href="#CTFL"/);
});
test('Continue opens the last available section or tab and escapes saved labels', () => {
  const positions = {
    'SSA-M01': { tab: 'guide', section: '<b>Class</b>', at: '2026-03-01' },
    removed: { tab: 'guide', section: 'Missing', at: '2026-03-02' },
  };
  const prefs = { PSSA: { positions }, PSA: { positions: { 'SA-M01': { tab: 'guide', at: '2026-02-01' } } } };
  const view = shelf(false, prefs);
  assert.match(view.html, /&lt;b&gt;Class&lt;\/b&gt;/);
  assert.match(view.html, /#PSSA\/SSA-M01\/resume/);
  positions['SSA-M01'].tab = 'quiz';
  assert.match(shelf(false, prefs).html, /#PSSA\/SSA-M01\/quiz/);
  assert.doesNotMatch(
    shelf(false, prefs, [{ trackId: 'PSSA', trackName: '<img>', modules: [{ id: 'SSA-M01', ready: false }] }]).html,
    /Continue|<img>/,
  );
});
test('Both original print sheets and responsive motion preferences are retained', () => {
  const css = fs.readFileSync('core/css/folio.css', 'utf8');
  for (const asset of ['ql-books.webp', 'z-more.webp']) assert.ok(css.includes('../../assets/design/' + asset));
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /data-theme=.dark./);
});
