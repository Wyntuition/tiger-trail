// Platform core: canvas, fixed 60 Hz loop, input, packs, art style, scenes, overlays.
// Extracted from crab-adventures-site js/core.js. No game words in this file.
//
// A scene is a plain object:
//   { id, title(words), enter(), step(), draw(renderer), help(words, touch), reset(),
//     state?, tap?, pointerDown?(x, y, e), pointerMove?(x, y, e), key?(code) }
// Only the current scene gets calls. `renderer` is the current style's renderer name
// ('smooth' or 'lowres'); kit.js draws in both.
import { STYLES, DEFAULT_STYLE, styleKey, nextStyle } from './styles.js';

export const VW = 960, VH = 540;            // logical view, 16:9
const Q = new URLSearchParams(location.search);
export const query = (k) => Q.get(k);

/* ---------- config (set by shell.js from the game manifest, before start) ---------- */
export const config = { id: 'game', packs: { default: { label: 'Default', words: {} } } };
export function configure(c) {
  Object.assign(config, c);
  const ks = Object.keys(config.packs);
  packName = config.packs[Q.get('pack')] ? Q.get('pack') : ks[0];
  pack = config.packs[packName];
  style = styleKey(Q.get('style')) || styleKey(store.get('style', null)) || config.style || DEFAULT_STYLE;
}

/* ---------- save data (localStorage, per game id) ---------- */
export const store = {
  key: (k) => config.id + '.' + k,
  get(k, d = 0) { try { const v = localStorage.getItem(this.key(k)); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(this.key(k), JSON.stringify(v)); } catch (_) { /* private mode */ } },
};

/* ---------- canvas ---------- */
export const cv = document.getElementById('c');
export const ctx = cv.getContext('2d', { alpha: false });
export let SC = 2; // backing pixels per logical px
function fit() {
  const w = cv.clientWidth || VW, dpr = Math.min(window.devicePixelRatio || 1, 3);
  const bw = Math.max(480, Math.min(1920, Math.round(w * dpr)));
  if (bw !== cv.width) { cv.width = bw; cv.height = Math.round(bw * 9 / 16); }
  SC = cv.width / VW;
}
new ResizeObserver(fit).observe(cv);
addEventListener('orientationchange', () => setTimeout(fit, 200));
fit();
// offscreen canvas helper: mk(w, h, (g, c) => draw)
export function mk(w, h, f) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); f(c.getContext('2d'), c); return c; }
// seeded random, 0..1
export function rng(s) { s = (s >>> 0) || 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

/* ---------- change events ---------- */
const listeners = [];
export function onChange(f) { listeners.push(f); }
function changed(what) { for (const f of listeners) f(what); }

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
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
  const first = !K[e.code];
  K[e.code] = true;
  if (!first) return;
  PRESSED.add(e.code);
  if (scene && scene.key) scene.key(e.code);
  changed('key:' + e.code);
});
addEventListener('keyup', (e) => { K[e.code] = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; });

// touch pad: <div data-pad> sets TL / TR by which side of its centre the finger is on
for (const pad of document.querySelectorAll('[data-pad]')) {
  let id = null;
  const set = (e) => { const r = pad.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dead = r.width * 0.08;
    K.TL = dx < -dead; K.TR = dx > dead; pad.classList.toggle('l', K.TL); pad.classList.toggle('r', K.TR); };
  const end = (e) => { if (e.pointerId !== id) return; id = null; K.TL = K.TR = false; pad.classList.remove('l', 'r'); };
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; pad.setPointerCapture(e.pointerId); set(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => pad.addEventListener(t, end));
}
// hold buttons: <div data-hold="TF"> holds K.TF while pressed
for (const el of document.querySelectorAll('[data-hold]')) {
  const key = el.dataset.hold;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); K[key] = true; PRESSED.add(key); el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) { /* ok */ } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => el.addEventListener(t, () => { K[key] = false; el.classList.remove('on'); }));
}

// canvas pointer -> logical view coordinates for the scene
function toView(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * VW, (e.clientY - r.top) / r.height * VH]; }
cv.addEventListener('pointerdown', (e) => { if (scene && scene.pointerDown) { const [x, y] = toView(e); scene.pointerDown(x, y, e); } });
cv.addEventListener('pointermove', (e) => { if (scene && scene.pointerMove) { const [x, y] = toView(e); scene.pointerMove(x, y, e); } });
addEventListener('contextmenu', (e) => { if (e.target.closest('.touch,canvas')) e.preventDefault(); });

