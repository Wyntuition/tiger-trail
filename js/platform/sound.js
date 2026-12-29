// Tiny sound effects made with Web Audio: no files, works with the strict CSP.
// Extracted from crab-adventures-site js/sound.js.
//   sound.play('win')            play an effect (silent when sound is off)
//   sound.play('land', 0.5)     the same, softer (effects that use a volume)
//   sound.define('zap', (blip) => blip(900, 200, 0.1, 'square', 0.08))   add or replace an effect
//   sound.on = false             mute (shell.js keeps the Sound button in step)
//   running()                    the AudioContext, for sounds that go on: wind, rain, an engine
let ac = null, on = true;
function audio() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ac = new A();
    // no wind or rain goes on when the player looks at another page
    document.addEventListener('visibilitychange', () => { if (document.hidden) ac.suspend(); else ac.resume(); });
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
// Browsers start audio only in a user gesture. Not only the first one: an iPhone starts it when the finger goes up,
// and stops it again after a call.
for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => { if (on && (!ac || ac.state !== 'running')) audio(); });
// For a game that makes sounds of its own (wind, birds, a long tone): the audio of this page, or null as long as the player
// did not touch anything. Listen to sound.on too, and connect everything to one gain that is 0 when it is off.
export const running = () => (ac && ac.state === 'running' ? ac : null);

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
  land: (b, v = 1) => { b(150, 55, 0.12, 'sine', 0.2 * v); b(90, 60, 0.06, 'triangle', 0.08 * v); },
  // one step higher for each catch in a row: play('chain', st.mult)
  chain: (b, n = 1) => { const k = 2 ** ((Math.min(n, 9) - 1) * 2 / 12); b(660 * k, 990 * k, 0.09, 'triangle', 0.12); b(990 * k, 1480 * k, 0.12, 'triangle', 0.1, 0.07); },
  perfect: (b) => { b(880, 1760, 0.08, 'triangle', 0.12); b(1320, 2640, 0.12, 'sine', 0.07, 0.05); },
  near: (b) => { b(500, 1500, 0.13, 'sine', 0.05); b(1500, 700, 0.12, 'sine', 0.04, 0.09); },
  gold: (b) => { [1319, 1760, 2093, 2637].forEach((f, i) => b(f, f * 1.02, 0.09, 'sine', 0.07, i * 0.045)); b(2637, 3520, 0.25, 'triangle', 0.03, 0.18); },
  win: (b) => [523, 659, 784, 1047].forEach((f, i) => b(f, f, 0.18, 'triangle', 0.1, i * 0.1)),
  lose: (b) => [392, 330, 262].forEach((f, i) => b(f, f * 0.98, 0.22, 'sawtooth', 0.06, i * 0.16)),
};
export const sound = {
  play(n, volume) { if (on && FX[n]) try { FX[n](blip, volume); } catch (_) { /* no audio */ } },
  define(n, f) { FX[n] = f; },
  get names() { return Object.keys(FX); },
  get on() { return on; },
  set on(v) { on = !!v; },
};
