# Runbook

Owner and only on-call: the repository owner. Problems arrive as a GitHub issue titled
"Production health check failed", a Sentry email, or a user report in GitHub Issues.

## Current state

Configured on 2026-12-11. The live site is https://quilyn.pages.dev (Cloudflare Pages, deployed
by the `Quality` workflow). Error reports go to a Sentry project in the EU region with IP
address storage turned off. The hourly `Monitor` workflow checks the live site.

GitHub Pages still serves `main` at https://emredursun.github.io/quilyn/ so learners can move
their progress (see [Moving from GitHub Pages](#moving-from-github-pages)).

A new `pages.dev` address can take a while to resolve, and some company networks or security
tools block it. Check from another network before treating it as an outage.

## Environments

| Environment | Where | Built with | Search indexing | Error reports |
| --- | --- | --- | --- | --- |
| development | `python3 -m http.server 5500` from the repo root | no build | n/a | off (`core/js/config.js`) |
| preview | Cloudflare Pages, one URL per branch | `QUILYN_ENV=preview` | blocked (`noindex`) | only if `SENTRY_DSN` is set |
| production | Cloudflare Pages, `main` | `QUILYN_ENV=production` | allowed | only if the learner opts in |

There is no server or database. Learner data lives in the browser's `localStorage`, separate
for every origin.

## Start and stop locally

```bash
npm ci
python3 -m http.server 5500
```

Open http://localhost:5500. Stop with `Ctrl+C`. To test the built site instead:

```bash
npm run build && python3 -m http.server 5500 --directory _site
```

## Release

1. Run `npm run lint && npm run format:check && npm run typecheck && npm run check && npm run coverage && npm run build`. This is the release gate.
2. If app files changed, bump `CACHE_NAME` in `sw.js` and the `?v=` token in `index.html`.
3. Add the change to `CHANGELOG.md`.
4. Merge to `main`. The `Quality` workflow checks again and deploys only when every check passed.
5. Open `<site>/health.json`: `release` must equal the merged commit SHA.

## Roll back

Fastest: Cloudflare dashboard → Workers & Pages → `quilyn` → Deployments → pick the last
good deployment → **Rollback to this deployment**. Then fix `main`:

```bash
git revert <bad-commit>
git push origin main
```

A rollback changes app files only; it never touches learner data. If the bad release wrote a
new storage format, ship a forward fix instead, because older code may not read it. Learners
keep the old cached app until they press **Update app**, so bump `CACHE_NAME` in the fix.

## Common failures

| Symptom | Likely cause | What to do |
| --- | --- | --- |
| Health check issue opened | Site down or a broken deploy | Open the run linked in the issue; check Cloudflare status; roll back |
| "Local Server Required" screen | Opened from `file://` | Serve over HTTP |
| Users see an old version | Service worker cache | Confirm `CACHE_NAME` was bumped; users press **Update app** |
| `npm run check` says content is stale | Generated files not rebuilt | `npm run manifest:content` (CTFL: `npm run build:istqb`) |
| A module shows a load error | Bad JSON or missing file in `data/` | `npm run validate:content` |
| Deploy job fails with "Nothing was deployed" | Cloudflare secrets missing | See first-time setup |

## First-time setup

Cloudflare (needs the owner's account):

1. Create the Pages project:
   `npx wrangler@4.173.0 pages project create quilyn --production-branch main`.
2. Create an API token with the permission *Account → Cloudflare Pages → Edit*.
3. In GitHub → Settings → Secrets and variables → Actions, add the secrets
   `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. Add the repository variable `PRODUCTION_URL` (for example `https://quilyn.pages.dev`).

Sentry (optional):

1. Create a Browser JavaScript project.
2. In its security settings turn on **Prevent Storing of IP Addresses**.
3. Add the DSN as the repository variable `SENTRY_DSN`. A DSN is public by design.
4. Add an alert rule "a new issue is created" that emails you.

A changed variable or secret takes effect at the next deploy (re-run the latest `Quality` run
on `main`). The app is cached by version, so a browser that already has this version keeps the
old settings until the next release bumps `CACHE_NAME`.

## Moving from GitHub Pages

Progress is stored per origin, so it does **not** follow users to a new address.

1. Keep GitHub Pages running while learners move.
2. Announce the new address and ask users to use **Settings → Export Progress** on the old
   site, then **Import** on the new one.
3. Done on 2026-12-11: canonical URLs, `robots.txt` and the sitemap point to
   `https://quilyn.pages.dev/`.
4. Only then consider turning GitHub Pages off.

## Secrets

The only secrets are the two Cloudflare values, stored in GitHub Actions secrets. Nothing
secret is committed; `.env` is ignored by git.

## Performance baseline

Measured 2026-12-11 on the built site (`_site/`), served locally without compression, in
Chromium emulating a phone: 390 px wide, CPU slowed 4x, 150 ms round trip, 1.6 Mbit/s down.
Median of three first visits ([raw numbers](reports/performance-mobile-2026-12-11.json)).
This is a lab result, not field data.

| Measure | Value | "Good" limit |
|---|---|---|
| First contentful paint | 1.3 s | 1.8 s |
| Largest contentful paint | 2.5 s (runs: 2.8, 2.5, 2.5) | 2.5 s |
| Cumulative layout shift | 0 | 0.1 |
| Slowest interaction (INP proxy) | 96 ms (runs: 200, 72, 96) | 200 ms |
| Precached on first visit | 44 files, 527 KB (previously 2.21 MB) | 650 KB, enforced by a test |

The search index (1.7 MB) is downloaded the first time search or the library is opened, or
once with the first offline track download (shared by all tracks).
