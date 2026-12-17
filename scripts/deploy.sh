#!/usr/bin/env bash
# Deploy the game to Cloudflare by hand (from crab-adventures-site). This is the FALLBACK.
# The normal path: merge a PR to main, and Cloudflare Workers Builds deploys it by itself.
# Use this only when that build is broken or down, or to make a preview link.
#
# Usage:
#   scripts/deploy.sh --preview   upload a preview version and print its URL (live site does not change)
#   scripts/deploy.sh             deploy main to the live site
#   options: --skip-qa (do not run the smoke QA first; not for live deploys unless the owner says so)
#
# Needs: Node 20+, and Cloudflare login. On a person's computer: `npx wrangler login` once.
# For an agent: CLOUDFLARE_API_TOKEN (Workers edit rights) and CLOUDFLARE_ACCOUNT_ID in the env.
# Config: wrangler.jsonc (Worker name, assets folder). .assetsignore keeps docs/scripts out.
set -euo pipefail
cd "$(dirname "$0")/.."

PREVIEW=0; SKIP_QA=0
for a in "$@"; do
  case "$a" in
    --preview) PREVIEW=1 ;;
    --skip-qa) SKIP_QA=1 ;;
    -h|--help) sed -n 2,14p "$0"; exit 0 ;;
    *) echo "Unknown option: $a" >&2; exit 2 ;;
  esac
done
WRANGLER=(npx --yes wrangler@4)

if [ "$PREVIEW" = 0 ]; then
  # A live deploy must be exactly what is on main, so the site and git agree.
  [ -z "$(git status --porcelain)" ] || { echo "Stop: uncommitted changes. Commit them in a PR first." >&2; exit 1; }
  git fetch -q origin main
  [ "$(git rev-parse --abbrev-ref HEAD)" = main ] || { echo "Stop: live deploys come from main. Run: git switch main" >&2; exit 1; }
  [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "Stop: main is not the same as origin/main. Run: git pull" >&2; exit 1; }
fi

if [ "$SKIP_QA" = 0 ]; then
  echo "== Smoke QA (scripts/qa/qa.mjs --tier smoke)"
  node scripts/qa/qa.mjs --tier smoke
fi

if [ "$PREVIEW" = 1 ]; then
  echo "== Upload a preview version (the live site does not change)"
  "${WRANGLER[@]}" versions upload --message "preview $(git rev-parse --short HEAD) $(git rev-parse --abbrev-ref HEAD)"
  echo "Open the 'Version Preview URL' above. Add ?test=1 for the test hook."
else
  echo "== Deploy $(git rev-parse --short HEAD) to the live site"
  "${WRANGLER[@]}" deploy --message "manual deploy $(git rev-parse --short HEAD)"
  echo "Check the live site: it loads, no console errors, /guides/ works (docs/DEPLOY.md step 'Check')."
fi
