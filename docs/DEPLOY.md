# Deploy

The game is static files. No build step. It runs on **Cloudflare Workers (static assets)**,
set up with Workers Builds (Git integration). No GitHub Actions.

| What | Where |
|---|---|
| Live | branch `main`. **Each merge to `main` deploys**, in about a minute. |
| Previews | each PR gets a preview build (check "Workers Builds: tiger-trail" on the PR) |
| Config | `wrangler.jsonc` (Worker name, assets folder `.`). `.assetsignore` keeps docs, scripts and QA off the site. |
| Headers | `_headers` (strict CSP; `no-cache` on `/js/*` so old and new files never mix) |
| Fallback | `scripts/deploy.sh` (wrangler, by hand) |

## First time (the owner does this once)

1. Cloudflare dashboard > Workers & Pages > Create > Import a repository > pick this repo.
2. Build command: empty. Deploy command: `npx wrangler deploy`. Preview command: `npx wrangler preview`. Previews on.
3. The site is at `https://tiger-trail.<account>.workers.dev`.

## Normal path: merge a PR

1. The PR passes `node scripts/qa/qa.mjs --tier changed` (summary line in the PR).
2. Run `--tier full` before the merge when the PR changes shared code or several scenes.
3. Open the PR's preview link and play the changed scene.
4. The owner merges. Cloudflare builds `main` and deploys.
5. **Check the live site:** it loads with no console errors; `curl -sI <url> | grep -i content-security`
   shows the CSP; play the changed scene on a real phone, sideways and upright; `/guides/` opens.
6. **If it is broken, roll back:** Cloudflare dashboard > Workers > tiger-trail > Deployments > last good version > Rollback.
   Then fix forward with a new PR.

## Fallback: `scripts/deploy.sh`

```sh
scripts/deploy.sh --preview   # upload a preview version, print its URL; live site unchanged
scripts/deploy.sh             # deploy main to live: needs a clean main = origin/main; runs smoke QA first
```

It needs a Cloudflare login (`npx wrangler login`), or `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` for an agent. A live deploy by hand is a production change: an agent
runs it only when the owner says so.
