# QA

One command checks that the game loads, draws in every look, fits a phone, and that **every
scene can be won** by a bot in the real game page. Each run writes a report with numbers.
From the crab game's QA script, made general: it reads the scenes from `js/scenes/*.js` and the
bots from `qa/bots.js`, so a new scene needs no change here.

This folder is a copy from the game factory. Do not edit it in a game; change it in the factory repo.

## Run it

Setup once: `cd scripts/qa && npm i && npx playwright install chromium` (Node 20+).

```sh
node scripts/qa/qa.mjs --tier smoke     # boot, one render per scene, phone, guide, sync
node scripts/qa/qa.mjs --tier changed   # smoke + speed and bots of the scenes your changes reach (vs origin/main)
node scripts/qa/qa.mjs --tier full      # everything (the default)
node scripts/qa/qa.mjs --tier changed --list   # show the pick, run nothing
node scripts/qa/qa.mjs --only gameplay.play    # one check, a group (render) or a prefix (gameplay.*)
```

Output: `scripts/qa/reports/<date-time>/report.md`, `report.json` and `shots/<scene>.png`.
Exit code 1 when a check fails. No GitHub Actions: run it by hand or from a local script.
The starter game's full run takes about 3 s.

## Checks

Every check fails on a page error or a console error.

| Check | Pass when |
|---|---|
| `boot.load` | the page loads with `?test=1` and `window.game.ready` is true |
| `boot.csp` | the CSP header from `_headers` is sent and nothing breaks it |
| `boot.scenes` | every `js/scenes/<id>.js` is a registered scene, and each runs 2 s and draws |
| `boot.keys` | T changes the art style; there is one menu button per scene |
| `boot.restart` | the Restart button puts the scene's `state` back to its start (JSON equal) |
| `render.<id>` | every pack x every style draws a picture with at least 6 colours; saves a screenshot |
| `perf.<id>` | a step under 2 ms, a frame under 12 ms (headless, average) |
| `gameplay.<id>` | the scene's bot in `qa/bots.js` returns `{ ok: true }` |
| `gameplay.<id>.idle` | 120 s with no input does not end in `'won'` (or the bot's own `idle()`) |
| `phone.layout` | 844x390 touch phone: no sideways scroll, canvas at least 60% of the width |
| `guides.load` | `/guides/` shows one page per entry in `guides/guides.json` |
| `sync.guides` | every scene has an entry in `guides/guides.json` |
| `sync.specs` | every scene has `docs/specs/<id>.md` with a `**Status:**` line |

## Tiers

- **smoke:** `boot*`, `render*`, `phone*`, `guides*`, `sync*`.
- **changed:** smoke, plus `perf`, `gameplay` and `idle` of each scene that a changed file
  reaches by imports. A shared file (`js/main.js`, `js/game.js`, `js/platform/`, `index.html`,
  `style.css`, `_headers`, `wrangler.jsonc`, `scripts/qa/`, `qa/`) runs **full**. So does a file
  under `js/` that no scene reaches. Docs and Markdown run smoke only.
- **full:** everything.

## Bots

`qa/bots.js` exports one entry per scene. `win()` runs **inside the page** (Playwright sends
the function's source), so it can use only `window.game` and its own variables:

```js
export default {
  play: {
    win() {
      const g = window.game; g.reset();
      for (let i = 0; i < 60 * 90 && !g.state.over; i++) { if (/* danger ahead */ false) g.tap(); g.step(1); }
      return { ok: g.state.over === 'won', detail: `${g.state.over} after ${g.time.toFixed(1)} s` };
    },
    // idle() { ... }   optional: replaces the default "120 s idle does not win"
  },
};
```

The test hook (`js/platform/test.js`) gives `step(n)`, `press(code)`, `release(code)`, `tap()`,
`pointer(x, y)`, `state`, `time`, `reset()`, `setScene()`. In test mode time moves only when the
bot steps it, so a run is the same every time. A bot can read the scene's `state` to look ahead.
For a hard scene, a look-ahead bot can copy `state`, try a move with `step`, and put `state` back.

## A new rule needs a check

When a spec adds a rule, add a check: in the bot (`qa/bots.js`) for scene rules, or in the
factory's `qa.mjs` for a rule every game shares (then sync it to the games).
