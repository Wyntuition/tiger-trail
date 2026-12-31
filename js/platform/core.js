// Platform core: canvas, fixed 60 Hz loop, input, packs, art style, scenes, overlays.
// Extracted from crab-adventures-site js/core.js. No game words in this file.
//
// A scene is a plain object:
//   { id, title(words), enter(), step(), draw(renderer), help(words, touch), reset(),
//     state?, tap?, pointerDown?(x, y, e), pointerMove?(x, y, e), key?(code), view? }
// `view` says how the scene is shown: '2d' (default, this file), 'page' (page.js: boards, cards, words)
// or '3d' (3d/view3d.js). Rules, input, saves, sound and tests are the same for every view.
// Only the current scene gets calls. `renderer` is the current style's renderer name
// ('smooth' or 'lowres'); kit.js draws in both.
import { STYLES, DEFAULT_STYLE, styleKey, nextStyle, keepStyles } from './styles.js';

// The logical view, in logical px. With fit: 'wide' it is always 960x540 (16:9). With fit: 'fill' it has the
// shape of the screen: 540 high and wider when the phone is sideways, 640 across and taller when it is upright.
// So draw() uses core.VW and core.VH, and rules in step() must not (a run must be the same on every screen).
export let VW = 960, VH = 540;
// Logical px at each edge that the phone's notch and the pause button (top right) cover. Keep the HUD out of them.
export const safe = { l: 0, t: 0, r: 0, b: 0 };
const Q = new URLSearchParams(location.search);
export const query = (k) => Q.get(k);

/* ---------- config (set by shell.js from the game manifest, before start) ---------- */
export const config = { id: 'game', fit: 'wide', packs: { default: { label: 'Default', words: {} } } };
export function configure(c) {
  Object.assign(config, c);
  const ks = Object.keys(config.packs);
  packName = config.packs[Q.get('pack')] ? Q.get('pack') : ks[0];
  pack = config.packs[packName];
  if (config.styles) keepStyles(config.styles);
  style = styleKey(Q.get('style')) || styleKey(store.get('style', null)) || config.style || styleKey(DEFAULT_STYLE) || Object.keys(STYLES)[0];
  document.body.dataset.fit = config.fit;
  fit();
}

/* ---------- save data (localStorage, per game id) ---------- */
export const store = {
  key: (k) => config.id + '.' + k,
  get(k, d = 0) { try { const v = localStorage.getItem(this.key(k)); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(this.key(k), JSON.stringify(v)); } catch (_) { /* private mode */ } },
};

