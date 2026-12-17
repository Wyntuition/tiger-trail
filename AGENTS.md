# Agent rules

These rules apply to every agent and every person that commits to this repo.
This game was made with the game factory. `js/platform/` and `scripts/` are copies from the
factory repo (see `PLATFORM.md`): do not edit them here.

## Workflow

Every change goes this way. Small fixes too.

1. **Ticket.** One file in [docs/work/](docs/work/README.md). Skip it only for a typo.
2. **Spec.** Change the scene's spec in [docs/specs/](docs/specs/README.md) first (or write one
   for a new scene). The spec is the first commit of the PR.
3. **Worktree and branch.** One git worktree per ticket, so parallel work never shares files:
   ```sh
   git fetch origin
   git worktree add ../tiger-trail-NNN -b feat/NNN-short-name origin/main   # fix/, docs/, ... as fits
   cd ../tiger-trail-NNN
   ```
   If your tool gives you a branch name, use that name instead. After the merge:
   `git worktree remove ../tiger-trail-NNN && git branch -d feat/NNN-short-name`.
4. **Build.** Run it with `node scripts/serve.mjs` ([docs/DEVELOP.md](docs/DEVELOP.md)).
5. **Test.** `node scripts/qa/qa.mjs --tier changed`. 0 FAIL.
6. **PR** to `main`. In the PR: the ticket, the spec change, the QA summary line,
   `Guide: updated` or `Guide: no change (why)`, and `Platform: port needed` or `Platform: no change`.
7. **Review and merge.** The owner (or a reviewer agent the owner names) reviews. A merge to
   `main` deploys to the live site, so only the owner merges, or an agent when the owner says so.

## Commits

- Make each commit one logical change. Do not mix unrelated changes in one commit.
- Write the commit message in [Conventional Commits](https://www.conventionalcommits.org/) form: `type(scope): summary`.
- Use one of these types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`.
- The scope is optional. Use the scene id for a scene (`feat(play): ...`), `spec` for specs, `qa` for bots.
- Keep the summary short, in the imperative mood, with no period at the end.

## Done means

- The spec matches the game (Status `as built`, a line under "Changes").
- The player guide (`guides/guides.json`, `guides/img/`) matches what a player sees.
- QA has 0 FAIL. A new rule has a check; a new scene has a bot in `qa/bots.js`.
- The ticket says `done` and links the PR.

## Scene rules (so the bots can test them)

- One scene per file: `js/scenes/<id>.js`, and the scene's `id` is the file name. Add it to `js/game.js`.
- All rules live in `step()`. `draw()` only draws.
- `state.over` is `null` while playing, then `'won'` or `'lost'`. `state.score` is a number.
- Random numbers come from `core.rng(seed)`, never `Math.random()`.
- Words a player reads that change by pack go in the pack's `words`.

## Platform changes

`js/platform/` is shared by every game. If you need a change there (a bug, a new helper):
1. Make the change in the factory repo (`platform/`), with a PR there.
2. Sync it into this game: `node factory/sync-platform.mjs <this folder>` (in the factory repo).
3. Until then, work around it in your scene, and write `Platform: port needed (what)` in your PR.

## Test

| Tier | Command | When |
|---|---|---|
| smoke | `node scripts/qa/qa.mjs --tier smoke` | any time, as you work |
| changed | `node scripts/qa/qa.mjs --tier changed` | before every PR and after each fix |
| full | `node scripts/qa/qa.mjs --tier full` | before a release, after shared code changes |

Setup once: `cd scripts/qa && npm i && npx playwright install chromium`.
After a FAIL, re-run only that check: `--only gameplay.play`. Every check: [scripts/qa/README.md](scripts/qa/README.md).

## Deploy

- Normal: merge to `main`. Cloudflare Workers Builds deploys it ([docs/DEPLOY.md](docs/DEPLOY.md)). No GitHub Actions.
- Fallback: `scripts/deploy.sh --preview` (preview link) or `scripts/deploy.sh` (live, only when the owner says so).
- The bar for "production": [docs/PRODUCTION.md](docs/PRODUCTION.md).

## Site rules

- No build step. Static files only. The CSP allows no inline script or style.
- The test hook `window.game` is on only with `?test=1`.
- Files that must not be on the site go in `.assetsignore`.
