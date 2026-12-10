# Task Ledger

| ID | Title | Size | Route line (D, risk, route, workers, spawns) | Status | Owner (session/subagent) | Branch | Worktree | Spec |
|----|-------|------|----------------------------------------------|--------|--------------------------|--------|----------|------|
| T-001 | Production readiness: every domain at least 95% | L | started before AIDD setup; not scored | in_review | main session | `readiness/95-percent` | main checkout | [roadmap](../roadmap.md) |
| T-002 | Rewrite 112 third-party sourced PSA mock questions | L | D=4 risk=1 parts=3 reads=y route=R2 workers=general-purpose:sonnet/medium x3, reviewer:opus/medium x3 spawns=6/7 | verified | main session | `readiness/95-percent` | main checkout | `.aidd/T-002/` |
| T-003 | Independent production readiness rescan | M | D=2 risk=0 parts=1 reads=y route=R1 workers=general-purpose:opus/medium spawns=1/2 | verified (77.2 Conditional) | main session | `readiness/95-percent` | main checkout | `.aidd/T-003/` |
| T-004 | Readiness code fixes: split mock bank, a11y test, deploy gate, logging, docs | M | D=5 risk=1 parts=1 reads=y route=R1 workers=implementer:sonnet/medium, reviewer:opus/medium spawns=2/4 | verified | implementer | `readiness/95-percent` | main checkout (single writer) | `.aidd/T-004.report.md` |
| T-005 | Replace Testim course Knowledge Check questions with original ones | L | D=4 risk=1 reads=y route=R1 workers=general-purpose:sonnet/medium, reviewer:opus/medium spawns=2/2 | verified | main session | `readiness/95-percent` | main checkout | `.aidd/T-005/` |

## Decisions

- 2026-12-10: Hosting moves to Cloudflare Pages, because GitHub Pages cannot send security headers.
- 2026-12-10: Error reporting is Sentry, opt-in and off by default, to keep the privacy promise.
- 2026-12-10: Dump-sourced questions are replaced with original ones.
- 2026-12-10: The ten open Testim answer differences move to the next milestone.
- 2026-12-10: Commits to `docs/tasks/` are not pre-approved; ask each time.
- 2026-12-10: Worktrees branch from local HEAD (`.claude/settings.json`, `worktree.baseRef: head`).
- 2026-12-10: `.claude/` is gitignored, so the agent roster and settings are local to this machine.