// Tap mode (scene.tap = true), for one-thumb phone play:
//   tap anywhere (not on a button)  = PRESSED 'TAP' and K.TAP for a moment
//   swipe left / right              = steer -1 / 1 (it stays until the next swipe)
//   swipe down                      = steer 0
// A gesture waits up to 90 ms to see if it is a swipe, so a swipe never fires a tap.
const isCoarse = () => matchMedia('(pointer:coarse)').matches;
export let touchMode = isCoarse();
export const isTouch = () => touchMode || isCoarse();
export let steer = 1, steerT = 0;
export function setSteer(d) { steer = d; steerT = 45; }
const gest = new Map();
function tapNow(g) { if (g.done) return; g.done = true; clearTimeout(g.timer); PRESSED.add('TAP'); K.TAP = true; }
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' || e.pointerType === 'pen') touchMode = true;
  if (!scene || !scene.tap || e.pointerType === 'mouse') return;
  if (e.target.closest && e.target.closest('button,a,select,header,[data-hold]')) return;
  e.preventDefault();
  const g = { x: e.clientX, y: e.clientY, swiped: false, done: false };
  g.timer = setTimeout(() => { if (!g.swiped) tapNow(g); }, 90);
  gest.set(e.pointerId, g);
}, { passive: false });
addEventListener('pointermove', (e) => {
  const g = gest.get(e.pointerId); if (!g) return;
  const dx = e.clientX - g.x, dy = e.clientY - g.y, min = Math.max(24, innerWidth * 0.04);
  const swipe = (d) => { g.swiped = g.done = true; clearTimeout(g.timer); setSteer(d); g.x = e.clientX; g.y = e.clientY; };
  if (Math.abs(dx) > min && Math.abs(dx) > Math.abs(dy) * 1.2) swipe(dx > 0 ? 1 : -1);
  else if (dy > min && dy > Math.abs(dx) * 1.5) swipe(0);
});
['pointerup', 'pointercancel'].forEach((t) => addEventListener(t, (e) => {
  const g = gest.get(e.pointerId); if (!g) return;
  gest.delete(e.pointerId);
  if (t === 'pointerup' && !g.swiped && !g.done) tapNow(g);
  clearTimeout(g.timer);
  setTimeout(() => { K.TAP = false; }, 20);
}));

/* ---------- scenes ---------- */
const scenes = {};
let scene = null;
export function register(s) { scenes[s.id] = s; }
export function go(id) {
  if (!scenes[id]) return false;
  steer = 1; steerT = 0;
  for (const k in K) if (k[0] === 'T') K[k] = false;
  scene = scenes[id];
  document.body.dataset.scene = id;
  scene.enter();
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
// manual mode (tests): the loop keeps drawing but stops stepping; tick() moves one fixed step
let manual = false;
export function setManual(v) { manual = !!v; }
export const isManual = () => manual;
export function tick(draw = false) {
  if (!scene) return;
  if (steerT > 0) steerT--;
  scene.step();
  PRESSED.clear();
  if (draw) render();
}
document.addEventListener('visibilitychange', () => { last = performance.now(); acc = 0; });
function frame(now) {
  acc += Math.min(100, now - last); last = now;
  if (scene) {
    if (!manual) while (acc >= 1000 / FPS) { tick(); acc -= 1000 / FPS; } else acc = 0;
    render();
  }
  fpsN++;
  if (now - fpsT > 500) { fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsN = 0; fpsT = now; }
  if (config.showFps) {
    ctx.setTransform(SC, 0, 0, SC, 0, 0); ctx.font = '14px system-ui'; ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.textBaseline = 'bottom'; ctx.textAlign = 'left'; ctx.fillText(fps + ' fps', 12, VH - 8);
  }
  requestAnimationFrame(frame);
}
// one frame: scene, overlays, then the style's post pass
export function render() {
  const st = STYLES[style], after = st.pre && st.pre(ctx);
  try {
    scene.draw(st.draw);
    for (const f of overlays) { ctx.setTransform(SC, 0, 0, SC, 0, 0); f(st.draw); }
    if (st.post) st.post(cv, ctx);
  } finally { if (after) after(); }
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
}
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
