# Platform

The small engine that every game of this factory uses. Plain ES modules, no build step, no framework, and nothing
inline, so it works with a strict CSP (`script-src 'self'`). A game gets a copy of this folder at `js/platform/`
(made by `new-game.mjs`, kept up to date by `games.mjs update`). Do not edit the copy in a game; change it here.

The first lines of each file say how to use it, with an example. This page says what there is and which rules a scene has.

## What is here

**A run: what makes it a game**

| File | What it gives |
|---|---|
| `run.js` | `makeRun({...})` makes a scene with points that have a name, a multiplier, lives, safe time after a hit, prompts, cards with choices or questions, rivals, levels, stars, badges, a result, and "Go on from here" after a loss. It also gives `draw()` the places between two steps. |
| `hand.js` | One finger, a mouse or keys, all the same for the rules: steer, tap, hold, let go, swipe, flick, aim. Also one or two sticks: with a mouse the hero goes to where it points. In a 3D world: look round, come nearer, and the place on the ground that the player taps. |
| `slide.js` | The left thumb of a game that runs left and right. It comes down anywhere on its side: hold = run, a small slide = turn round, let go = stop. A tap anywhere on the screen jumps. |
| `levels.js` | What the player won in each level, and how hard the player wants it: Easy, Normal, Hard. |
| `hud.js` | The words on the screen: score, hearts, the way to the end with the rivals on it, one short line for named points (one at a time), a prompt, a card, the result. |
| `fx.js` | Sparks, shake, flash and buzz, in 2D, 3D and page scenes. |
| `beat.js` | Rules on the beat of the music, for a rhythm game or a world that moves with the song. |
| `turns.js` | Whose turn it is, and computer players that think for a moment. |
| `scores.js`, `who.js`, `best.js` | The five best runs of each level with the names of the players, badges, and the Best runs screen. |
| `kept.js` | A run stays when the page loads again. Home then says "Continue". |

**A game that is seen from the side (a platformer)**

| File | What it gives |
|---|---|
| `map.js` | A map of tiles made from text. A letter is a wall, a thin floor, a spring, a loose floor, something that hurts, or a thing of the game. |
| `body.js` | A body that runs, jumps, climbs and falls on a map. It can also walk up a wall like a crab. A jump that is a little late or early still counts. |
| `swing.js` | Lamps, ropes and vines: the body holds on to one, swings, and a press lets it fly on. |
| `camera.js` | A camera that looks ahead and does not go up and down with each jump. |
| `way.js` | Finds the way through a level with the game's own rules, also up walls and from rope to rope: it can be won, nobody gets stuck, everything can be reached. It also plays the level for the bots. |

**A game where somebody walks in a 3D world**

| File | What it gives |
|---|---|
| `3d/walker.js` | A body that walks on land like an animal or a person: it turns, speeds up and stops smoothly, swims, and walks round what is in its way. |
| `3d/follow.js` | A camera behind it. The player can look round and come nearer; then it glides back. |

**How it looks and sounds**

| File | What it gives |
|---|---|
| `core.js` | The loop (60 steps in a second), scenes, views, screen shape, keys, touch pad, packs, saved data (`store`), seeded `rng`. |
| `kit.js` | 2D drawing with one call for all art styles: text, buttons, cards, bars, kept pictures, and `place()` for a large picture that fills the screen. |
| `backdrop.js` | A 2D place with depth: sky, sun or moon, stars, clouds, hills. |
| `styles.js` | Art styles as a setting: Cartoon, HD low-fi, Pixel. Looks only, never rules. |
| `page.js` | The page view: boards, cards, quizzes and stories made with normal page elements. It also lies on top of a 2D or 3D picture: a hand of cards, a map. |
| `3d/` | The 3D view (Three.js): sky, light and fog in three colours, bloom and speed blur, sparks, bands of light, many equal things in one draw call (`many.js`), a figure of many parts in a few (`fuse.js`), models from Blender, shadows. It prepares everything before the run. Only in games that use it. |
| `sound.js` | Sound effects made with Web Audio. No files. A game can add sounds that go on, such as wind and rain. |
| `music.js`, `jukebox.js` | Music made with Web Audio. A track is data. Parts of it come and go with the play. |

