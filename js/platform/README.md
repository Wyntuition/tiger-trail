# Platform

The small engine every game in this factory uses. Plain ES modules, no build step, no
framework, and nothing inline, so it works with a strict CSP (`script-src 'self'`).
A game gets a copy of this folder at `js/platform/` (made by `new-game.mjs`, kept up to date
by `sync-platform.mjs`). Do not edit the copy in a game; change it here and sync.

| File | What it does |
|---|---|
| `core.js` | Canvas (960x540 logical px, any screen size), fixed 60 Hz loop, keys, touch pad, hold buttons, tap-and-swipe mode, scenes, packs (colours + words), art style, overlays, save data (`store`), seeded `rng`. |
| `styles.js` | Art styles as a setting: Cartoon (smooth), HD low-fi (320x180), Pixel (dithered). Looks only, never rules. |
| `kit.js` | Draw in both renderers with one call (`begin`/`end`), HUD text, cards, hearts, bars, cached sprites. |
| `sound.js` | Sound effects made with Web Audio. No files. |
| `music.js` | Music engine: tracks are data, made with Web Audio. Load it only when a scene needs it. |
| `shell.js` | `boot(manifest)`: scene buttons, Menu, Style, Pack, Sound, Restart, help line, keys, start scene from `?mode=`. |
| `test.js` | `window.game` for bots, only with `?test=1`. Time moves only when a test steps it. |
| `page.css` | Page layout, phone landscape full screen, touch controls. Colours are CSS variables. |

## A scene

```js
export function makePlay() {
  const s = {
    id: 'play', tap: false, touch: { pad: true, buttons: ['TA'] },
    title: (w) => 'Play',
    help: (w, touch) => touch ? 'Hold the pad to move.' : 'Arrows move.',
    state: null,
    enter() { if (!s.state) s.reset(); },
    reset(seed = 1) { s.state = { x: 100, score: 0, over: null }; },
    step() { /* rules: read core.K / core.PRESSED, change s.state */ },
    draw(renderer) { const g = kit.begin(renderer); /* world */ kit.end(); /* HUD */ },
  };
  return s;
}
```

Rules for scenes, so the QA bots can test them:

- All rules live in `step()`. `draw()` only draws.
- `state.over` is `null` while playing, then `'won'` or `'lost'`.
- `state.score` is a number when the scene has a score.
- Use `core.rng(seed)` for random numbers, never `Math.random()`, so a run can be repeated.