/* ---------- canvas ---------- */
export const cv = document.getElementById('c');
export const ctx = cv.getContext('2d');
export let SC = 2; // backing pixels per logical px
export let pixels = 1; // 1 = sharp. It goes down on a slow phone (keepFast), and every view draws with it
export let zoom = 1; // words, cards and buttons grow with a big window (page.css). 1 on a phone and in a window of 1280 x 720
const PAUSE_BUTTON = 60; // css px
function fit() {
  const box = cv.parentElement, w = box.clientWidth || 960, h = box.clientHeight || 540, dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (config.fit === 'fill') {
    if (w >= h) { VH = 540; VW = Math.round(540 * w / h); } else { VW = 640; VH = Math.round(640 * h / w); }
  } else { VW = 960; VH = 540; }
  zoom = Math.max(1, Math.min(innerWidth / 1280, innerHeight / 720));
  document.documentElement.style.setProperty('--zoom', zoom.toFixed(3));
  // 1920 px on the long side is enough for a phone and keeps it fast. A computer has a larger screen
  const less = !scene || viewOf(scene).name === '2d' ? pixels : 1; // in other views this canvas has only words
  const k = Math.min(Math.max(480, w * dpr) / VW, (isCoarse() ? 1920 : 2560) / Math.max(VW, VH)) * less, bw = Math.round(VW * k), bh = Math.round(VH * k);
  if (bw !== cv.width || bh !== cv.height) { cv.width = bw; cv.height = bh; stale = true; }
  SC = cv.width / VW;
  const css = getComputedStyle(document.documentElement), px = VW / w, r = box.getBoundingClientRect();
  const edge = (name, gap) => Math.max(0, (parseFloat(css.getPropertyValue(name)) || 0) - gap) * px;
  safe.l = edge('padding-left', r.left); safe.t = edge('padding-top', r.top); safe.b = edge('padding-bottom', innerHeight - r.bottom);
  const right = innerWidth - r.right;
  safe.r = Math.max(0, (parseFloat(css.getPropertyValue('padding-right')) || 0) + PAUSE_BUTTON * zoom - right) * px;
}
// offscreen canvas helper: mk(w, h, (g, c) => draw)
export function mk(w, h, f) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); f(c.getContext('2d'), c); return c; }
// seeded random, 0..1
export function rng(s) { s = (s >>> 0) || 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

/* ---------- change events ---------- */
const listeners = [];
export function onChange(f) { listeners.push(f); }
function changed(what) { stale = true; for (const f of listeners) f(what); }

/* ---------- packs (colours + words) and art style ---------- */
export let packName = 'default', pack = config.packs.default;
export let style = DEFAULT_STYLE;
export const renderer = () => STYLES[style].draw;
export function setPack(p) { if (!config.packs[p]) return false; packName = p; pack = config.packs[p]; changed('pack'); return true; }
export function cyclePack() { const ks = Object.keys(config.packs); setPack(ks[(ks.indexOf(packName) + 1) % ks.length]); }
export function setStyle(s) { const k = styleKey(s); if (!k) return false; style = k; store.set('style', k); changed('style'); return true; }
export function cycleStyle() { setStyle(nextStyle(style)); }

/* ---------- input ---------- */
// K: keyboard codes plus touch keys. Touch keys start with T: TL / TR (pad), TAP (tap mode),
// and any name an element gives with data-hold="NAME" (a hold button).
export const K = {};
// codes pressed since the last step, so a very short tap is never missed
export const PRESSED = new Set();
const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('select,input,textarea')) return;
  // while a screen (home, pause) is open, keys work its buttons and do not reach the game
  if (!paused && GAME_KEYS.includes(e.code)) e.preventDefault();
  const first = !K[e.code];
  K[e.code] = true;
  if (!first) return;
  if (!paused) { PRESSED.add(e.code); if (scene && scene.key) scene.key(e.code); }
  changed('key:' + e.code);
});
addEventListener('keyup', (e) => { K[e.code] = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; });
// A game inside another page (claude.ai) gets the keys only when its page has the focus. So each press asks for it, and
// nobody may call preventDefault() on the press of a mouse, because that also stops the focus.
addEventListener('pointerdown', () => window.focus(), true);
export const noDefault = (e) => { if (e.pointerType !== 'mouse') e.preventDefault(); };