**Screens and tests**

| File | What it gives |
|---|---|
| `shell.js`, `page.css` | `boot(manifest)`: home, how to play, pause, settings, a choice of levels. |
| `guide/` | The page of the player guide. |
| `test.js` | `window.game` for the bots, only with `?test=1`. Time moves only when a test steps it. |
| `players.js` | Test players: careful, average, beginner, masher (does not look), holder (only holds one key), idle. It also says where average players get hurt. |
| `tune.js` | Sliders for a scene's `feel` numbers, only with `?tune=1`. |

## A scene

```js
import * as core from '../platform/core.js';
import * as kit from '../platform/kit.js';
import { makeRun } from '../platform/run.js';

export const makeScene = () => makeRun({
  id: 'play', music: 'theme', lives: 3,
  title: (w) => 'Play',
  help: (w, touch) => (touch ? 'Drag to move.' : 'Arrow keys move.'), // one line for screen readers and old games
  aim: () => 'Reach the end.',                                      // the card before a run: what to do ...
  how: (w, touch) => [[touch ? 'Drag' : 'Arrow keys', 'Move']],     // ... and two to four controls
  levels: [{ id: 'one', name: 'First hills', seed: 4, speed: 5 }],
  goals: [{ name: 'Reach the end', is: (st) => st.over === 'won' }],
  feel: { reach: 40 },                                              // sliders with ?tune=1
  start(random, level) { return { x: 0, speed: level.speed }; },    // the state of a new run
  rules(st, hand, run) {                                            // one step, 60 in a second
    st.x += hand.dx * this.feel.reach;
    run.teach('move', 'Drag to move', 'Arrow keys: move');
    if (st.x > 10) { run.gain('Home', 100); run.win(); }
  },
  draw(renderer) { const g = kit.begin(renderer); /* the world */ kit.end(); },
});
```

The five starters (`starters/`) are finished examples. A scene can also be a plain object with `enter`, `reset`, `step`,
`draw` and `state` (see `core.js`), for something that is not a run.

Rules for every scene, so that the bots can test it and a run can be kept:

- All rules are in `rules()` (or `step()`). `draw()`, `pose()` and `show()` only show the state.
- `state` is plain data: numbers, lists, text. No meshes, page elements or functions.
- `state.over` is `null` while playing, then `'won'` or `'lost'`. `state.score` is a number.
- Random numbers come from `run.r()`, or from the `random` that `start()` gets. Never `Math.random()`.
- The rules never read the size of the screen: the same presses give the same run on every phone.
- Numbers that set the feel (speed, jump, gravity) are in `feel`.
- A button on a canvas (`kit.button`) or a page (`button`) puts `'UI:<id>'` in `core.PRESSED`.
- Colours and words that a pack changes are in `packs` in `js/game.js`. What only one scene uses is under the scene's id.

## An even picture on every screen

The rules make 60 steps in a second. A phone or a computer shows 60, 75, 120 or 144 pictures. So say what moves:

```js
  moves: (st) => [st.hero, [st, 'x', 'speed'], [st.cat, 'x', 'y', 60]],
```

Then `draw()`, `pose()` and `show()` get these numbers (and `st.t`) between the last two steps. Without `moves` a game is
jerky on a fast screen, and `smooth.*` fails. A thing alone means its `x`, `y` and `z`. A number at the end says how far is
too far: more than 60 px in one step is no way, but a jump to another place. When only the time moves things, say
`moves: () => []`.

- What moves by itself in `draw()` (a camera, a cloud) uses `core.dt`, the seconds since the last picture. Never count pictures.
- 3D: make everything in `build()`, also what comes later (`Pool.fill`). Never hide a light later: set its intensity to 0.
  Or the picture stops when the thing comes, and `hitch.*` fails.
- A device that is too slow gets fewer pixels after about 2 s. You do not have to do anything for it.

## A platformer

`node factory/new-game.mjs <folder> --type jump` makes one. A level is text, one letter for each tile:

