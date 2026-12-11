import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../scripts/build-site.mjs';

function built(env, check) {
  const out = mkdtempSync(join(tmpdir(), 'quilyn-site-'));
  try {
    build({ out, env });
    check((file) => readFileSync(join(out, file), 'utf8'), out);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

test('the shipped initial shell fits the 300 KB budget', () => {
  built({}, (read, out) => {
    const assets = [...read('index.html').matchAll(/(?:src|href)="(core\/[^"?]+)(?:\?[^" ]*)?"/g)].map((m) => m[1]);
    let bytes = statSync(join(out, 'index.html')).size;
    for (const path of new Set(assets)) bytes += statSync(join(out, path)).size;
    assert.ok(bytes <= 300000, `Shell ${bytes} bytes exceeds 300 KB uncompressed budget`);
    console.log(`Initial shell shipped: ${(bytes / 1000).toFixed(1)} KB uncompressed.`);
  });
});

test('everything downloaded on the first visit fits the 650 KB budget', () => {
  built({}, (read, out) => {
    const list = read('sw.js').match(/STATIC_ASSETS\s*=\s*\[([\s\S]*?)\]/);
    assert.ok(list, 'precache list found in the built service worker');
    const files = [...list[1].matchAll(/["']\.\/([^"']*)["']/g)].map((m) => m[1] || 'index.html');
    assert.ok(files.length > 20, `only ${files.length} precached files were read`);
    const bytes = files.reduce((sum, file) => sum + statSync(join(out, file)).size, 0);
    assert.ok(bytes <= 650000, `Precache ${bytes} bytes exceeds 650 KB uncompressed budget`);
    console.log(`Precache: ${files.length} files, ${(bytes / 1000).toFixed(1)} KB uncompressed.`);
  });
});

test('production build writes config, health file and security headers', () => {
  const env = {
    QUILYN_ENV: 'production',
    QUILYN_RELEASE: 'abc123',
    SENTRY_DSN: 'https://0123abc@o1.ingest.sentry.io/42',
  };
  built(env, (read) => {
    assert.match(read('core/js/config.js'), /"environment":"production","release":"abc123"/);
    assert.equal(JSON.parse(read('health.json')).release, 'abc123');
    const headers = read('_headers');
    for (const name of [
      'Content-Security-Policy',
      'Strict-Transport-Security',
      'X-Content-Type-Options',
      'X-Frame-Options',
    ])
      assert.match(headers, new RegExp(name));
    assert.match(headers, /connect-src 'self' https:\/\/o1\.ingest\.sentry\.io;/);
    assert.match(read('index.html'), /connect-src 'self' https:\/\/o1\.ingest\.sentry\.io;/);
    assert.doesNotMatch(headers, /noindex/);
  });
});

test('preview builds are not indexed and allow no external connection without a DSN', () => {
  built({ QUILYN_ENV: 'preview' }, (read, out) => {
    assert.match(read('_headers'), /X-Robots-Tag: noindex/);
    assert.match(read('_headers'), /connect-src 'self';/);
    assert.equal(existsSync(join(out, 'package.json')), false);
    assert.equal(existsSync(join(out, 'docs')), false);
  });
});

test('invalid build settings are refused', () => {
  assert.throws(() => build({ out: join(tmpdir(), 'quilyn-never'), env: { QUILYN_ENV: 'prod' } }), /QUILYN_ENV/);
  assert.throws(
    () => build({ out: join(tmpdir(), 'quilyn-never'), env: { SENTRY_DSN: 'https://example.com' } }),
    /SENTRY_DSN/,
  );
});
