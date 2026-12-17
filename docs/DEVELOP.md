# Run the game on your computer

You need Node 20 or newer. No install for the game itself.

```sh
node scripts/serve.mjs          # http://127.0.0.1:8080/
node scripts/serve.mjs --lan    # also a link for a phone on the same Wi-Fi
```

The server sends the real `_headers` (strict CSP), so what works here works on the live site.
Edit a file, then reload the page. There is no build step.

## Useful links

| Link | What |
|---|---|
| `/?mode=<id>` | open one scene |
| `/?style=pixel` | art style: `cartoon`, `lowfi`, `pixel` |
| `/?pack=<name>` | a pack from `js/game.js` |
| `/?test=1` | test hook: `window.game` in the console. Time moves only with `game.step(n)`. |
| `/guides/` | the player guide |

## Files

| File | What |
|---|---|
| `js/game.js` | the manifest: title, scenes, packs |
| `js/scenes/<id>.js` | one scene each (rules in `step`, drawing in `draw`) |
| `js/platform/` | the engine (a copy from the factory; do not edit here) |
| `qa/bots.js` | one bot per scene for the QA run |
| `guides/guides.json` | the player guide text |
| `docs/specs/` | what each scene must do |

## A new scene

1. Ticket and spec ([docs/specs/README.md](specs/README.md)).
2. Copy `js/scenes/play.js` to `js/scenes/<id>.js`, set `id: '<id>'`, and add it to `scenes` in `js/game.js`.
3. Add a bot to `qa/bots.js` and an entry to `guides/guides.json`.
4. `node scripts/qa/qa.mjs --tier changed`.