```js
import { makeMap } from '../platform/map.js';
import { newBody, move, JUMP } from '../platform/body.js';

const map = makeMap([
  '....o......',
  'S...==...G.',
  '####..#####',
]);
// in makeRun({ ... }):
start: () => ({ cat: newBody(60, 80) }),                                                // its middle and its feet, in px
rules(st, hand, run) {
  const did = move(st.cat, map, this.feel, { dir: hand.dir, hit: hand.hit, hold: hand.down });
  if (did & JUMP) run.play('jump');
},
course: (level) => ({ map, feel, start: [60, 80], goal: [380, 80], things: [{ name: 'a light', x: 180, y: 20 }] }),
danger: (st) => (x, y, k) => false,                                                     // is it bad there in k steps?
```

With `course` the tests know the level. `way.*` proves that it can be won, and `node scripts/levels.mjs` prints it with the
way of a good player on it: use that while you draw a level. With `danger` the bot also keeps away from foes.

- `touch: { run: true }`: the left thumb comes down anywhere on its side. Hold = run, the way the hero looks. A slide of 10 px turns
  round at once, also a slow one. A flick up jumps, and a pull down falls through a thin floor. A tap anywhere on the screen
  jumps (`hand.hit`), and there is no button to find: a sign shows where the other thumb can tap, until it did it two times.
  Say in `rules()` where the hero looks: `hand.face = st.cat.face`. On a computer it is the same as one stick: keys, or the mouse.
- `touch: { ride: true }`: for a hero that goes forward by itself, such as a skier, a surfer or a car that jumps. The first finger
  comes down anywhere, and how far it slides to a side is `hand.dir`, -1..1. A quick slide is a stroke for a trick in the air:
  `hand.stroke` is `[x, y]` in the step when it begins, each -1, 0 or 1, so there are eight ways. `hand.kept` is true until the finger
  comes back or lets go: end the trick then, at the next moment when the hero is upright. A short tap and a flick up are `hand.hit`.
  On a computer the arrow keys steer, and in the air they do the tricks (two together for the ways between). A mouse: how far it is
  beside the hero is `hand.dir`, a drag is a stroke, a click is `hand.hit`. Say in `draw()` where the hero is: `hand.hero = [x, y]`.
- `feel: { crawl: 4 }`: a push against a wall walks up it, 4 px in a step. All walls of the map can be climbed.
- Ropes: the first lines of `swing.js` show the few lines for `rules()`. Tell the tests with `swings` in `course()`.
- `run.hurt(why)` with a short `why`: the report of `players.*` counts the places where average players get hurt. Look there
  first when a level is not fair.

## A world to walk in

A thumb or the arrow keys walk, a tap on the ground is a place to go to, and the other thumb or the mouse looks round:

```js
import { newWalker, seek, walk } from '../platform/3d/walker.js';
import { ahead, follow, newCamera, show } from '../platform/3d/follow.js';

const land = { height: (x, z) => Math.sin(x / 9) + Math.cos(z / 7) };
// in makeRun({ ... }):
view: '3d', touch: { stick: true, look: true }, land: land.height,
start: () => ({ cat: newWalker(0, 0, 0, land), cam: newCamera([0, 1, 0], 0), to: null }),
rules(st, hand, run) {
  const { cat } = st, far = Math.min(1, Math.hypot(hand.dir, hand.dirY));
  if (hand.place) st.to = hand.place;                                             // [x, y, z] of the ground under the finger
  if (far > 0.1) st.to = null;
  if (st.to) { if (seek(cat, land, st.to[0], st.to[2], 2.3, { stop: true })) st.to = null; }
  else walk(cat, land, far > 0.1 ? ahead(st.cam, hand) : cat.heading, 2.3 * far);     // forward is where the camera looks
  follow(st.cam, { at: [cat.x, cat.y + 1, cat.z], yaw: cat.heading }, hand);
},
moves: (st) => [[st.cat, 'x', 'y', 'z', 'heading'], [st.cam, 'x', 'y', 'z', 'yaw', 'high', 'far']],
build(world) { world.shadows(30); /* the ground and the cat, with castShadow and receiveShadow */ },
pose(world, { cat, cam }) { /* put the cat in its place */ show(world.camera, cam); world.shadeAt(cat.x, cat.y, cat.z); },
```

`factory/selftest/parts/` in the factory repo is this example as a whole game. A world with many plants is a lot of work for a phone. `film: false` in the scene takes away the screen effects, and
`world.pixels` says how many pixels it draws at most. The first lines of `3d/view3d.js` say more.

