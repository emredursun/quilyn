const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
function blocks(css, selector) {
  const start = css.search(selector);
  assert.ok(start >= 0, String(selector));
  const end = css.indexOf('\n}', start);
  assert.ok(end > start, String(selector));
  return css.slice(start, end);
}
function color(block, name) {
  const match = block.match(new RegExp('--pa-' + name + ':\\s*(#[a-f0-9]{6})', 'i'));
  assert.ok(match, name);
  return match[1];
}
function luminance(hex) {
  const rgb = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
function contrast(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
test('semantic reading colors meet normal-text contrast in both themes', () => {
  const css = fs.readFileSync('core/css/tokens.css', 'utf8');
  for (const selector of [/:root\s*\{/, /:root\[data-theme=['"]light['"]\]\s*\{/]) {
    const block = blocks(css, selector);
    for (const pair of [
      ['ink', 'nav-hover-bg'],
      ['hover-ink', 'nav-hover-bg'],
      ['primary-ink', 'primary-hover'],
    ])
      assert.ok(contrast(color(block, pair[0]), color(block, pair[1])) >= 4.5, selector + ' hover ' + pair.join('/'));
    for (const text of ['ink', 'ink-soft', 'muted', 'brand', 'ok', 'bad', 'warn']) {
      const ratio = contrast(color(block, text), color(block, 'surface-1'));
      assert.ok(ratio >= 4.5, `${selector} ${text}: ${ratio.toFixed(2)}`);
    }
  }
});
test('app assets are local and precached (size budget: build-site.test.mjs)', () => {
  const html = fs.readFileSync('index.html', 'utf8'),
    sw = fs.readFileSync('sw.js', 'utf8');
  assert.ok(html.includes("script-src 'self';"));
  assert.doesNotMatch(html, /<script\s*>|https:\/\/fonts\.|cdn\.jsdelivr/);
  const assets = [...html.matchAll(/(?:src|href)="(core\/[^"?]+)(?:\?[^" ]*)?"/g)].map((m) => m[1]);
  for (const path of new Set(assets)) {
    assert.ok(fs.existsSync(path), path);
    assert.ok(sw.includes("'./" + path + "'"), 'Missing precache ' + path);
  }
  assert.match(sw, /\{\s*cache:\s*['"]reload['"]\s*\}/, 'Worker update must bypass stale HTTP assets');
  assert.doesNotMatch(sw, /key\.startsWith\(\s*['"]quilyn-['"]\s*\)/, 'Package caches must survive shell updates');
});
