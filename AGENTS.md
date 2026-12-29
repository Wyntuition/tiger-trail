# Agent rules

These rules apply to every agent and every person that commits to this repo.
This game was made with the game factory. `js/platform/` and `scripts/` are copies from the
factory repo (see `PLATFORM.md`): do not edit them here.

## Workflow

Every change goes this way. Small fixes too.

1. **Ticket.** One file in [docs/work/](docs/work/README.md). Skip it only for a typo.
2. **Spec.** Change the scene's spec in [docs/specs/](docs/specs/README.md) first (or write one
   for a new scene). The spec is the first commit of the PR.
3. **Fun first** (a new scene, or a change to how it plays). Build only the main move, with plain shapes.
   [docs/FUN.md](docs/FUN.md) has what we learned from all our games. Give the owner a link to play on a phone. Ask what feels wrong, change it, and repeat until they want to play again.
   - Feel numbers are in the scene's `feel`. `?tune=1` shows sliders for them.
   - Write what the owner said, in their words, in [docs/feedback.md](docs/feedback.md). Read it before you change a scene.
   - Players do not read help text. Show each move in the game at the moment they need it.
   - Then the art, the menus and the guide.
4. **Worktree and branch.** One git worktree per ticket, so parallel work never shares files:
   ```sh
   git fetch origin
   git worktree add ../tiger-trail-NNN -b feat/NNN-short-name origin/main   # fix/, docs/, ... as fits
   cd ../tiger-trail-NNN
   ```
   If your tool gives you a branch name, use that name instead. After the merge:
   `git worktree remove ../tiger-trail-NNN && git branch -d feat/NNN-short-name`.
5. **Build.** Run it with `node scripts/serve.mjs` ([docs/DEVELOP.md](docs/DEVELOP.md)).
6. **Test.** `node scripts/qa/qa.mjs --tier changed`. 0 FAIL.
7. **PR** to `main`. In the PR: the ticket, the spec change, the QA summary line,
   `Guide: updated` or `Guide: no change (why)`, and `Platform: port needed` or `Platform: no change`.
8. **Review and merge.** The owner (or a reviewer agent the owner names) reviews. A merge to
   `main` deploys to the live site, so only the owner merges, or an agent when the owner says so.

## Commits

- Make each commit one logical change. Do not mix unrelated changes in one commit.
- Write the commit message in [Conventional Commits](https://www.conventionalcommits.org/) form: `type(scope): summary`.
- Use one of these types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`.
- The scope is optional. Use the scene id for a scene (`feat(play): ...`), `spec` for specs, `qa` for bots.
- Keep the summary short, in the imperative mood, with no period at the end.

## Done means

- The spec matches the game (Status `as built`, a line under "Changes").
- The player guide (`guides/guides.json`, `guides/img/`) matches what a player sees. `node scripts/shots.mjs` takes the pictures.
- You went through [docs/FUN.md](docs/FUN.md) with the game on a phone.
- QA has 0 FAIL. A new rule has a check; a new scene has a bot in `qa/bots.js`, and `players.<id>` shows it is fair.
- The ticket says `done` and links the PR.

## Scene rules (so the bots can test them)

- One scene per file: `js/scenes/<id>.js`, and the scene's `id` is the file name. Add it to `js/game.js`.
- Make a scene with `makeRun()` (`js/platform/run.js`). It has points, hearts, levels, stars, badges, prompts and the result.
  Look in [js/platform/README.md](js/platform/README.md) before you write a helper: it may be there.
- All rules live in `rules()`. `draw()`, `pose()` and `show()` only show the state.
- `state` is plain data. Meshes and page elements stay out of it.
- `state.over` is `null` while playing, then `'won'` or `'lost'`. `state.score` is a number.
- Random numbers come from `run.r()` or the `random` of `start()`, never `Math.random()`.
- Words a player reads that change by pack go in the pack's `words`.

## Platform changes

`js/platform/` is shared by every game. If you need a change there (a bug, a new helper):
1. Make the change in the factory repo (`platform/`), with a PR there.
2. Sync it into this game: `node factory/sync-platform.mjs <this folder>` (in the factory repo).
3. Until then, work around it in your scene, and write `Platform: port needed (what)` in your PR.

It goes the other way too: a part of this game that another game could use (an input, an effect, a kind of level) belongs in
the platform. The factory's list of games (`factory/games.json`) says for each file of this game what it is for the platform.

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