## A card with a question

```js
// in rules():
run.ask({ tag: 'Question 2 of 5', title: 'Why is it wet here?', picks: [{ id: 'a0', label: 'It snows' }, { id: 'a1', label: 'The tides' }] });
// after an answer. A choice with a mark shows how good it was, and only the large button goes on:
picked(st, id, run) {
  if (id === 'go') return;
  run.ask({ title: 'Why is it wet here?', picks: [{ id: 'a0', label: 'It snows', mark: 'wrong' }, { id: 'a1', label: 'The tides', mark: 'right' }],
    why: 'The sea comes in two times each day.', note: 'Source: ...', main: { id: 'go', label: 'Go on' } });
},
```

- `live: true`: the world goes on behind the card. If not, the game waits.
- `low: true`: the card is at the bottom, or at the right on a phone held sideways. `world.shift = aside()` (`hud.js`) in `pose()`
  moves a 3D picture so that the card does not cover the hero.
- The keys 1, 2 and 3 choose too. A card takes no answer in its first 0.2 s, because the player may still tap to play.

## Views: 2D, 3D, page, and what comes next

A scene's rules never know how they are shown. `view` picks the part that shows them:

| `view` | For | The scene has | A place for sparks and points |
|---|---|---|---|
| `'2d'` (default) | side scrollers, shooters, puzzles on a canvas | `draw(renderer)` | `[x, y]` |
| `'3d'` | flying, racing, walking in a world | `build(world)`, `pose(world, state)`, and `draw()` for a HUD | `[x, y, z]` |
| `'page'` | boards, cards, quizzes, words, stories | `mount(root)`, `show(root)` | an element: `'.hero'` |

A 2D or 3D scene may have `mount(root)` and `show(root)` too. Then this page lies on top of its picture, for a hand of cards or
a map. A press goes through it, except on a button.

One game can mix them: a 3D race with a page for the shop. Put the views you use in `js/game.js`
(`views: [view3d, page]`). For a kind of game that none of these fit, write a new view: an object
with `enter`, `leave`, `draw` and `look` (see "views" in `core.js`). Input, saves, scores, sound,
menus and tests then work as they are.

## Levels, stars and how hard it is

- `levels` is a list. `start()` gets the row of the level, so all levels use the same rules. A level with a `seed` is the
  same each time, so a player can learn it. Without a seed each run is new.
- `goals` gives up to three stars. Make one for the end, one for care and one for skill.
- `skills: true` lets the player choose Easy (two more lives), Normal or Hard (half as many points again for a win).
  Each has its own best runs and stars.
- `run.mark('the bridge')`: after a loss the player can go on from there, with 80% of the points. `run.ease(30, 45)` makes
  it a little easier each time, so that everybody can see the end.
- `badges` are things to collect. The Best runs screen shows them for each player of the phone.
- `race: (st) => [{ way: 0.4, colour: '#f66' }]`: rivals, as dots on the bar that shows `st.way`. `summary(st)` gives an element
  for the result: who was where, what the player found. `wonText` and `lostText` can be a function of the state.

## Music

`tracks` in `js/game.js` gives the file, and `music` in the scene gives the track. `layers: (state) => ({ drums: state.mult > 1 })`
turns parts on and off, so the music grows with the play. With `beat: makeBeat({ bpm, start })` the run is the clock:
the music starts on beat 0, waits with the game, and jumps back in line when a slow phone loses time.

## Screens

`shell.js` makes these for every game. The words come from `title`, `tagline` and each scene's `title()`, `aim()` and `how()`.

- **Home:** the name, one line, Play (or Continue), the levels, how hard, Best runs, and a button for each scene.
  With `poster: true` in `js/game.js` the picture of the game stays clear: the words are over and under it, or on the left side
  of a wide window. A 3D picture then moves to the right by itself. A 2D scene draws its hero on the right.
- **How to play:** a card before each run that starts from the home screen, from a link, or with the next kind of game. The game
  waits behind it until the player presses Start. It shows `aim()` and the controls of `how()`, for a finger or for keys and mouse.
  It does not come after "Continue", "Again" or the next level of the same scene. With several scenes it is also where the player
  chooses a level. A scene with no `how()` shows `help()`.
