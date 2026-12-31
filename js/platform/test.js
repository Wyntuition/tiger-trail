// Test hook: window.game, loaded by shell.js only with ?test=1. From crab-adventures-site
// js/test.js and the hook in js/main.js, made general.
// In test mode the real-time loop stops stepping: only game.step(n) moves time,
// so a bot run is the same every time.
//
//   game.scenes                 scene ids          game.scene     current id
//   game.setScene(nameOrAlias)  switch scene       game.state     current scene's state object
//   game.step(n)                n fixed 60 Hz steps (input in game.keys is held during them)
//   game.press(code) / release(code) / tap()       keyboard codes, or touch keys (TL, TR, TAP, TA, ...)
//   game.finger.down(x, y), .move(x, y), .up()     a finger on the picture, 0..1 (hand.js). A third number = which finger
//   game.drag(dx, dy) / lift()  a thumb that steers: the way it still has to go, in parts of the short side of the
//                               screen. It moves like a person's: not too fast, and at the edge of the screen it goes
//                               back, which takes time
//   game.level, game.levels, game.setLevel(n)      the level of the scene, how many it has
//   game.setSkill(0)            0 easy, 1 normal, 2 hard, for a scene with skills: true. It works from the next reset()
//   game.render()               draw one frame now (for screenshots)
//   game.glance(n)              the picture of this moment, n steps after the last one. A 3D view moves its camera and its meshes but
//                               draws nothing, so a test can look at a whole run. It gives the place of the hero (hand.hero)
//   game.time                   seconds stepped since the last setScene
//   game.screen                 the open screen ('home', 'intro', 'pause') or ''
//   game.errors                 errors thrown by the page
//   game.setStyle, styles, style, setPack, packs, pack, fps, current, core
//   game.look() / game.cost()   what is on the screen, and its drawing cost, from the scene's view
//   game.playtest(act, opt)     rides by several kinds of player (players.js)
//   game.way(level)             the way through a level of a platformer, for a scene with `course` (way.js):
//                               game.way().play(body) says what a good player does now, game.way(0).report() what is wrong
//   game.extra                  whatever the manifest gives as test: {...} (bot helpers)
import * as core from './core.js';
import { STYLES } from './styles.js';
import { playtest } from './players.js';
import * as hand from './hand.js';
import { count, setSkill } from './levels.js';
import { makeWay } from './way.js';

export function install(game) {
  core.setManual(true);
  const aliases = game.aliases || {};
  const errors = [];
  addEventListener('error', (e) => errors.push(String(e.message || e)));
  addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  let steps = 0;
  const resolve = (n) => (core.getScene(n) ? n : aliases[n]);
  const box = () => core.cv.parentElement.getBoundingClientRect();
  const finger = {
    down(x, y, id = 1) { const r = box(); hand.down(id, r.left + x * r.width, r.top + y * r.height); },
    move(x, y, id = 1) { const r = box(); hand.move(id, r.left + x * r.width, r.top + y * r.height); },
    up(id = 1) { hand.up(id); },
  };
  const FAST = 0.06, HOME = [0.5, 0.7], thumb = { on: false, back: 0, x: 0, y: 0 };
  function drag(dx, dy = 0) {
    if (thumb.back > 0) { thumb.back--; return; }
    if (!thumb.on) { [thumb.x, thumb.y] = HOME; thumb.on = true; finger.down(...HOME, 'thumb'); return; }
    const r = box(), short = Math.min(r.width, r.height), k = Math.min(1, FAST / (Math.hypot(dx, dy) || 1));
    thumb.x += dx * k * short / r.width; thumb.y += dy * k * short / r.height;
    if (Math.min(thumb.x, thumb.y) < 0.04 || Math.max(thumb.x, thumb.y) > 0.96) { lift(); thumb.back = 9; return; }
    finger.move(thumb.x, thumb.y, 'thumb');
  }
  function lift() { thumb.on = false; thumb.back = 0; finger.up('thumb'); }
  // one way for each level, made when somebody asks for it. It knows what is dangerous now from the scene
  const ways = new Map();
  function way(level = core.current().level || 0) {
    const s = core.current(), key = `${s.id} ${level}`;
    if (!s.course) throw new Error(`the scene ${s.id} has no course(level): see js/platform/way.js`);
    if (!ways.has(key)) { const w = makeWay(s.course(level)); ways.set(key, { ...w, play: (body) => w.play(body, s.danger ? s.danger(s.state) : null) }); }
    return ways.get(key);
  }

  window.game = {
    core,
    get scenes() { return core.sceneIds(); },
    get screen() { return document.body.dataset.screen || ''; },
    get scene() { return core.current().id; },
    get current() { return core.current(); },
    get state() { return core.current().state; },
    setScene(n) { const id = resolve(n); if (!id) throw new Error('unknown scene ' + n); core.go(id); steps = 0; },
    reset(seed) { core.current().reset(seed); steps = 0; },
    get level() { return core.current().level || 0; },
    get levels() { return count(core.current()); },
    setLevel(n) { const s = core.current(); if (s.pick) s.pick(n); steps = 0; },
    setSkill, finger, drag, lift,
    step(n = 1) { for (let i = 0; i < n; i++) { core.tick(); steps++; } },
    get time() { return steps / core.FPS; },
    keys: core.K,
    press(code) { if (!core.K[code]) core.PRESSED.add(code); core.K[code] = true; const s = core.current(); if (s.key) s.key(code); },
    release(code) { core.K[code] = false; },
    tap() { core.PRESSED.add('TAP'); },
    pointer(x, y) { const s = core.current(); if (s.pointerDown) s.pointerDown(x, y, {}); },
    ui(id) { core.pressUi(id); },
    render() { core.render(); },
    glance(n = 1) {
      const s = core.current(), v = core.viewOf(s);
      if (v.glance) v.glance(s, n / core.FPS); else core.render(n / core.FPS);
      return hand.hand.hero;
    },
    look() { core.render(); return core.viewOf(core.current()).look(); },
    cost() { core.render(); const v = core.viewOf(core.current()); return v.cost ? v.cost() : null; },
    playtest(act, opt) { return playtest(window.game, act, opt); },
    way, errors,
    setStyle: core.setStyle,
    get styles() { return Object.keys(STYLES); },
    get style() { return core.style; },
    setPack: core.setPack,
    get packs() { return Object.keys(core.config.packs); },
    get pack() { return core.packName; },
    get fps() { return core.fps; },
    extra: game.test || {},
    // false while a 3D scene loads its models
    get ready() { const v = core.viewOf(core.current()); return v.ready ? v.ready(core.current()) : true; },
  };
}
