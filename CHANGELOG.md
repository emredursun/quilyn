# Changelog

## Unreleased: production readiness (2026-12)

### Added
- Opt-in error reports (off by default; no progress, answers or personal data).
- Build step (`npm run build`) that minifies the app and writes security headers and `health.json`.
- Cloudflare Pages deployment that runs only after all checks pass, with preview URLs per branch.
- Hourly health check that opens a GitHub issue when the live site fails.
- Lint, format, strict type and coverage checks in CI.
- Runbook and roadmap.

### Changed
- Source formatted with Prettier and annotated with JSDoc types.
- The 300 KB initial-load budget now measures the built files that are actually shipped.

### Fixed
- 147 questions in Pega System Architect Mock Exams 4, 5 and 6 that came from third-party
  quiz and exam-dump sites replaced with original questions written from official Pega
  material. Unfinished attempts without a version stamp are archived instead of being
  scored against the new questions.
- Questions with more than five options now show a letter for every option, and options
  up to G (or 1 to 8) can be picked from the keyboard.
- Study plan, history and library open even if the saved track no longer exists.
- Home refreshes after a change made in another tab.
- The offline panel works with an unknown saved track and recovers after a failed download.
- "Update app" works when another tab already applied the update.

## 2026-10-28
- Added the ISTQB CTFL v4.0 preparation track with six 40-question mock exams.
- Added compact bookmarks, "Try first" exercises and objective-level mock analysis.

## 2026-10-16
- Protected Testim course answer keys and preserved earlier saved quiz answers.