- **Pause:** the round button at the top right, Escape, when the player leaves the tab, or (on a computer) a click outside
  the game. The game waits.
- **Result:** what the player got, the stars, new badges, and what comes next. A tap just after the end cannot skip it.
- **A choice of the game's own:** `options: [{ id: 'camera', label: 'Camera', set(id) {}, picks: [{ id: 'near', label: 'Near', help: '...' },
  { id: 'far', label: 'Far' }] }]` in `js/game.js`: a row of buttons on the home and the pause screen. `set` gets the choice at the
  start and each time it changes, and the choice is kept. It is also the way to let the owner compare two ways to play on one link.
- **The game's own:** `pages: [{ id: 'journal', label: 'Journal', build(root) {}, fill(root) {} }]` in `js/game.js`: an album, a
  map, a shop. Each has a button on the home and the pause screen, and `hooks.open('journal')` (`hud.js`) opens it in a run.

A game with its own screens sets `screens: false` in `js/game.js`, or has an element with `id="home"` in its page. Buttons
of its own with the ids `bRestart`, `bSound`, `bPack` and `bFull` work.

Keys: in a run, R opens the pause screen at Restart, and T (style), P (pack) and the numbers (another scene) do nothing. They
are too near to the keys that steer. On the pause screen they all work.

Inside another page, such as claude.ai, a game gets the keys only after a click in it. So never call `preventDefault()` on
the press of a mouse: call `core.noDefault(e)`, which leaves the mouse alone (`computer.inside` checks it).

Addresses: `?mode=<scene>` and `&level=2` go to the card of that scene. `?test=1` is for tests and goes straight in; add `&home=1` to see
home, `&how=1` to see the card.
`?tune=1` shows the sliders.

## Screen shape

`fit` in `js/game.js`:

- `'fill'` (the starters): the picture has the shape of the screen. `core.VH` is 540 and `core.VW` is wider on a
  phone held sideways. `core.VW` is 640 and `core.VH` is taller on a phone held upright.
- `'wide'` (when `fit` is not set): always 960x540, with bands around it.

Words, cards and buttons grow with a big window: `--zoom` in a style file, `core.zoom` in code. 1 on a phone.

So in `draw()`, place things with `core.VW`, `core.VH` and `core.safe` (the space that the notch and the pause button
cover). Never read them in the rules (`phone.same` checks it).

## Not in the platform yet

Each has a ticket in [docs/work](../docs/work/README.md): racing parts (015), 2D pictures from Blender (016), replays and
ghosts (017), 3D water (018), swipes of a second thumb and lessons that show a thumb or a key (020), things that fall and
pile up, pinball, crowds (025), trees, grass, weather and animals for a 3D game on land (027), online play (009).

## Changes

What a game must know when it gets a newer copy. Newest first.

### 0.11.0

An owner said: "all the games need a pop up with the core instructions before gameplay starts. Now it is starting as I am trying to
read how to play". So the card "How to play" now comes before each run that starts from the home screen or from a link, in every game,
and the game waits for Start. Before, a game with one scene never had it, and a game with several showed it once.

- **Give each scene `aim()` and `how()`** (see "A scene"): one short sentence, and two to four controls of a few words.
  `screens.intro` fails without them. An old game with only `help()` still runs and shows that text.
- The home screen no longer says how to play: the card does.
- A link with `?mode=` opens the card, not the run.

### 0.10.0

Less on the screen while you play. An owner asked for "better gameplay and less distraction on the screen while playing". A game that
works on 0.9.0 still works, but look at it once: its words have another place now.

Where things run at the player (a scene with `hand`, and not `ready: false`):

- **One line at a time, under the score.** Why a heart is gone (white on red) goes before a `big` gain (gold), and that goes before
  a small one. A small thing that the player saw less than 5 s ago only changes the score. So give `big` only to what the player is
  proud of.
- `at` does nothing there: words in the middle of the picture hide what comes. Take it out.
- **A prompt is there too,** on a dark ground, because a thumb hides the bottom of a phone. Take your own style for `#hud .say` out.
  It waits while the player reads a new line, and it comes three times at most, also when the player never does what it says.
