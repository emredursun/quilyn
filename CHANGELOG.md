# Changelog

## Unreleased: production readiness (2026-12)

### Added
- Folio opens the certification shelf and list. Choose a book to open its Zirve study path.
  The mountain stops link to the study guide, exam pitfalls and practice quiz.
  The mobile navigation bar and desktop menu keep the existing study tools within reach.
- PCSSA ’25 mission review with original practice across all six exam domains, plus a map from
  Quilyn lessons to Pega Academy objectives and hands-on challenges.
- Opt-in error reports (off by default; no progress, answers or personal data).
- Build step (`npm run build`) that minifies the app and writes security headers and `health.json`.
- Cloudflare Pages deployment that runs only after all checks pass, with preview URLs per
  branch. Live at https://quilyn.pages.dev since 2026-12-11, with error reports connected;
  GitHub Pages stays up while learners move their progress.
- Hourly health check that opens a GitHub issue when the live site fails.
- Lint, format, strict type and coverage checks in CI.
- Runbook and roadmap.
- Automated accessibility check (axe-core) of the main screens, part of `npm test`.
- A small structured logger for load, storage and service worker failures.

### Changed
- Open Library in the illustrated catalogue, with the original covers and a separate
  Shelf view. Restore the selected view, scroll position and focused book on Back.
- Keep Study Path, Smart Review and Mock Exams in the selected preparation track.
  Give assessment pages explicit track URLs and preserve older links, including
  completed exam results and their owning track.
- Keep the original compass across the header, browser tabs and installed app.
  Shelf has 70.4 px arrow targets and supports mouse drag and touch swipe.
- Save and exit a mock exam without abandoning it. Restore the standard navigation
  on results and in the read-only answer walkthrough.
- Keep completed mock exam results safe when a second tab still has an older session open.
  Refresh a stale Resume control without starting another attempt.
  Label the answer walkthrough, show when a Smart Review session ended early, and make
  Enter advance after grading a review card.
- Focus Resume by default and confirm before replacing a saved mock exam. Keep the results
  and review keyboard focus visible, and explain scores that round to the pass mark.
- Keep Mistakes filters and actions in place. Move focus into practice and quiz results.
  Match track-picker keyboard order to its layout and deduplicate concept summary labels.
- Preserve completed mock exam results if the timer expires with a Quit confirmation open.
- Separate the searchable module directory from Study Path. Each module has its own overview,
  and reference modules link directly to their material. Smart Review and Mock Exams have
  dedicated landing pages. Exam setup explains the selected mode before starting the timer.
- Keep the menu and search available during mobile quizzes. Give bookmarks their own icon,
  keep answer actions clear of navigation, and move keyboard focus to the next review question.
- Checked the signed-in Tricentis Academy outlines and compared the local TDS transcripts
  and workbooks against all 19 TDS lessons. Clarified version-specific behavior and updated
  Tosca and Testim study guides and practice feedback. The ten unresolved Testim question
  records remain unchanged.
- Reviewed the remaining 11 certification preparation tracks and refreshed their applied
  exercises and practice feedback. The curriculum reports map the official references and
  describe the evidence available for restricted Academy material.
- Corrected the PCSSA ’25 Assignment action API example and clarified the integration resource
  setting and grant access exercises. The applied review now reports results in all six exam
  domains and requires at least one correct answer per domain alongside the 70% overall score.
- Reworked all 69 PCSSA ’25 topics with worked examples, self-checks, exam pitfalls and
  short recaps. The track now has 243 graded practice questions. The three existing
  practice mocks retain their questions and scoring.
- The PCSSA ’25 lessons on run-time settings and Constellation include worked examples for
  integration resource settings, custom Portals, Field Groups, and DX API requests.
- The first visit downloads about 1.7 MB less: the search index is now fetched when
  search or the library is first opened. It is downloaded once with the first offline
  track, not copied into every track, and content changes no longer mark every track
  as "Update available".
- Canonical URLs, sitemap, social preview tags and copied lesson links point to
  https://quilyn.pages.dev/.
- Testim: the practice questions that had been copied from course Knowledge Checks
  (Mock Exam 6, module quizzes and their copies in Mock Exams 1 to 5) are replaced with
  original questions testing the same facts. Unfinished mock attempts without a version
  stamp are archived instead of being scored against the new questions.
- Source formatted with Prettier and annotated with JSDoc types.
- The 300 KB initial-load budget now measures the built files that are actually shipped.
- Mock exams are downloaded per track when needed instead of all together on the first
  visit (1.17 MB less). Saved exams are unaffected. A track that was opened or downloaded
  keeps working offline.
- A push to `main` without the Cloudflare secrets now fails the deploy job.
- The README describes the deployment as it is and says that an error report, like any web
  request, gives Sentry the IP address and User-Agent.

### Fixed
- Study Path, Smart Review, Mock Exams and Shelf now fit the available desktop window height, keeping actions visible without leaving a blank strip below the artwork.
- The mobile Study Path, Smart Review, Mock Exams and Shelf now size their artwork around the navigation bars so the lower controls stay within reach.
- The mobile menu uses tighter spacing on short displays to keep Settings and Appearance in view.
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
- Accessibility: the top bar is a page header landmark, button and link labels include
  their visible text, the lesson toolbar has a role, and a heading level was corrected.

## 2026-10-28
- Added the ISTQB CTFL v4.0 preparation track with six 40-question mock exams.
- Added compact bookmarks, "Try first" exercises and objective-level mock analysis.

## 2026-10-16
- Protected Testim course answer keys and preserved earlier saved quiz answers.
