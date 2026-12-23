# Quilyn — Free Certification Exam Prep

A free, offline-capable study app for IT certification exams — **ISTQB CTFL v4.0**, **Pega** (PCBA, PCSA, PCSSA), **Tricentis Tosca** (AS1, AS2, API testing, TDS1, TDS2, AE1, and mobile test automation), and **Tricentis Testim** (Product Consultant). Structured study guides, practice questions, mock exams, and spaced-repetition review. No account required, no analytics, works offline.

**[Live App →](https://quilyn.pages.dev/)**

> Built as personal study material while preparing for these certifications, now shared as open source so others revising the same exams can benefit.

---

## What's inside

| Track | Modules | Exam |
|-------|---------|------|
| ISTQB Certified Tester Foundation Level (CTFL v4.0) | 6 chapters · 64 objectives · 128 topic questions | 26/40 pass · 60 min · 6 × 40-question original mocks |
| Pega Certified Business Architect (PCBA) | 19 modules | 65% pass · 90 min |
| Pega Certified System Architect (PCSA) | 48 modules | 65% pass · 90 min |
| Pega Certified Senior System Architect (PCSSA ’25) | 25 Academy-aligned modules + 1 applied review | 70% pass · 90 min · 3 × 60-question practice mocks |
| Tricentis Tosca Automation Specialist Level 1 (AS1) | 10 sections | practice + reference |
| Tricentis Tosca Automation Specialist Level 2 (AS2) | 10 sections | practice + reference |
| Tricentis Tosca API Testing | 14 sections | practice + reference |
| Tricentis Tosca Test Design Specialist Level 1 (TDS1) | 12 sections | practice + reference |
| Tricentis Tosca Test Design Specialist Level 2 (TDS2) | 7 sections | practice + reference |
| Tricentis Tosca Automation Engineer Level 1 (AE1) | 13 sections | practice + reference |
| Tricentis Tosca Mobile (Getting Started + Automating Mobile Apps on TMA + Advanced Use Cases) | 18 sections | practice + reference |
| Tricentis Testim Product Consultant | 32 sections | practice + reference |

### Per-module features
- **Study Guide** — Core Concept cards, analogies, and worked examples
- **Exam Pitfalls** — Common traps + best practices
- **Practice Quiz** — Single & multi-select questions with instant feedback, hints, and rationales
- **Quick Recap** — Cheat-sheet summary table

### App-level features
- **Mock Exams** — Timed exams with track-specific duration and pass mark, plus domain breakdown
- **Smart Review / SRS** — Spaced-repetition flashcards (Leitner 5-box) with confidence calibration
- **Global Search** — `Ctrl/⌘ K` searches across all registered modules instantly
- **Progress Backup/Restore** — Export progress as JSON; validate and preview imports before applying them
- **Study Activity Heatmap** — Calendar view of recorded quiz, exam and review activity
- **Keyboard Shortcuts** — `A B C D` select options · `Enter` checks answer · `H` toggles hint
- **Dark / Light theme** — Saved automatically
- **PWA** — Installable; visited content is cached. Download complete available tracks in Settings for offline study
- **No account required** — All data stays in your browser

SSA mock forms reuse the module practice bank, with no question repeated between the three forms. Scores provide practice feedback rather than an independent readiness estimate.

---

## Run locally

```bash
git clone https://github.com/emredursun/quilyn.git
cd quilyn
python3 -m http.server 8000
# Open http://localhost:8000
```

> **Note:** Opening `index.html` directly from disk (`file://`) will not work because browsers block `fetch()` on that protocol. Use any static HTTP server.

---

## Development

Use Node 24 (see `.nvmrc`) and run `npm ci` once. The app itself has no runtime dependencies; the packages are development tools.

```bash
npm run lint             # ESLint
npm run format:check     # Prettier (npm run format to fix)
npm run typecheck        # TypeScript strict mode over JSDoc types
npm run check            # JS syntax, content integrity, regression tests
npm run coverage         # Tests with coverage thresholds
npm run build            # Minified site, security headers and health.json in _site/
npm run manifest:content # Regenerate assets and manifests after content changes
```

The Quality GitHub Actions workflow runs all of these on every push and pull request. Build-time settings are listed in [.env.example](.env.example); none is needed for local work.

The coverage figure covers `core/js/` and `sw.js`. The generated exercise scripts in `core/interactives/`, `tools/` and `scripts/` are outside it. The automated accessibility check (axe-core in jsdom) finds markup problems only; colour contrast and screen reader behaviour are not covered by it.

## Deployment

The [live app](https://quilyn.pages.dev/) is on Cloudflare Pages. The Quality workflow builds the site and deploys `main` only after every check passed; other branches get their own preview address. Setup, release and rollback steps are in the [runbook](docs/runbook.md).

The older address, https://emredursun.github.io/quilyn/, is still served by GitHub Pages from `main` as it is (no build step, no custom security headers) so that learners can export their progress there and import it on the new site.

- [Roadmap](docs/roadmap.md)
- [Runbook: environments, release checks, rollback, setup](docs/runbook.md)
- [Changelog](CHANGELOG.md)
- [Design system and interaction specification](docs/design-system-spec.md)
- [Proposed screen map and navigation](docs/screen-map.md)
- [Verification plan of 2026-10-01](docs/verification-plan.md) (historical; the current release checks are in the runbook)

## Privacy

No account and no analytics. Progress stays in your browser; export or delete it from Settings. The site's host sees ordinary web requests, as with any website.

Error reports are off unless you switch them on in Settings (the switch is shown only where the site has them configured; the old GitHub Pages address does not). When on, a report is sent to [Sentry](https://sentry.io/) and contains:

- the error type and message, with email addresses and URL query strings removed and cut to 300 characters
- the code locations (file, function, line and column) of the error
- the app version, the environment name, the type of screen you were on and, for errors the app logs itself, a short event name
- a random report id and the time

It never contains your progress or answers. Sending it is an HTTP request, so Sentry also receives your IP address and your browser's User-Agent. Whether Sentry stores the IP address is a setting of the Sentry project ([runbook](docs/runbook.md#first-time-setup)).

## Project structure

```
quilyn/
├── index.html                    App shell and entry point
├── manifest.json                 PWA manifest
├── sw.js                         Service worker (offline caching)
├── core/
│   ├── css/                      Design tokens, layout and per-view styles
│   ├── js/                       Plain browser scripts, no framework
│   │   ├── config.js             Environment values (rewritten by the build)
│   │   ├── error-report.js       Structured logger and opt-in error reports
│   │   ├── runtime.js            Content loading, on-demand features, dialogs
│   │   ├── progress.js, store.js Saved progress and app state
│   │   ├── engine.js             Router and lesson views
│   │   ├── mock-view.js          Timed mock exams
│   │   ├── review-view.js        Spaced-repetition review
│   │   └── …                     Home, search, settings, study plan, history, library, offline
│   └── interactives/             Generated lesson exercise scripts
├── data/
│   ├── registry.json             Tracks and modules
│   ├── mock-exams.json           Mock exam bank (authoring source)
│   ├── mock-exams/               Generated: one exam file per track, the files the app loads
│   ├── istqb-ctfl/               Generated CTFL chapters (source: scripts/istqb/)
│   ├── business-architect/       PCBA modules
│   ├── system-architect/         PCSA modules
│   ├── senior-system-architect/  PCSSA modules
│   └── tosca-*/                  Tosca (AS1, AS2, API, TDS1, TDS2, AE1, mobile) and Testim sections
├── learn/                        Generated static reading pages
├── scripts/                      Content generators, audits and the site build
├── tests/                        Regression tests (node --test)
├── types/                        Types of the browser globals and JSON data
└── docs/                         Roadmap, runbook and reports
```

All content is authored as original study notes (concept cards, summaries, practice questions). Official third-party course materials — Tricentis exercise workbooks, transcripts, and Tosca subset (`.tsu`) files — are **not** included in this repository; the relevant modules link to the official Tricentis Academy courses instead.

---

## Adding content

1. Create a module JSON in the track's folder under `data/`, following the schema of existing files (`studyGuide`, `examPitfalls`, `practiceQuiz`, `quickRecap`). CTFL is generated: edit `scripts/istqb/` and run `npm run build:istqb` instead.
2. Register it in `data/registry.json` with `"ready": true`.
3. Add mock exam questions to `data/mock-exams.json`, never to the generated files in `data/mock-exams/`.
4. Run `npm run manifest:content` to regenerate the per-track exam files, interactive assets, provenance inventory and offline packages.
5. Run `npm run check` before publishing.

The UI renders registered content automatically.

---

## Disclaimer

Quilyn is an independent, unofficial study aid created by a learner, for learners. It is **not affiliated with, endorsed by, or sponsored by** ISTQB, Pegasystems Inc. or Tricentis GmbH. "Pega" is a trademark of Pegasystems Inc.; "Tricentis" and "Tosca" are trademarks of Tricentis GmbH. ISTQB® is a registered trademark of the International Software Testing Qualifications Board. All study notes and practice questions are original content written to aid revision and are not reproductions of official exam questions. Always refer to the official [ISTQB CTFL resources](https://istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/), [Pega Academy](https://academy.pega.com/) and [Tricentis Academy](https://academy.tricentis.com/) for authoritative material.

---

## License

[MIT](LICENSE) — free to use, fork, and adapt. See the license for a note on content and trademarks.

### Senior System Architect learning approach

The PCSSA preparation track follows the Platform ’25 mission and exam. Work through [69 topic lessons](docs/reports/pcssa-25-topics.md). Predict the outcome of each exercise before revealing the solution, then use **Mission review and applied practice** to make and verify design decisions across the six exam domains. Smart Review brings back questions for spaced practice. The [coverage map](docs/reports/pcssa-25-coverage.md) links the lessons to the exam objectives and to Pega Academy's hands-on challenges.

### ISTQB Foundation preparation

The CTFL track targets **CTFL v4.0 / syllabus v4.0.1**, checked against official sources on **2026-10-28**, with Exam Structures and Rules v1.2 and Structure Tables v1.19. It includes all 64 learning objectives, 102 chapter keyword occurrences with original explanations, worked examples, recall prompts, objective-specific pitfalls, 128 topic questions and six separate 40-question mock forms. Every form follows the official chapter, K-level and selectable-LO group quotas.

In **Practice Quiz**, choose a two-question topic check or the complete chapter quiz. Topic attempts go to history without awarding chapter mastery. Use Smart Review for spaced retrieval. In **Mock Exams**, choose learning or simulation mode and the standard 60-minute timer or a 75-minute practice timer; real-exam extra time requires provider-confirmed eligibility. Scoring is one point per fully correct item, including multi-select items, with 26/40 as the pass threshold.

The linked official A–D papers are **published samples**, not authenticated past live papers. Quilyn's 368 questions are original practice; no official sample text or exam dumps are republished. Forms have no exact repeated stems, but share objectives and techniques. Two separate AI reviewers assessed the bank, identified substantive errors, and rechecked 34 corrected items. The forms remain varied rehearsal without human SME sign-off, candidate-based calibration or established equivalence to live exams, and do not guarantee readiness or predict a future paper. The full official syllabus and glossary remain essential.

- [Source research, Quilyn audit and assessment design](docs/istqb-ctfl-research.md)
- [Coverage matrix and source versions](data/istqb-ctfl/coverage.json)
- [Verification and remaining editorial limits](docs/reports/istqb-ctfl-qa.md)

Authored sources live in `scripts/istqb/`. Regenerate with `npm run build:istqb`, then run `npm run check`. Generated chapter JSON, mock forms, coverage metadata, reading pages and manifests must stay synchronized. The content check rejects stale ISTQB output. Edit the authoring sources rather than the generated question JSON.

CTFL independent review and candidate-based item analysis follow the [review and pilot protocol](docs/istqb-pilot-protocol.md). The local `scripts/analyze-istqb-pilot.mjs` tool accepts a version-matched, pseudonymous first-exposure dataset; no candidate data or telemetry is collected automatically. Until such evidence exists, empirical difficulty/discrimination values remain unknown.

[Independent AI review findings and correction closure](docs/reports/istqb-independent-review-resolution.md) record both reviews, the corrected BVA procedure and the final reviewed content fingerprint. Changes to reviewed course files invalidate the saved review receipt until it is renewed.