- `run.teach()` is true when its prompt is shown. So a rule can wait with the next one: `run.teach(...) || run.teach(...)`.

A game where nothing runs (a board, a quiz: `ready: false`, or no `hand`) keeps each line at its place.

In every game:

- While the run goes on, `run.burst()` has 16 sparks at most and `run.shake()` is smaller. At the end they are as you say.
  `burst` takes `life`: 2 = the sparks stay two times as long.
- 3D: smaller sparks that are sooner gone, and the speed blur leaves the middle of the picture clear.
- New check `words.*`: it fails when words are on the screen for more than half of a run, or in the middle of the picture for more than a
  tenth of it. The bot plays as somebody who knows all the moves, so prompts do not count. Another limit: `words: { words: 0.6 }` in the
  bot, with a line that says why.
- `players.*` plays on an upright phone now. A beginner misses by a part of the screen, and on the large page of before that was two
  times as far as on a phone. So average players and beginners of a game with a thumb that steers win more often in the report.

### 0.9.0

Nothing to do for a game that works on 0.8.0, but two checks look closer now:

- `inside.*` fails when the hero is out of the picture for longer than 0.5 s. It needs `hand.hero`: say in `draw()`, or in `pose()` with
  `world.spot([x, y, z])`, where the hero is.
- `touch.*` puts a finger on the glass before the run begins. It must count when the run begins.

What is new, from Powder Patrol and Claw Fu:

- `touch: { ride: true }` (`stroke.js`): one thumb steers a hero that goes forward by itself, and a flick is a trick in one of eight
  ways. `hand.stroke`, `hand.kept`.
- `slide.js`: a quick short slide turns the hero also when the thumb then rests. Before, two of three of these got no answer. A slow
  pull down counts too, and the way back up after a pull is no jump. Before, it was one nearly every time.
- `hand.js`: a finger that waits on the glass for the start, or stays from the run before, counts from the first step.
- `camera.js` begins each new run at the hero. Before, it flew there from the end of the last run for more than half a second.
- `game.glance(n)` moves the camera and the meshes but draws nothing, so a test can look at each moment of a whole run.
- `world.spot()` is right in the same picture. No need for `camera.updateMatrixWorld()` before it.

### 0.8.0

Nothing to do for a game that works on 0.7.0. In a game with `touch: { run: true }` the round jump button is gone: a tap anywhere on
the screen jumps, also a short one on the left side. Look at your prompts: "Tap anywhere to jump", and no ▲. An owner said about
the button: "tapping the screen to make it jump would be fine and easier than hitting that button".

The planner (`way.js`) now also goes up a shaft from wall to wall, and it jumps at a wall that begins over its head. So a level of a
hero with `crawl` can have steam or spikes on one wall, and then on the other.

### 0.7.0

Nothing to do for a game that works on 0.6.0, but look at two things:

- **A game that runs left and right:** use `touch: { run: true }` in place of `touch: { stick: true }`. Players found a stick that
  nobody sees hard, and two arrows too.
- `players.*` fails when a player who only holds one key wins more than 15% of the runs.

What is new, all from Crabandon Ship:

- `slide.js`: `touch: { run: true }`. `touch.*` slides a finger to and fro, `mouse.*` knows it too.
- `options` in `js/game.js`: a choice of the game's own on the home and the pause screen, such as two ways to steer.
- `camera.js` stays calm when the hero goes a short way back.
- Platformers: `feel.crawl` (walk up walls), `swing.js` and `course.swings` (lamps, ropes, vines). The bots use both.
- `players.*` says where average players get hurt, and by what.
- `poster: true` in `js/game.js`: a first screen that shows the game.
- `node scripts/play-files.mjs --copy <new folder>` makes the copy of a game for a private play link.

### 0.6.0

Nothing to do for a game that works on 0.5.0. Four things are different:

- A card of `run.ask()` takes no answer in its first 0.2 s. The keys 1, 2 and 3 choose too.
- A banner with a long second line stays longer.
- The sound stops when the player looks at another page.
- `perf.*` measures a 3D game on a phone and on a computer. A computer may draw 1,000,000 triangles in 400 calls.

What is new, all from Tiger Trail:

