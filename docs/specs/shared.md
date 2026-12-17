# Shared parts (all scenes)

- **Status:** as built
- **Player guide:** `guides/guides.json`, `shared` block
- **Code:** `js/main.js`, `js/game.js`, `js/platform/` (a copy; change it in the factory repo), `index.html`, `style.css`, `_headers`

## Rules

- One menu button per scene (hidden when there is one scene). Number keys open scenes, unless `js/game.js` sets `keys`.
- T changes the art style (Cartoon, HD low-fi, Pixel). P changes the pack. R restarts. Looks never change rules.
- Style, sound on or off and saved data are kept in `localStorage`, under names that start with the game id.
- Works on a landscape phone (844x390): no sideways scroll, the canvas uses at least 60% of the width.
- Strict CSP from `_headers`: no inline script or style, `'self'` only.
- The test hook `window.game` exists only with `?test=1`.
- URL options: `?mode=<scene>`, `?style=`, `?pack=`, `?test=1`.

## Acceptance checks

- `boot.load`, `boot.csp`, `boot.scenes`, `boot.keys`, `boot.restart`
- `phone.layout`, `guides.load`, `sync.guides`, `sync.specs`

## Changes

- Starter from the game factory.
