// All sound is made here with Web Audio: weather beds, birds and insects, paws, the tiger's chuff, soft notes.
let ctx = null, out = null, muted = false, noise = null, echo = null;
const beds = {};
let place = { wind: 0, rain: 0, bugs: 0, water: 0, birds: 0 }, birdT = 2, noteT = 1, scale = [0, 3, 5, 7, 10], root = 196;
const SCALES = [[196, [0, 2, 5, 7, 9]], [174.6, [0, 2, 4, 7, 9]], [220, [0, 3, 5, 7, 10]], [164.8, [0, 2, 3, 7, 8]]];

export function start() {
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8;
  const comp = ctx.createDynamicsCompressor(); out.connect(comp); comp.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  echo = ctx.createDelay(1); echo.delayTime.value = 0.42;
  const fb = ctx.createGain(); fb.gain.value = 0.35; echo.connect(fb); fb.connect(echo);
  const wet = ctx.createGain(); wet.gain.value = 0.4; echo.connect(wet); wet.connect(out);
  const bed = (name, type, f, q) => {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out); s.start(0, Math.random() * 2);
    beds[name] = g;
  };
  bed('wind', 'bandpass', 320, 0.6); bed('rain', 'highpass', 1800, 0.3); bed('water', 'lowpass', 420, 0.8);
  const o = ctx.createOscillator(), am = ctx.createOscillator(), a = ctx.createGain(), g = ctx.createGain();
  o.frequency.value = 4300; am.frequency.value = 23; a.gain.value = 0; am.connect(a.gain); o.connect(a); a.connect(g); g.gain.value = 0; g.connect(out);
  o.start(); am.start(); beds.bugs = g;
  setPlace(place);
}
export function setMuted(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05); }
export function setPlace(p) {
  place = p;
  if (p.zone !== undefined) [root, scale] = SCALES[p.zone];
  if (!ctx) return;
  const amt = { wind: 0.16, rain: 0.12, water: 0.3, bugs: 0.009 };
  for (const k of Object.keys(amt)) beds[k].gain.setTargetAtTime((p[k] || 0) * amt[k], ctx.currentTime, 1.2);
}
function tone(f, t, len, vol, type = 'sine', to = f, dest = out) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + len + 0.02);
}
function puff(t, len, vol, f, type = 'lowpass', q = 0.7) {
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + len * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * 2, len + 0.05);
}
const pluck = (n, t, vol = 0.07) => {
  const f = root * 2 ** ((scale[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
  tone(f, t, 1.3, vol, 'sine', f, echo); tone(f, t, 1.1, vol, 'triangle'); tone(f * 3.01, t, 0.18, vol * 0.3);
};
export const step = (v) => { if (ctx) puff(ctx.currentTime, 0.09, Math.min(0.16, 0.035 + v * 0.02), 190 + Math.random() * 80); };
export const chuff = (vol = 0.3) => { if (ctx) for (let i = 0; i < 9; i++) puff(ctx.currentTime + i * 0.045, 0.05, vol * Math.sin(((i + 1) / 10) * Math.PI), 480, 'bandpass', 1.1); };
export const cardFlick = () => { if (ctx) { puff(ctx.currentTime, 0.07, 0.2, 2600, 'bandpass', 0.8); pluck(5, ctx.currentTime + 0.03, 0.08); } };
export const found = () => { if (ctx) [5, 7, 9, 10].forEach((n, i) => pluck(n, ctx.currentTime + i * 0.11, 0.1)); };
export const right = () => { if (ctx) [5, 9, 12].forEach((n, i) => pluck(n, ctx.currentTime + i * 0.09, 0.11)); };
export const wrong = () => { if (ctx) [4, 2].forEach((n, i) => pluck(n, ctx.currentTime + i * 0.16, 0.08)); };
export const win = () => { if (ctx) [0, 2, 4, 5, 7, 9, 10, 12].forEach((n, i) => pluck(n, ctx.currentTime + i * 0.13, 0.11)); };

export function update(dt) {
  if (!ctx || muted) return;
  if ((birdT -= dt) <= 0) {
    birdT = 0.6 + (Math.random() * 5) / Math.max(0.15, place.birds || 0);
    if (Math.random() < (place.birds || 0)) {
      const f = 1500 + Math.random() * 2200, n = 2 + Math.floor(Math.random() * 4), up = 0.75 + Math.random() * 0.6;
      for (let i = 0; i < n; i++) tone(f * (1 + (i % 2) * 0.12), ctx.currentTime + i * 0.13, 0.1, 0.012 + Math.random() * 0.012, 'sine', f * up, echo);
    }
  }
  if ((noteT -= dt) <= 0) { noteT = 0.62; if (Math.random() < 0.34) pluck(Math.floor(Math.random() * 9), ctx.currentTime, 0.022); }
}
