// Tiny sound effects made with Web Audio: no files, works with the strict CSP.
// Extracted from crab-adventures-site js/sound.js.
//   sound.play('win')            play an effect (silent when sound is off)
//   sound.define('zap', (blip) => blip(900, 200, 0.1, 'square', 0.08))   add or replace an effect
//   sound.on = false             mute (shell.js keeps the Sound button in step)
let ac = null, on = true;
function audio() {
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
// browsers start audio only after a user gesture
addEventListener('pointerdown', () => { if (on) audio(); }, { once: true });
addEventListener('keydown', () => { if (on) audio(); }, { once: true });

// one tone that slides from f0 to f1 Hz
export function blip(f0, f1, dur, type = 'sine', vol = 0.15, delay = 0) {
  const a = audio(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}

// Starter effects. A game adds its own with sound.define.
const FX = {
  shoot: (b) => { b(500, 1400, 0.12, 'sine', 0.12); b(900, 2200, 0.08, 'triangle', 0.05, 0.03); },
  pop: (b) => b(1400, 300, 0.09, 'square', 0.06),
  pickup: (b) => { b(660, 990, 0.1, 'triangle', 0.12); b(990, 1320, 0.12, 'triangle', 0.1, 0.08); },
  miss: (b) => b(300, 200, 0.15, 'sine', 0.06),
  hurt: (b) => b(220, 110, 0.2, 'square', 0.07),
  jump: (b) => b(300, 700, 0.12, 'triangle', 0.08),
  win: (b) => [523, 659, 784, 1047].forEach((f, i) => b(f, f, 0.18, 'triangle', 0.1, i * 0.1)),
  lose: (b) => [392, 330, 262].forEach((f, i) => b(f, f * 0.98, 0.22, 'sawtooth', 0.06, i * 0.16)),
};
export const sound = {
  play(n) { if (on && FX[n]) try { FX[n](blip); } catch (_) { /* no audio */ } },
  define(n, f) { FX[n] = f; },
  get names() { return Object.keys(FX); },
  get on() { return on; },
  set on(v) { on = !!v; },
};
