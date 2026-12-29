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
| `/?mode=<id>&level=2` | open one scene, and a level of it |
| `/?style=pixel` | art style: `cartoon`, `lowfi`, `pixel` |
| `/?pack=<name>` | a pack from `js/game.js` |
| `/?test=1` | test hook: `window.game` in the console. Time moves only with `game.step(n)`. |
| `/?tune=1` | sliders for the scene's `feel` numbers while you play. Works on a phone. |
| `/guides/` | the player guide |

## Files

| File | What |
|---|---|
| `js/game.js` | the manifest: title, scenes, packs |
| `js/scenes/<id>.js` | one scene each (rules in `rules`, drawing in `draw`, `pose` or `show`) |
| `js/music/tracks.js` | the music, as data |
| `js/platform/` | the engine (a copy from the factory; do not edit here) |
| `qa/bots.js` | one bot per scene for the QA run |
| `guides/guides.json` | the player guide text |
| `docs/specs/` | what each scene must do |

## A level of a platformer (`--type jump`)

The levels are text in `js/maps.js`: one letter for each tile. Change a letter, then:

```sh
node scripts/levels.mjs --level 2
```

It prints the map with the way of a good player on it, how long it takes, the hardest jumps, and what is wrong: a place where
the player gets stuck, or a thing that nobody can reach.

## A new scene

1. Ticket and spec ([docs/specs/README.md](specs/README.md)).
2. Copy `js/scenes/trail.js` to `js/scenes/<id>.js`, set `id: '<id>'`, and add it to `scenes` in `js/game.js`.
3. Add a bot to `qa/bots.js` and an entry to `guides/guides.json`.
4. `node scripts/qa/qa.mjs --tier changed`.
5. `node scripts/shots.mjs <id>`: the bot plays, and this takes the pictures for the player guide.