// touch pad: <div data-pad> sets TL / TR by which side of its centre the finger is on
function padButton(pad) {
  let id = null;
  const set = (e) => { const r = pad.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dead = r.width * 0.08;
    K.TL = dx < -dead; K.TR = dx > dead; pad.classList.toggle('l', K.TL); pad.classList.toggle('r', K.TR); };
  const end = (e) => { if (e.pointerId !== id) return; id = null; K.TL = K.TR = false; pad.classList.remove('l', 'r'); };
  pad.addEventListener('pointerdown', (e) => { noDefault(e); id = e.pointerId; pad.setPointerCapture(e.pointerId); set(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => pad.addEventListener(t, end));
}
// hold buttons: <div data-hold="TF"> holds K.TF while pressed. shell.js makes the ones that a scene asks for.
export function holdButton(el) {
  const key = el.dataset.hold;
  el.addEventListener('pointerdown', (e) => { noDefault(e); K[key] = true; PRESSED.add(key); el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) { /* ok */ } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => el.addEventListener(t, () => { K[key] = false; el.classList.remove('on'); }));
}
document.querySelectorAll('[data-pad]').forEach(padButton);
document.querySelectorAll('[data-hold]').forEach(holdButton);

// Tap regions on the canvas. A scene calls hot('card1', x, y, w, h) while it draws. A tap or click
// inside puts 'UI:card1' in PRESSED, so step() reads it like a key. Buttons in a page view do the same.
let hots = [];
export function hot(id, x, y, w, h) { hots.push({ id, x, y, w, h }); }
export function pressUi(id) { PRESSED.add('UI:' + id); }
function hitHot(x, y) {
  const h = hots.findLast((o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h);
  if (h) pressUi(h.id);
  return !!h;
}

// canvas pointer -> logical view coordinates for the scene
function toView(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * VW, (e.clientY - r.top) / r.height * VH]; }
cv.addEventListener('pointerdown', (e) => {
  if (paused) return;
  const [x, y] = toView(e);
  if (hitHot(x, y)) { e.stopPropagation(); return; }
  if (scene && scene.pointerDown) scene.pointerDown(x, y, e);
});
cv.addEventListener('pointermove', (e) => { if (scene && scene.pointerMove) { const [x, y] = toView(e); scene.pointerMove(x, y, e); } });
addEventListener('contextmenu', (e) => { if (e.target.closest('.touch,canvas')) e.preventDefault(); });

// Tap mode (scene.tap = true), for one-thumb phone play:
//   tap anywhere (not on a button)  = PRESSED 'TAP' and K.TAP for a moment
//   swipe left / right              = steer -1 / 1 (it stays until the next swipe)
//   swipe down                      = steer 0
// A touch taps at once, so the main move has no delay. If the touch then becomes a swipe, the scene
// also gets PRESSED 'UNTAP' and can take that tap back.
const isCoarse = () => matchMedia('(pointer:coarse)').matches;
export let touchMode = isCoarse();
export const isTouch = () => touchMode || isCoarse();
export let steer = 1, steerT = 0;
export function setSteer(d) { steer = d; steerT = 45; }
const gest = new Map();
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' || e.pointerType === 'pen') touchMode = true;
  if (paused || !scene || !scene.tap || e.pointerType === 'mouse') return;
  if (e.target.closest && e.target.closest('button,a,select,header,[data-hold]')) return;
  e.preventDefault();
  gest.set(e.pointerId, { x: e.clientX, y: e.clientY, swiped: false, t: performance.now() });
  PRESSED.add('TAP'); K.TAP = true;
}, { passive: false });
addEventListener('pointermove', (e) => {
  const g = gest.get(e.pointerId); if (!g) return;
  const dx = e.clientX - g.x, dy = e.clientY - g.y, min = Math.max(24, innerWidth * 0.04);
  const swipe = (d) => {
    if (!g.swiped && performance.now() - g.t < 250) PRESSED.add('UNTAP');
    g.swiped = true; K.TAP = false; setSteer(d); g.x = e.clientX; g.y = e.clientY;
  };
  if (Math.abs(dx) > min && Math.abs(dx) > Math.abs(dy) * 1.2) swipe(dx > 0 ? 1 : -1);
  else if (dy > min && dy > Math.abs(dx) * 1.5) swipe(0);
});
['pointerup', 'pointercancel'].forEach((t) => addEventListener(t, (e) => {
  if (!gest.delete(e.pointerId)) return;
  setTimeout(() => { K.TAP = false; }, 20);
}));

/* ---------- views ---------- */
// A view shows a scene. The game gives the ones it needs in js/game.js (views: [...]), so a 2D game
// never loads the 3D library. To support a new kind of game, write a new view:
//   { name, enter(scene), leave(scene), draw(scene, style), look(), cost?() }
//   draw   shows one frame       look  what the QA run sees: { colours } or { words, buttons }
//   cost   { triangles, calls } for views that are too slow to time without a graphics card
const views = {};
export function registerView(v) { views[v.name] = v; }
const viewName = (s) => (typeof s.view === 'string' ? s.view : '2d');
export const viewOf = (s) => views[viewName(s)];
export function clearCanvas() { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.setTransform(SC, 0, 0, SC, 0, 0); }
export function countColours(g) {
  const c = g.canvas, d = g.getImageData(0, 0, c.width, c.height).data, seen = new Set();
  for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3);
  return seen.size;
}
registerView({
  name: '2d',
  draw(s, st) {
    const after = st.pre && st.pre(ctx);
    try {
      s.draw(st.draw);
      drawOverlays(st);
      if (st.post) st.post(cv, ctx, VW, VH);
    } finally { if (after) after(); }
  },
  look: () => ({ colours: countColours(ctx) }),
});