- A world to walk in: `3d/walker.js`, `3d/follow.js`, `touch: { stick: true, look: true }`, `hand.place`, `hand.zoom`.
- 3D: shadows, natural colours without screen effects (`film: false`), a picture that makes room for a card (`world.shift`),
  a limit for the pixels (`world.pixels`), the light from everywhere (`world.fill`).
- A page on top of a 2D or 3D picture, screens of the game's own (`pages`), questions, rivals on the bar, a summary in the result.
- `styles: ['cartoon']` in `js/game.js`: no choice of an art style, for a game with a look of its own.
- `ready: false`: no "Ready?" after a pause, for a game where nothing runs away. `run.lose(why, 0)`: no shake.
- `running()` in `sound.js`: the audio of the page, for wind, rain or an engine.
- A device with no graphics card draws as little as possible after three pictures.
- QA: `card.*` looks if a low card covers the hero (a scene says where the hero is: `hand.hero`), and the screens of the game
  itself open on every size of screen. 3D is up to 10 times faster, because only the checks that look at a picture draw one.
  `sync.names` finds two files that a Mac or Windows would mix up (`Sky.js` and `sky.js`).

### 0.5.0

An old game runs with no change. Do two things in it:

- **Say what moves:** `moves` in each scene made with `makeRun()`. See "An even picture on every screen". The new check
  `smooth.*` fails without it.
- **3D: make everything in `build()`,** also what comes later in the run (`Pool.fill`). The new check `hitch.*` says what is late.

What is new:

- Platformers: `map.js`, `body.js`, `camera.js`, `way.js`, the check `way.*` and `node scripts/levels.mjs`.
- One mouse plays a scene with a stick: the hero goes to where it points, and a click is the other thumb. Say in `draw()`
  where the hero is: `hand.hero = [x, y]`. The checks `mouse.*`, `card.*` and `inside.*` ask for it. A mouse also steers when no button is down, and
  steers on at the edge of the window. A stick comes along with a thumb that goes far.
- `hand.up` (let go), `hand.mouse` with a fourth text in `run.teach()`, `run.ease()`, `run.hurt(why, { cost: 0 })`.
- 3D: everything is prepared before the run, `fuse()`, `world.dome`, at most 2.2 million pixels at the start.
- 2D: `kit.place()` draws a large picture at a third of the cost, and `backdrop.js` uses it.
- The keys: a click gives them to the game also inside claude.ai, and a click outside pauses it. In a run, R asks first, and
  T, P and the numbers do nothing.
- Words, cards and buttons grow with a big window. A slow device gets fewer pixels in 2 s, not in 13.
- Two lines at the same place no longer cover each other, and the stick goes away when the run is over.
- The home screen shows up to five games in a row, two on an upright phone, and the last row is in the middle.
- QA: `smooth.*`, `hitch.*`, `way.*`, `computer.*`, `mouse.*`. A bot can say `fair: { jump: 3, seconds: 180 }`.

### 0.4.0

Nothing to do for a game that works on 0.2.0 or 0.3.0. All 15 Nightswell boards ran on it with no change.

- New: `run.js`, `hand.js`, `hud.js`, `fx.js`, `levels.js`, `who.js`, `best.js`, `beat.js`, `jukebox.js`, `kept.js`,
  `backdrop.js`, and in `3d/`: `sparks.js`, `ribbon.js`, `many.js`, `near.js`.
- A game with its own home screen (an element with `id="home"`) keeps it. No second home comes over it.
- A run now stays when the page loads again, for each scene whose `state` is plain data. `keep: false` in a scene turns it off.
- `scene.view` with something that is not a text is the game's own data and is ignored.
- 3D: `world.sky()` takes a third colour and also sets light and fog. The old call still works.
- QA has new checks: `keys`, `kept`, `end`, `screens.best`. A bot for a game that has no keys says `pointerOnly: true`.
- To use the new parts, change one scene at a time to `makeRun()` and delete the game's own copy of the same thing.

### 0.3.0

- Home, how to play and pause screens. `fit: 'fill'` for a phone held either way. Checks `screens.*` and `phone.*`.

### 0.2.0

- Views: `3d` and `page`. Turns, scores, test players, sliders.
