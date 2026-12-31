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
The starter games' full runs take 10 to 30 s. `--jobs 2` runs fewer checks at the same time.

## Checks

Every check fails on a page error or a console error.

| Check | Pass when |
|---|---|
| `boot.load` | the page loads with `?test=1` and `window.game.ready` is true |
| `boot.csp` | the CSP header from `_headers` is sent and nothing breaks it |
| `boot.scenes` | every `js/scenes/<id>.js` is a registered scene, and each runs 2 s and draws |
| `boot.keys` | T changes the art style on the pause screen; in a run T, P and the numbers do nothing; there is one button per scene on the home screen |
| `boot.restart` | the Restart button puts the scene's `state` back to its start (JSON equal) |
| `render.<id>` | every pack x every style draws a picture with at least 6 colours (page view: shows words, no sideways scroll); saves a screenshot |
| `perf.<id>` | a step under 2 ms, a frame under 12 ms (headless, with its pixels, the best of three rounds). 3D: 400,000 triangles and 250 draw calls or fewer on a phone, 1,000,000 and 400 on a computer, because there is no graphics card here to time |
| `smooth.<id>` | (scenes made with `makeRun`) things move evenly at 60, 75, 120 and 144 pictures a second: the real loop runs with a clock that the check makes. A scene says what moves in `moves` |
| `hitch.<id>` | 3D: no new material, large picture or large shape goes to the graphics card after the run started. So the picture never stops for a moment |
| `way.<id>` | a platformer (a scene with `course`): each level can be won, nobody gets stuck, every thing can be reached, and the right moment for the hardest jump is 3 steps long or more. `node scripts/levels.mjs` shows it on the map |
| `gameplay.<id>` | the scene's `act(g)` in `qa/bots.js` wins one of 10 seeds or more (or its own `win()` returns `{ ok: true }`) |
| `gameplay.<id>.idle` | 120 s with no input does not end in `'won'` (or the bot's own `idle()`) |
| `players.<id>` | a careful player wins 80% or more, and wins each level at least once; random presses do worse; one key that is held does not win; a beginner lasts 8 s or more (all play on an upright phone); idle never wins; a good player is never 8 s without points or a hit; Easy is easier than Hard (needs `act`). It also says where average players and beginners get hurt most: make that place easier, or show it earlier |
| `inside.<id>` | the hero is never out of the picture for longer than 0.5 s. The bot plays each level on a phone held both ways and on a computer, and `game.glance()` moves the camera without drawing. A scene says where the hero is with `hand.hero`. A bot with `inside: false` says that the hero may leave |
| `words.<id>` | the player can look at the game: words are on the screen for half of a run at most, and in the middle of the picture for a tenth at most. The bot plays each level on an upright phone and on a computer, as somebody who knows all the moves (no prompts). A game where nothing runs at the player has no limit. A bot can set another one: `words: { words: 0.6, middle: 0.2 }` |
| `touch.<id>` | on a touch phone, a finger on each control the scene uses changes the state: a button, the stick, the thumb that runs (it also slides to and fro), a tap on both halves that jumps, and the thumb that steers a rider (a slow slide is no trick, a flick is one). A thumb that is on the glass before the run begins counts too |
| `mouse.<id>` | on a computer, a mouse that clicks and drags in the game changes the state (a scene with `tap: true` may ask for keys only). In a scene with one stick, or with a thumb that runs or rides, the hero goes to where the mouse points, or (a world to walk in, `touch: { look: true }`) to the ground that the player clicks |
| `keys.<id>` | a key does something too. A bot with `pointerOnly: true` says that the game has no keys |
| `kept.<id>` | a run that is saved and loaded goes on the same way: everything that matters is in `state`, as plain data |
| `end.<id>` | (scenes made with `makeRun`) the result says why, a late tap does not skip it, a new run is new, "Go on" starts from the mark |
| `card.<id>` | a card with `low: true` does not cover the hero, on a phone held both ways and on a computer. The bot plays until one comes. A scene says where the hero is with `hand.hero` |
| `screens.start` | the game opens on the home screen, Play and then Start begin a run, `?mode=` opens the card of that scene |
| `screens.intro` | before a run from the home screen each scene says how to play, on a phone and on a computer: `aim()` in 60 letters or fewer and two to four controls (one is enough) in `how()`. The game waits, Start is on the screen without scrolling, and a double tap on Play does not skip the card. It does not come back after Continue (a scene of several with levels: always, to choose one) |
| `screens.options` | a choice of the game itself (`options` in `js/game.js`) can be taken, and it is still there after a reload |
| `screens.best` | a run is in the list of best runs, a player can type a name, and its letters are not game keys |
| `screens.pause` | Pause stops steps and input, Resume goes on from the same state, Escape opens and closes it, and R asks before it ends a run |
| `phone.sideways`, `phone.upright` | 844x390 and 390x844 touch phone: no sideways scroll, a `fill` game covers the screen (a `wide` one 60% of the width), nothing stretched, every button of home, how to play, pause and the game's own screens can be reached; saves screenshots |
| `computer.small`, `computer.full`, `computer.half` | the same in a window of 1280x720, 1920x1080 and 960x1040 (half of a screen), with a mouse. The main buttons are at least 1/30 of the short side, so nothing gets tiny in a big window |
| `computer.inside` | inside another page, as in claude.ai: a click gives the keys to the game, and a click outside pauses it |
| `computer.slow` | a slow device draws fewer pixels after 2 s, and gets them back when that does not help. A device with no graphics card soon draws as few as possible |
| `phone.same` | the same presses give the same `state` on a wide screen and on a phone held both ways (all with touch, because prompts differ from keys) |
| `guides.load` | `/guides/` shows one page per entry in `guides/guides.json` |
| `sync.guides` | every scene has an entry in `guides/guides.json`, and its pictures are there (`node scripts/shots.mjs` takes them) |
| `sync.specs` | every scene has `docs/specs/<id>.md` with a `**Status:**` line |
| `sync.names` | no two files have names that differ only in capital letters (a Mac and Windows would keep only one of them) |

A game with its own screens (`screens: false`) skips the parts of the `screens`, `phone` and `computer` checks that press the shared
home and pause buttons.

3D is slow here, because there is no graphics card. So only `render`, `phone.*`, `computer.small`, `computer.full` and
`computer.half` draw a 3D picture. In the other checks everything happens but the drawing itself (`blindfold` in
`lib/browser.mjs`), and they look at the state, the page and what goes to the graphics card.

## Tiers

- **smoke:** `boot*`, `screens*`, `render*`, `phone*`, `computer*`, `touch*`, `mouse*`, `keys*`, `kept*`, `end*`, `card*`, `guides*`, `sync*`.
- **changed:** smoke, plus `perf`, `smooth`, `hitch`, `way`, `gameplay`, `idle` and `players` of each scene that a changed
  file reaches by imports. A shared file (`js/main.js`, `js/game.js`, `js/platform/`, `index.html`,
  `style.css`, `_headers`, `wrangler.jsonc`, `scripts/qa/`, `qa/`) runs **full**. So does a file
  under `js/` that no scene reaches. Docs and Markdown run smoke only.
- **full:** everything.

## Bots

`qa/bots.js` exports one entry per scene. Each function runs **inside the page** (Playwright sends
its source), so it can use only what it is given, `window.game` and its own variables.

**`act(g)` is the usual way.** It is called every step and does what a good player would do now:

```js
export default {
  play: {
    keys: ['TAP'],                        // what the masher does: key codes, 'TAP', 'DRAG' or 'UI:<button>'
    // optional limits: share of wins, seconds that a beginner lasts, seconds with nothing, how many runs, how long the longest
    // one is, and (a platformer) how many steps long the right moment for the hardest jump is
    fair: { careful: 0.6, beginner: 5, quiet: 10, runs: 60, seconds: 180, jump: 3 },
    act(g) {
      const st = g.state;
      if (/* danger near */ false) g.press('Space'); else g.release('Space');   // or g.tap()
      g.drag(0.2, 0);                     // a finger that steers: the whole way it still has to go
      if (st.card) g.ui(st.card.picks[0].id);   // a button
    },
  },
};
```

The run plays it on many seeds and on every level as five kinds of player (`js/platform/players.js`):

| Player | How it plays |
|---|---|
| careful | at the right time |
| average | up to 0.12 s late, misses 1 press in 10 or takes another button, does not steer exactly |
| beginner | up to 0.3 s late, misses 1 press in 4, steers slowly and often to the wrong place |
| masher | presses the `keys` without looking |
| idle | does nothing |

They are a guide, not a person: they find a game that is unfair or empty, not one that is fun.

**`win()`** is for a scene that needs its own run. Then `players.<id>` is not tested:

```js
export default {
  play: {
    win() {
      const g = window.game; g.reset();
      for (let i = 0; i < 60 * 90 && !g.state.over; i++) { if (/* danger ahead */ false) g.tap(); g.step(1); }
      return { ok: g.state.over === 'won', detail: `${g.state.over} after ${g.time.toFixed(1)} s` };
    },
    // idle() { ... }        optional: replaces the default "120 s idle does not win"
    // pointerOnly: true     this game has no keys
  },
};
```

The first lines of `js/platform/test.js` list everything that `window.game` can do. In test mode time moves only when the
bot steps it, so a run is the same every time. A bot can read the scene's `state` to look ahead.
For a hard scene, a look-ahead bot can copy `state`, try a move with `step`, and put `state` back.

## A new rule needs a check

When a spec adds a rule, add a check: in the bot (`qa/bots.js`) for scene rules, or in the
factory's `qa.mjs` for a rule every game shares (then sync it to the games).
