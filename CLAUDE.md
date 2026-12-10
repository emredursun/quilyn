# Quilyn

A free, offline-capable study app for IT certification exams (ISTQB, Pega, Tosca, Testim).
Static site: vanilla browser JavaScript plus JSON content. No server, no accounts, no
runtime dependencies. Learner data lives only in `localStorage`. Must stay free and
non-commercial: the ISTQB syllabus licence depends on it. Call a track a "preparation
track", never a "course" or "training".

## Commands

- Install: `npm ci` (Node 24, see `.nvmrc`)
- Run: `python3 -m http.server 5500`
- All checks: `npm run check` (syntax, content audits, tests)
- One test file: `node --test tests/<name>.test.cjs`
- Lint / format / types: `npm run lint`, `npm run format:check`, `npm run typecheck`
- Coverage: `npm run coverage`
- Build the deployable site into `_site/`: `npm run build`
- After content changes: `npm run manifest:content` (CTFL: `npm run build:istqb`)

## Layout

- `core/js/` plain IIFE scripts loaded by `index.html`; they talk through `window.*` globals
- `types/` the types of those globals and of the JSON data (used by `npm run typecheck`)
- `data/` learning content; `data/registry.json` lists tracks and modules
- `scripts/istqb/` authoring source of the CTFL content
- `docs/roadmap.md` the tracker; `docs/runbook.md` release, rollback, environments

## Conventions

- No runtime dependencies, CDNs or inline scripts: the CSP is `script-src 'self'`.
- Types are JSDoc comments. No `@ts-ignore` or `@ts-nocheck`.
- Escape every value put into `innerHTML` (each view has an `esc()` helper).
- Practice questions must be original, written from official sources. Never use exam-dump sites.
- A highlighted course answer key wins over product docs; note the difference in the rationale.

## Gotchas

- Generated, never edit by hand: `data/istqb-ctfl/`, `data/mock-exams/`, `learn/`,
  `core/interactives/`,
  `data/*manifest*.json`, `data/library-index.json`.
- A new app file must be added to `index.html` (or `runtime.js`) and to the `sw.js` precache
  list. Releasing app changes means bumping `CACHE_NAME` and the `?v=` token.
- Initial load budget is 300 KB of built output (`tests/build-site.test.mjs`).
- `docs/reports/istqb-assessment-status.json` stores hashes of reviewed files, including
  `core/js/mock-view.js` and `core/js/learning-history.js`; changing them fails a test until
  the receipt is renewed with an honest note about what changed.
- Some tests patch or slice source text; use `tests/helpers/source.cjs` so a missed match fails.
- Prettier moves a JSDoc cast that is the first thing inside an outer parenthesis. Re-run
  `npm run typecheck` after formatting.
- Testim Mock Exam 6 has no module source file; keep it when regenerating Mock Exams 1-5.
  Testim questions must stay original: never paste course Knowledge Check text.
- Progress is stored per origin, so changing the site address loses it unless exported.

## Workflow

- Tasks are tracked in `docs/tasks/LEDGER.md` and managed by `/aidd-orchestrator`.
