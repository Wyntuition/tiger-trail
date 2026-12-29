# Production-ready checklist

The bar for a small static browser game (canvas, no server, phone first, played by kids and
families) before we call it "production". From the crab game's checklist, made general.

- `[x]` = met. Items marked **(platform)** are met by the factory platform when you keep its rules.
- **auto** names the QA check that proves it. An auto item is met only when that check passes.
- **Must** items block a release. **Should** items go in a ticket when they are not met.

## 1. It works (Must)

- [x] Every scene loads and draws in every art style and pack. auto: `render.*`
- [ ] Every scene can be won from start to end. auto: `gameplay.*` (needs a bot per scene)
- [x] Doing nothing never wins, and the end card leads back to play. auto: `gameplay.*.idle`
- [ ] No soft-locks: no spot where the player cannot win or lose. by hand, or a bot per level
- [x] No console errors during any check. auto: every check fails on a console error
- [x] Restart works. auto: `boot.restart`
- [ ] Saved data survives a reload, and a bad saved value does not break the game. by hand (`store.get` has defaults) **(platform)**

## 2. Phone and input (Must)

- [x] Phone held sideways and upright: the game fills the screen, every button can be reached. auto: `phone.*` **(platform)**
- [x] Home, how to play and pause work. auto: `screens.*` **(platform)**
- [x] A finger on each touch control changes the game. auto: `touch.*`. Also play it by hand on a real phone
- [x] Keyboard controls work on desktop. auto: `boot.keys`, bots
- [ ] Each scene shows how to play (help line, first-screen hint). by hand
- [x] Sound on or off is kept after a reload. **(platform)**
- [ ] A pause button; the game pauses when the tab is hidden (the loop stops when hidden **(platform)**).

## 3. Speed (Must)

- [x] A step under 2 ms and a frame under 12 ms. auto: `perf.*`
- [ ] 60 fps on a mid phone. by hand
- [x] First load under 1 MB. The platform is about 80 KB; the 3D part adds about 2.3 MB before compression (Three.js).
- [x] Old cached files cannot mix with new ones: `Cache-Control: no-cache` on `/js/*` in `_headers`.

## 4. Safety and privacy (Must)

- [x] Strict CSP: scripts only from the site, no inline script or style. auto: `boot.csp` **(platform)**
- [x] Security headers: nosniff, frame deny, referrer none, permissions off. `_headers`
- [x] No tracking, no ads, no accounts; only `localStorage`. **(platform)**
- [x] The test hook `window.game` is on only with `?test=1`. **(platform)**
- [ ] Original names, art and music (no copied games, characters or music). by hand

## 5. Code you can keep (Should)

- [x] One source in git; the engine is a synced copy, never edited in the game. **(platform)**
- [x] One scene list: `js/game.js`. Menu, keys and test hook read it. **(platform)**
- [ ] Game rules apart from drawing (`step` vs `draw`), seeded random. by review
- [ ] No dead code. by review

## 6. Release (Must)

- [x] Written deploy steps with QA before deploy and a rollback. [DEPLOY.md](DEPLOY.md)
- [x] Hosting with a preview per PR and one-click rollback (Cloudflare Workers Builds).
- [x] A message if the game cannot start (the help line says so until the game boots). **(platform)**
- [ ] A version or date shows in the game.

## 7. Fun and fair (Should)

- [x] A careful player wins, a player who does not look does worse, a beginner gets time to learn. auto: `players.*`
- [ ] A person played every scene on a phone and wrote down what was hard or unclear.
- [ ] Text is large enough on a phone; colours have enough contrast.
