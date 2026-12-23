// Builds the deployable site into _site/: copies published files, minifies app code,
// writes the environment config, health file and Cloudflare Pages headers.
//
// Environment variables (all optional, see .env.example):
//   QUILYN_ENV      development | preview | production
//   QUILYN_RELEASE  release identifier, usually the commit SHA
//   SENTRY_DSN      public Sentry DSN; empty disables error reports
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { transformSync } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const PUBLISHED = [
  'index.html',
  'manifest.json',
  'sw.js',
  'robots.txt',
  // Google Search Console ownership proof; removing it un-verifies the site.
  'google1f7847b1b71b4523.html',
  'sitemap.xml',
  'icon.svg',
  'favicon.ico',
  '.nojekyll',
  'core',
  'data',
  'learn',
  'assets',
  'tools',
];
const DSN = /^https:\/\/[a-f0-9]+@([a-z0-9.-]+)\/\d+$/i;

export function build({ out = join(root, '_site'), env = process.env } = {}) {
  const environment = env.QUILYN_ENV || 'development';
  if (!['development', 'preview', 'production'].includes(environment))
    throw new Error('QUILYN_ENV must be development, preview or production.');
  const release = (env.QUILYN_RELEASE || 'dev').slice(0, 40);
  const dsn = env.SENTRY_DSN || '';
  if (dsn && !DSN.test(dsn)) throw new Error('SENTRY_DSN is not a valid Sentry DSN.');

  // Use publishable files present in the checkout, including newly added files for local previews.
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', ...PUBLISHED], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  })
    .split('\0')
    .filter((file) => file && existsSync(join(root, file)));

  rmSync(out, { recursive: true, force: true });
  for (const file of files) {
    const target = join(out, file);
    mkdirSync(dirname(target), { recursive: true });
    const loader = /^(core\/js\/[^/]+\.js|sw\.js|tools\/[^/]+\.js)$/.test(file)
      ? 'js'
      : /^core\/css\/[^/]+\.css$/.test(file)
        ? 'css'
        : null;
    if (loader) {
      const source = readFileSync(join(root, file), 'utf8');
      writeFileSync(target, transformSync(source, { loader, minify: true, legalComments: 'none' }).code);
    } else cpSync(join(root, file), target);
  }

  const config = { environment, release, errorDsn: dsn };
  writeFileSync(join(out, 'core/js/config.js'), `window.QuilynConfig=${JSON.stringify(config)};\n`);
  writeFileSync(
    join(out, 'health.json'),
    JSON.stringify({ status: 'ok', environment, release, builtAt: new Date().toISOString() }) + '\n',
  );

  const connect = dsn ? `'self' https://${DSN.exec(dsn)[1]}` : "'self'";
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  if (!html.includes("connect-src 'self';")) throw new Error('index.html CSP has no connect-src to extend.');
  writeFileSync(join(out, 'index.html'), html.replace("connect-src 'self';", `connect-src ${connect};`));

  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    `connect-src ${connect}`,
    "worker-src 'self'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  const headers = [
    '/*',
    `  Content-Security-Policy: ${csp}`,
    '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: SAMEORIGIN',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()',
    ...(environment === 'production' ? [] : ['  X-Robots-Tag: noindex']),
    '/sw.js',
    '  Cache-Control: no-cache',
    '/health.json',
    '  Cache-Control: no-store',
    '',
  ].join('\n');
  writeFileSync(join(out, '_headers'), headers);
  return { out, files: files.length, ...config };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = build();
  console.log(`Built ${result.files} files into _site (${result.environment}, release ${result.release}).`);
}
