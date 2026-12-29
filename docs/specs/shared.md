# Shared parts (all scenes)

- **Status:** as built
- **Player guide:** `guides/guides.json`, `shared` block
- **Code:** `js/main.js`, `js/game.js`, `js/platform/` (a copy; change it in the factory repo), `index.html`, `style.css`, `_headers`

## Rules

- The game opens on the home screen. With several scenes, home has a button for each one, number keys open them there (unless `js/game.js` sets `keys`), and each shows how to play the first time.
- The pause button, Escape, leaving the tab, or (on a computer) a click outside the game pauses it. After a pause: "Ready?", then it goes on.
- In a run, R opens the pause screen at Restart, and T, P and the number keys do nothing. They are too near to the keys that steer.
- A run stays when the page loads again (for one hour). Home then says "Continue".
- Each level has three stars and a list of the five best runs. The Best runs screen shows the names of the players and their badges.
- After a loss the player can go on from the last mark with 80% of the points.
- Easy, Normal and Hard (a scene with `skills: true`): Easy has two more hearts, Hard gives 1.5 times the points for a win.
- On the pause screen T changes the art style (Cartoon, HD low-fi, Pixel) and P the pack. Looks never change rules.
- Style, sound on or off, names, scores and saved data are kept in `localStorage`, under names that start with the game id.
- Works on a phone held sideways (844x390) and upright (390x844): the game fills the screen, no sideways scroll, every button can be reached.
- Strict CSP from `_headers`: no inline script or style, `'self'` only.
- The test hook `window.game` exists only with `?test=1`.
- URL options: `?mode=<scene>`, `&level=`, `?style=`, `?pack=`, `?test=1`, `?tune=1`.

## Acceptance checks

- `boot.load`, `boot.csp`, `boot.scenes`, `boot.keys`, `boot.restart`
- `screens.start`, `screens.intro`, `screens.pause`, `screens.best`
- `touch.*`, `keys.*`, `kept.*`, `end.*`
- `computer.small`, `computer.full`, `computer.half`, `computer.inside`, `computer.slow`, `mouse.*`, `smooth.*`
- `phone.sideways`, `phone.upright`, `phone.same`, `guides.load`, `sync.guides`, `sync.specs`

## Changes

- Starter from the game factory.
