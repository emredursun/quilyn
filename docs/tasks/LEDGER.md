# Task Ledger

| ID | Title | Size | Route line (D, risk, route, workers, spawns) | Status | Owner (session/subagent) | Branch | Worktree | Spec |
|----|-------|------|----------------------------------------------|--------|--------------------------|--------|----------|------|
| T-001 | Production readiness: every domain at least 95% | L | started before AIDD setup; not scored | in_review | main session | `readiness/95-percent` | main checkout | [roadmap](../roadmap.md) |
| T-002 | Rewrite 112 third-party sourced PSA mock questions | L | D=4 risk=1 parts=3 reads=y route=R2 workers=general-purpose:sonnet/medium x3, reviewer:opus/medium x3 spawns=6/7 | verified | main session | `readiness/95-percent` | main checkout | `.aidd/T-002/` |

## Decisions

- 2026-12-10: Hosting moves to Cloudflare Pages, because GitHub Pages cannot send security headers.
- 2026-12-10: Error reporting is Sentry, opt-in and off by default, to keep the privacy promise.
- 2026-12-10: Dump-sourced questions are replaced with original ones.
- 2026-12-10: The ten open Testim answer differences move to the next milestone.
- 2026-12-10: Commits to `docs/tasks/` are not pre-approved; ask each time.
- 2026-12-10: Worktrees branch from local HEAD (`.claude/settings.json`, `worktree.baseRef: head`).
- 2026-12-10: `.claude/` is gitignored, so the agent roster and settings are local to this machine.
