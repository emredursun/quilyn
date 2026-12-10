# Roadmap

The single current tracker. Older plans in this folder are history.

## Current milestone: production readiness (2026-12)

- [x] Lint, format check and strict type check pass in CI
- [x] Coverage of app source at or above the target in `scripts/coverage.mjs`
- [x] Build, security headers and deploy gated on checks
- [x] Opt-in error reporting and an automated health alert
- [x] Replace the 35 exact2pass questions in PSA Mock Exam 5
- [x] Runbook and changelog

Outside this milestone, needs the owner's accounts: Cloudflare Pages and Sentry setup
([runbook](runbook.md#first-time-setup)).

## Next milestone: content follow-ups

- Open decision for the owner: 112 more PSA mock questions cite third-party practice or dump
  sites (proprofs 46, marks4sure 43, open-exam-prep 10, processexam 6, pass4success 4,
  certshero 2, pass4future 1). This contradicts the originality statement in the README.

- Testim (moved here by the owner on 2026-12-10): ten answer differences wait for grading evidence from Tricentis Academy.
  Locations and assessments: `reports/testim-course-bank-followup.md`,
  `reports/testim-remaining-key-assessment.json`.
- CTFL (deferred since the 2026-10-28 release): link mock explanations to lesson sections instead of chapter pages.
- CTFL: show objective titles in mock results.
- CTFL: add a keyword check for formal versus informal reviews (needs a new content review).

## Later

- Verify on physical iOS and Android devices, Safari, Firefox and a screen reader.
- Re-measure performance on the deployed Cloudflare site.
- Move canonical URLs after the hosting switch.
