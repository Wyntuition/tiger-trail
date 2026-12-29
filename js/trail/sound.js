// All sound of the trail is made here with Web Audio: weather, birds and insects, paws, the tiger's chuff, soft notes.
import { isPaused } from '../platform/core.js';
import { running, sound } from '../platform/sound.js';

const LOUD = 0.8, SCALES = [[196, [0, 2, 5, 7, 9]], [174.6, [0, 2, 4, 7, 9]], [220, [0, 3, 5, 7, 10]], [164.8, [0, 2, 3, 7, 8]]];
const BEDS = { wind: ['bandpass', 320, 0.6, 0.16], rain: ['highpass', 1800, 0.3, 0.12], water: ['lowpass', 420, 0.8, 0.3] }; // filter, Hz, sharp, loud
let ctx = null, out = null, noise = null, echo = null, beds = {}, was = 0, birdT = 2, noteT = 1, place = { zone: 0, wind: 0, rain: 0, bugs: 0, water: 0, birds: 0 };

function gain(v, to) { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
function start(audio) {
  ctx = audio;
  const press = ctx.createDynamicsCompressor();
  press.connect(ctx.destination);
  out = gain(0, press);
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  echo = ctx.createDelay(1); echo.delayTime.value = 0.42;
  echo.connect(gain(0.35, echo)); echo.connect(gain(0.4, out));
  for (const [name, [type, f, q]] of Object.entries(BEDS)) {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter();
    s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q;
    beds[name] = gain(0, out);
    s.connect(b); b.connect(beds[name]); s.start(0, Math.random() * 2);
  }
  const o = ctx.createOscillator(), wing = ctx.createOscillator();
  beds.bugs = gain(0, out);
  const a = gain(0, beds.bugs);
  o.frequency.value = 4300; wing.frequency.value = 23;
  wing.connect(a.gain); o.connect(a); o.start(); wing.start();
  settle();
}
function settle() {
  const loud = { bugs: 0.009, ...Object.fromEntries(Object.entries(BEDS).map(([k, v]) => [k, v[3]])) };
  for (const k in beds) beds[k].gain.setTargetAtTime((place[k] || 0) * loud[k], ctx.currentTime, 1.2);
}
// what you hear in a climate, in a kind of weather
export function hear(zone, kind) {
  const wet = kind === 'track' && (zone === 1 || zone === 2);
  place = {
    zone, wind: [0.4, 0.15, 0.6, 1][zone], rain: wet ? 1 : 0, bugs: wet || zone === 3 ? 0 : [0.5, 1, 0.6][zone], water: zone ? 0 : kind === 'travel' ? 1 : 0.35,
    birds: wet ? 0.1 : [0.6, 1, 0.7, 0.12][zone],
  };
  if (ctx) settle();
}
function tone(f, t, len, vol, type = 'sine', to = f, into = out) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(into); o.start(t); o.stop(t + len + 0.02);
}
function puff(t, len, vol, f, type = 'lowpass', q = 0.7) {
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + len * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * 2, len + 0.05);
}
function pluck(n, wait = 0, vol = 0.07) {
  const [root, scale] = SCALES[place.zone], f = root * 2 ** ((scale[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12), t = ctx.currentTime + wait;
  tone(f, t, 1.3, vol, 'sine', f, echo); tone(f, t, 1.1, vol, 'triangle'); tone(f * 3.01, t, 0.18, vol * 0.3);
}
const tune = (notes, gap, vol) => notes.forEach((n, i) => pluck(n, i * gap, vol));
// play one with sound.play('chuff', 0.3), as every other sound
const mine = {
  step: (v = 1) => puff(ctx.currentTime, 0.09, Math.min(0.16, 0.035 + v * 0.02), 190 + Math.random() * 80),
  chuff: (vol = 0.3) => { for (let i = 0; i < 9; i++) puff(ctx.currentTime + i * 0.045, 0.05, vol * Math.sin(((i + 1) / 10) * Math.PI), 480, 'bandpass', 1.1); },
  card: () => { puff(ctx.currentTime, 0.07, 0.2, 2600, 'bandpass', 0.8); pluck(5, 0.03, 0.08); },
  found: () => tune([5, 7, 9, 10], 0.11, 0.1),
  right: () => tune([5, 9, 12], 0.09, 0.11),
  wrong: () => tune([4, 2], 0.16, 0.08),
  win: () => tune([0, 2, 4, 5, 7, 9, 10, 12], 0.13, 0.11),
  lose: () => tune([7, 5, 4, 2, 0], 0.16, 0.1),
};
for (const [name, play] of Object.entries(mine)) sound.define(name, (_, v) => { if (ctx) play(v); });

// once for each picture: birds now and then, and a soft note
export function update(dt) {
  if (!ctx) { const audio = running(); if (audio) start(audio); return; }
  const loud = sound.on ? LOUD * (isPaused() ? 0.3 : 1) : 0;
  if (was !== loud) { was = loud; out.gain.setTargetAtTime(loud, ctx.currentTime, 0.12); }
  if (!loud || !running()) return;
  birdT -= dt; noteT -= dt;
  if (birdT <= 0) {
    birdT = 0.6 + (Math.random() * 5) / Math.max(0.15, place.birds);
    if (Math.random() < place.birds) {
      const f = 1500 + Math.random() * 2200, n = 2 + Math.floor(Math.random() * 4), up = 0.75 + Math.random() * 0.6;
      for (let i = 0; i < n; i++) tone(f * (1 + (i % 2) * 0.12), ctx.currentTime + i * 0.13, 0.1, 0.012 + Math.random() * 0.012, 'sine', f * up, echo);
    }
  }
  if (noteT <= 0) { noteT = 0.62; if (Math.random() < 0.34) pluck(Math.floor(Math.random() * 9), 0, 0.022); }
}