/* ---------- scenes ---------- */
const scenes = {};
let scene = null;
export function register(s) { scenes[s.id] = s; }
export function go(id) {
  if (!scenes[id]) return false;
  steer = 1; steerT = 0;
  for (const k in K) if (k[0] === 'T') K[k] = false;
  const old = scene && viewOf(scene);
  if (old && old.leave) old.leave(scene);
  scene = scenes[id];
  const view = viewOf(scene);
  if (!view) throw new Error(`scene ${id} needs the view '${viewName(scene)}': add it to views in js/game.js`);
  document.body.dataset.scene = id;
  document.body.dataset.view = view.name;
  fit();
  scene.enter();
  if (view.enter) view.enter(scene);
  changed('scene');
  return true;
}
export const current = () => scene;
export const sceneIds = () => Object.keys(scenes);
export const getScene = (id) => scenes[id];

/* ---------- fixed 60 Hz loop ---------- */
export const FPS = 60;
let last = performance.now(), acc = 0, fpsT = 0, fpsN = 0;
export let fps = 60;
export let dt = 1 / FPS; // seconds since the last drawn frame, for looks only (sparks, shake)
export let steps = 0; // since the page opened. For looks that must stop when the game stops
// The rules make 60 steps a second, but a screen shows 60, 75, 120 or 144 pictures. part = how far this picture is between
// the last two steps: 0 = the one before, 1 = the last one. run.js draws the places in between (`moves`). It is always 1 on
// a screen with 60 pictures, in a test and in a pause.
export let part = 1;
// Parts that only some games load: f(scene) before each step (hand.js reads the finger), after each frame (hud.js)
const before = [], after = [];
export function onStep(f) { before.push(f); }
export function onFrame(f) { after.push(f); }
export const problem = () => { const v = scene && viewOf(scene); return (v && v.problem && v.problem()) || ''; }; // a device that cannot show this view
export const isReady = () => { const v = scene && viewOf(scene); return !v || !v.ready || v.ready(scene); };
// manual mode (tests): the loop keeps drawing but stops stepping; tick() moves one fixed step
// (and it draws only after a step, so that many tests can run at the same time)
let manual = false, stale = true;
export function setManual(v) { manual = !!v; }
export const isManual = () => manual;
// paused: a screen is open. The game is still drawn behind it, but no step runs.
let paused = false;
export function setPaused(v) { paused = !!v; for (const k in K) K[k] = false; PRESSED.clear(); }
export const isPaused = () => paused;
export function tick(draw = false) {
  if (!scene || paused) return;
  if (!manual && !isReady()) return; // the models still load: the run waits
  if (steerT > 0) steerT--;
  for (const f of before) f(scene);
  scene.step();
  steps++;
  PRESSED.clear();
  stale = true;
  if (draw) render();
}
document.addEventListener('visibilitychange', () => { last = performance.now(); acc = 0; });
// acc = the time that no step has used yet. The picture stays behind the rules by the largest acc of the last pictures. So
// each picture shows a moment that is as much later as its own time, and a screen with 60 pictures shows the last step.
const late = { now: 0, most: 0, n: 0 };
function between() {
  const rest = Math.max(0, acc);
  if (manual || paused) { part = 1; return; }
  late.most = Math.max(late.most, rest);
  if (++late.n >= 40) { late.now = late.most; late.most = rest; late.n = 0; }
  late.now = Math.max(late.now, rest);
  part = Math.max(0, 1 - (late.now - rest) * FPS / 1000);
}
// Draw fewer pixels when the device is too slow. The time of a picture says how many it can draw, so this takes about a
// second. If fewer do not help (a phone that saves power draws 30 pictures whatever we do), put them back.
const SLOW = 21, GOAL = 15; // ms for one picture
const LEAST = 0.4; // of the width and of the height
const pace = { times: [], sum: 0, rest: 400, slow: 0, long: 0, was: null, done: false }; // rest: ms that do not count, the first pictures are always slow
function keepFast(ms) {
  if (pace.done) return;
  if (ms > 600) { // once: the page was hidden. Three times: there is no graphics card, so draw as little as possible
    if (++pace.long === 3) { pixels = LEAST; pace.done = true; fit(); }
    return;
  }
  pace.long = 0;
  if (pace.rest > 0) { pace.rest -= ms; return; }
  pace.sum += ms;
  if (pace.times.push(ms) < (pace.sum > 200 ? 4 : 12)) return;
  const middle = pace.times.sort((a, b) => a - b)[pace.times.length >> 1], was = pace.was;
  pace.times = []; pace.sum = 0; pace.was = null;
  if (was && middle > was.ms * 0.92) { pixels = was.pixels; pace.done = true; fit(); return; }
  pace.slow = middle > SLOW ? pace.slow + 1 : 0;
  if (pixels <= LEAST || pace.slow < (pixels < 1 ? 1 : 2)) return; // one slow look can be a part that loads
  pace.was = { ms: middle, pixels };
  pixels = Math.max(LEAST, pixels * Math.sqrt(Math.max(0.35, Math.min(0.8, GOAL / middle))));
  pace.rest = 70;
  fit();
}
let whole = false; // the picture on the screen was made with everything loaded
function frame(now) {
  requestAnimationFrame(frame); // first, so that one error does not stop the game
  const gone = now - last;
  let ms = Math.min(100, gone);
  last = now;
  dt = manual ? 1 / FPS : Math.min(0.05, ms / 1000);
  // a screen is never exactly 60 Hz: without this, some frames get no step and the next one gets two
  for (const hz of [30, 60, 120]) if (Math.abs(ms * hz / 1000 - 1) < 0.07) ms = 1000 / hz;
  acc += ms;
  if (!manual && !paused) keepFast(gone);
  if (scene) {
    if (!manual) while (acc >= 1000 / FPS - 0.01) { tick(); acc -= 1000 / FPS; } else acc = 0;
    between();
    if (!manual || stale || !whole) { whole = isReady(); render(); } // a scene that loads comes as soon as it is there
  }
  fpsN++;
  if (now - fpsT > 500) { fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsN = 0; fpsT = now; }
  if (config.showFps) {
    ctx.setTransform(SC, 0, 0, SC, 0, 0); ctx.font = '14px system-ui'; ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.textBaseline = 'bottom'; ctx.textAlign = 'left'; ctx.fillText(fps + ' fps', 12, VH - 8);
  }
}
// one frame, by the scene's view
function drawOverlays(st) { for (const f of overlays) { ctx.setTransform(SC, 0, 0, SC, 0, 0); f(st.draw); } }
export function render(seconds = 0) {
  if (seconds) dt = seconds; // a test says how long ago the last picture was
  hots = [];
  stale = false;
  viewOf(scene).draw(scene, STYLES[style]);
  for (const f of after) f(scene);
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
}
// HUD of a view that is not 2D: the scene's draw() and the overlays, on a clear canvas above the view
export function drawHud(st) {
  clearCanvas();
  if (scene.draw) scene.draw(st.draw);
  drawOverlays(st);
}
new ResizeObserver(fit).observe(cv.parentElement);
addEventListener('orientationchange', () => setTimeout(fit, 200));
fit();
let started = false;
export function start() { if (started) return; started = true; requestAnimationFrame(frame); }

// Overlays draw after the scene each frame, in logical px.
const overlays = [];
export function addOverlay(f) { overlays.push(f); }
// small arrow at the bottom when a swipe changes direction (tap mode)
addOverlay(() => {
  if (!touchMode || !scene || !scene.tap || steerT <= 0) return;
  ctx.save(); ctx.globalAlpha = Math.min(1, steerT / 20) * 0.85; ctx.translate(VW / 2, VH - 70);
  ctx.fillStyle = 'rgba(16,16,32,0.6)'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe066'; ctx.beginPath();
  if (steer === 0) ctx.fillRect(-12, -12, 24, 24);
  else { ctx.scale(steer, 1); ctx.moveTo(-10, -16); ctx.lineTo(14, 0); ctx.lineTo(-10, 16); ctx.closePath(); ctx.fill(); }
  ctx.restore();
});
