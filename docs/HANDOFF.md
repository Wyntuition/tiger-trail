# Handoff: Tiger Trail

Full brief (goal, metrics, fun plan, tigers and climates, kit gaps): https://claude.ai/artifact/6ZpBdtQ19etAxVbfpLHdbE

## State on 2026-12-17

- Made with tiny-game-kit `factory/new-game.mjs` (PR 1 branch, platform 0.1.0). The starter `play` scene is replaced by `trail`.
- Works: 3D board world (9 regions, terrain, trees, volcano, sanctuary), walking tigers (cubs for Bengal and Amur,
  stone statues for the 3 extinct tigers), 3 players, pick 1 of 2 cards, Tiger cards, climate events, catch-up luck,
  fact cards, win/lose, drag or Q/E to turn the camera. It boots with no errors; one frame takes about 10 ms in headless Chromium.
- Not done: `qa/bots.js` (bot: pick `g.current.bestCard()`, press Space; seed 1 must win), `docs/specs/trail.md`,
  `guides/guides.json` entry, `docs/facts.md` (a source for every number in `js/tigers.js`), full QA run, phone check.
- Known issues: the red piece hides inside the start tile; the edge mountains fill the view at the first corner;
  the frame time (10 ms) is close to the 12 ms QA limit; the dusk pack is not checked.

## Files

| File | What |
|---|---|
| `js/tigers.js` | 9 regions: tiger, place, climate, status, facts; how scientists group tigers |
| `js/view3d.js` | 3D on the 2D canvas: meshes, camera, back-face cull, painter's sort, fog |
| `js/world.js` | tiles, climate events, trail layout, terrain, trees, landmarks |
| `js/models.js` | tiger and player piece models |
| `js/scenes/trail.js` | the scene: rules in `step()`, 3D view and HUD in `draw()` |
