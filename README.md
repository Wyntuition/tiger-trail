# Tiger Trail

A board game on a real trail in 3D: three tigers, four climates, one way home. Static files only, no build step.
Made with the game factory: the engine is in `js/platform/` (a copy, see `PLATFORM.md`).

The models and pictures are made by code in [studio/](studio/README.md). `node qa/balance.mjs` tests the rules, and
`node qa/feet.mjs` tests the walk. The version before the platform is `prototype/` on the branch `claude/vision-prototype`.

| I want to | Read |
|---|---|
| Play it or preview a change | [docs/DEVELOP.md](docs/DEVELOP.md): `node scripts/serve.mjs` |
| Know how work is done here | [AGENTS.md](AGENTS.md) |
| Know what makes a game good | [docs/FUN.md](docs/FUN.md) |
| Know what a scene must do | [docs/specs/](docs/specs/README.md) |
| Add a ticket | [docs/work/](docs/work/README.md) |
| Test it | [scripts/qa/README.md](scripts/qa/README.md) |
| Deploy or roll back | [docs/DEPLOY.md](docs/DEPLOY.md) |
| Know if it is ready for players | [docs/PRODUCTION.md](docs/PRODUCTION.md) |
