/* Music engine (from crab-adventures-site js/music/music.js).
   Plays tracks that are made in code with Web Audio. No audio files, no inline script,
   so it works with the strict CSP ('self' only).

   Load it when needed: `await import('./platform/music.js')`, then use window.music.
   A track is plain data; a track file calls window.music.register({...}). A pack can name a track id.
     music.register(track)      add a track
     music.play('theme')         start or cross-fade to a track (call from a click or key press)
     music.play('theme', 0, 2.5)  start it 2.5 seconds after its beginning (-1: it begins one second from now)
     music.seconds               how far the track is, as the player hears it now
     music.stop()                fade out
     music.setVolume(0..1), music.setLayer('lead', false), music.position()
     music.render('theme', secs)  Promise<AudioBuffer> made offline (for tests and WAV export)
*/
(function () {
'use strict';

/* ---------- notes and chords ---------- */
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(n) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(n);
  if (!m) throw new Error('bad note "' + n + '"');
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1);
}
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CHORD = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  sus4: [0, 5, 7], sus2: [0, 2, 7], dim: [0, 3, 6], add9: [0, 4, 7, 14], m9: [0, 3, 7, 10, 14] };
function chord(name) {
  const m = /^([A-G])(#|b)?(.*)$/.exec(name);
  if (!m || !(m[3] in CHORD)) throw new Error('bad chord "' + name + '"');
  return { root: PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0), ivs: CHORD[m[3]] };
}
const wrap = (pc, low) => low + (((pc - low) % 12) + 12) % 12;
// close voicing from G3 up
const voicing = (c) => c.ivs.map((i) => wrap(c.root + i, 55) + (i >= 12 ? 12 : 0)).sort((a, b) => a - b);

/* ---------- grids: "A4 - . C5" = note, hold, rest. 1, 2, 4, 8 or 16 tokens per bar ---------- */
function grid(str) {
  const t = String(str).trim().split(/\s+/);
  if (16 % t.length) throw new Error('grid needs 1/2/4/8/16 tokens: "' + str + '"');
  const w = 16 / t.length, out = [];
  t.forEach((tok, i) => {
    if (tok === '-') { if (out.length) out[out.length - 1].len += w; }
    else if (tok !== '.') out.push({ step: i * w, len: w, tok });
  });
  return out;
}

/* ---------- compile a track to two event lists: intro (plays once) and loop ---------- */
function compile(tr) {
  const P = (x) => (tr.patterns && tr.patterns[x]) || x;
  const perBar = (v, b) => (Array.isArray(v) ? v[b % v.length] : v);
  const parts = [[], []], lens = [0, 0], marks = [[], []];
  const loopAt = tr.loopFrom || 0;
  let rnd = 12345;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  tr.form.forEach((secName, si) => {
    const sec = tr.sections[secName];
    if (!sec) throw new Error('no section ' + secName);
    const k = si >= loopAt ? 1 : 0, ev = parts[k];
    for (let b = 0; b < sec.bars; b++) {
      const base = lens[k];
      marks[k].push({ step: base, label: secName, bar: b + 1, bars: sec.bars });
      // chords: "Dm" or "Gm C" (split the bar)
      const cs = String(perBar(sec.chords || ['C'], b)).trim().split(/\s+/);
      const at = (s) => chord(cs[Math.min(cs.length - 1, Math.floor(s / (16 / cs.length)))]);
      if (sec.pad) cs.forEach((c, i) => ev.push({ step: base + i * 16 / cs.length, len: 16 / cs.length,
        layer: 'pad', inst: sec.pad, notes: voicing(chord(c)), vel: 0.6 }));
      // melodies (lead, counter)
      for (const layer of ['lead', 'counter']) {
        const L = sec[layer];
        if (!L) continue;
        const bar = perBar(L.notes, b);
        if (!bar) continue;
        for (const e of grid(P(bar))) ev.push({ step: base + e.step, len: e.len, layer, inst: L.inst,
          notes: [midi(e.tok) + (L.shift || 0)], vel: (L.vel || 0.8) * (0.92 + rand() * 0.16) });
      }
      // bass: R 3 5 8 b7, or a note name
      if (sec.bass) {
        for (const e of grid(P(perBar(sec.bass.pattern, b)))) {
          const c = at(e.step), r = wrap(c.root, 38);
          const deg = { R: 0, 3: c.ivs[1], 5: c.ivs[2], 8: 12, b7: 10, '-5': -5 }[e.tok];
          const n = deg === undefined ? midi(e.tok) : r + deg;
          ev.push({ step: base + e.step, len: e.len, layer: 'bass', inst: sec.bass.inst, notes: [n],
            vel: (e.step % 8 ? 0.75 : 1) * (sec.bass.vel || 1) });
        }
      }
      // comp: x = chord stab, or arp (cycles chord notes)
      if (sec.comp) {
        let i = 0;
        for (const e of grid(P(perBar(sec.comp.pattern, b)))) {
          const v = voicing(at(e.step)), up = (sec.comp.octave || 0) * 12;
          const notes = sec.comp.arp ? [v[sec.comp.arp === 'down' ? v.length - 1 - (i++ % v.length) : i++ % v.length] + up]
            : v.map((n) => n + up);
          ev.push({ step: base + e.step, len: e.len, layer: 'comp', inst: sec.comp.inst, notes,
            vel: (e.tok === 'X' ? 1 : 0.7) * (sec.comp.vel || 1) * (0.9 + rand() * 0.2) });
        }
      }
      // drums: x normal, X accent, o / h = low / high voice
      if (sec.drums) for (const d in sec.drums) {
        for (const e of grid(P(perBar(sec.drums[d], b)))) ev.push({ step: base + e.step, len: e.len, layer: 'drums',
          inst: d, notes: [e.tok === 'h' ? 1 : 0], vel: (e.tok === 'X' ? 1 : 0.65) * (0.85 + rand() * 0.3) });
      }
      lens[k] += 16;
    }
  });
  parts.forEach((p) => p.sort((a, b) => a.step - b.step));
  return { intro: parts[0], loop: parts[1], introLen: lens[0], loopLen: lens[1], marks };
}

/* ---------- audio graph ---------- */
let noiseBuf = null;
function noise(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate && noiseBuf._ctx === ctx) return noiseBuf;
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
  let s = 7;
  for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
  b._ctx = ctx; noiseBuf = b; return b;
}
function makeFx(ctx, dest) {
  const master = ctx.createGain(); master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2;
  master.connect(comp).connect(dest);
  // small room reverb made from decaying noise
  const len = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let s = 99 + ch;
    for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 1073741823.5 - 1) * Math.pow(1 - i / len, 3.2); }
  }
  const rev = ctx.createConvolver(); rev.buffer = ir;
  const revOut = ctx.createGain(); revOut.gain.value = 0.35;
  rev.connect(revOut).connect(master);
  return { master, rev };
}
function makeBus(ctx, fx, tr) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(fx.master);
  const sendRev = ctx.createGain(); sendRev.gain.value = 1; sendRev.connect(fx.rev);
  // echo for the lead
  const dl = ctx.createDelay(2), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), dIn = ctx.createGain();
  dl.delayTime.value = (60 / tr.bpm) * (tr.echoBeats || 1); fb.gain.value = 0.22; lp.frequency.value = 2400; dIn.gain.value = tr.echo == null ? 0.14 : tr.echo;
  dIn.connect(dl); dl.connect(lp).connect(fb).connect(dl); lp.connect(out);
  const layers = {}, mix = tr.mix || {};
  for (const name of ['lead', 'counter', 'bass', 'comp', 'pad', 'drums']) {
    const g = ctx.createGain(); g.gain.value = mix[name] == null ? 1 : mix[name];
    g.connect(out);
    const s = ctx.createGain(); s.gain.value = (tr.reverb && tr.reverb[name]) || (name === 'bass' ? 0.05 : 0.25);
    g.connect(s).connect(sendRev);
    if (name === 'lead' || name === 'counter') g.connect(dIn);
    layers[name] = { g, base: g.gain.value };
  }
  return { out, layers };
}

/* ---------- instruments: (ctx, out, t, freq, dur, vel) ---------- */
function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function osc(ctx, type, f, t, end, out) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
  o.connect(out); o.start(t); o.stop(end); return o;
}
const INST = {
  // steel pan: a few bright partials that die fast, fundamental rings
  steel(ctx, out, t, f, dur, v) {
    const ring = Math.min(1.8, 0.5 + dur * 0.9);
    [[1, 1, ring], [2, 0.45, ring * 0.45], [3.01, 0.18, 0.22], [4.2, 0.08, 0.09]].forEach(([m, a, d]) => {
      const g = ctx.createGain(); g.connect(out); env(g, t, 0.004, 0.22 * a * v, d);
      osc(ctx, 'sine', f * m, t, t + d + 0.05, g);
    });
  },
  // marimba: wooden bars, short
  marimba(ctx, out, t, f, dur, v) {
    const d = Math.min(0.9, 0.35 + dur * 0.4);
    const g = ctx.createGain(); g.connect(out); env(g, t, 0.003, 0.3 * v, d);
    osc(ctx, 'sine', f, t, t + d + 0.05, g);
    const g2 = ctx.createGain(); g2.connect(out); env(g2, t, 0.002, 0.08 * v, 0.06);
    osc(ctx, 'sine', f * 3.9, t, t + 0.1, g2);
  },
  // round, plucky bass (marimba + upright feel)
  bass(ctx, out, t, f, dur, v) {
    const d = Math.min(0.7, 0.25 + dur * 0.35);
    const g = ctx.createGain(); g.connect(out); env(g, t, 0.006, 0.55 * v, d);
    osc(ctx, 'sine', f, t, t + d + 0.05, g);
    const g2 = ctx.createGain(); g2.connect(out); env(g2, t, 0.004, 0.16 * v, d * 0.5);
    osc(ctx, 'triangle', f * 2, t, t + d + 0.05, g2);
    const g3 = ctx.createGain(); g3.connect(out); env(g3, t, 0.002, 0.05 * v, 0.03);
    osc(ctx, 'square', f * 4, t, t + 0.06, g3);
  },
  // offbeat guitar / banjo "chk"
  pluck(ctx, out, t, f, dur, v, k) {
    t += (k || 0) * 0.004; // light strum
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.12);
    const g = ctx.createGain(); lp.connect(g); g.connect(out); env(g, t, 0.003, 0.07 * v, 0.16);
    osc(ctx, 'sawtooth', f, t, t + 0.25, lp);
  },
  // breathy whistle / ocarina with late vibrato
  whistle(ctx, out, t, f, dur, v, k, spb) {
    const len = Math.max(0.1, dur - 0.02), end = t + len + 0.15;
    const g = ctx.createGain(); g.connect(out);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * v, t + 0.015);
    g.gain.setValueAtTime(0.14 * v, t + len); g.gain.exponentialRampToValueAtTime(0.0001, end);
    const o = osc(ctx, 'triangle', f, t, end, g), o2 = osc(ctx, 'sine', f * 2, t, end, (() => { const h = ctx.createGain(); h.gain.value = 0.25; h.connect(g); return h; })());
    if (len > 0.3) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.2;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.5, len));
      lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.detune); lfo.start(t); lfo.stop(end);
    }
    const n = ctx.createBufferSource(); n.buffer = noise(ctx);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 3;
    const ng = ctx.createGain(); env(ng, t, 0.02, 0.05 * v, 0.12);
    n.connect(bp).connect(ng).connect(out); n.start(t); n.stop(t + 0.2);
  },
  // warm pad
  pad(ctx, out, t, f, dur, v) {
    const end = t + dur + 0.8;
    const lp = ctx.createBiquadFilter(); lp.frequency.value = 900;
    const g = ctx.createGain(); lp.connect(g); g.connect(out);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035 * v, t + 0.35);
    g.gain.setValueAtTime(0.035 * v, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, end);
    for (const det of [-7, 7]) { const o = osc(ctx, 'sawtooth', f, t, end, lp); o.detune.value = det; }
  },
  // glassy FM bell (space)
  glass(ctx, out, t, f, dur, v) {
    const d = 1.4, g = ctx.createGain(); g.connect(out); env(g, t, 0.005, 0.16 * v, d);
    const c = osc(ctx, 'sine', f, t, t + d + 0.05, g);
    const m = ctx.createOscillator(), mg = ctx.createGain(); m.frequency.value = f * 3.5;
    mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.5);
    m.connect(mg).connect(c.frequency); m.start(t); m.stop(t + d);
  },
  /* drums: f is 0 (low) or 1 (high) */
  kick(ctx, out, t, f, dur, v) {
    const g = ctx.createGain(); g.connect(out); env(g, t, 0.002, 0.7 * v, 0.28);
    const o = osc(ctx, 'sine', 130, t, t + 0.32, g);
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
  },
  clave(ctx, out, t, f, dur, v) {
    const g = ctx.createGain(); g.connect(out); env(g, t, 0.001, 0.16 * v, 0.06);
    osc(ctx, 'sine', f ? 2500 : 1900, t, t + 0.08, g);
  },
  shaker(ctx, out, t, f, dur, v) {
    const n = ctx.createBufferSource(); n.buffer = noise(ctx);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09 * v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    n.connect(hp).connect(g).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + 0.09);
  },
  conga(ctx, out, t, f, dur, v) {
    const p = f ? 340 : 215, g = ctx.createGain(); g.connect(out); env(g, t, 0.002, 0.35 * v, 0.22);
    const o = osc(ctx, 'sine', p * 1.25, t, t + 0.26, g);
    o.frequency.setValueAtTime(p * 1.25, t); o.frequency.exponentialRampToValueAtTime(p, t + 0.03);
    const n = ctx.createBufferSource(); n.buffer = noise(ctx);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2000;
    const ng = ctx.createGain(); env(ng, t, 0.001, 0.08 * v, 0.02);
    n.connect(bp).connect(ng).connect(out); n.start(t); n.stop(t + 0.04);
  },
};

/* ---------- player ---------- */
const tracks = {};
let ctx = null, fx = null, cur = null, volume = 0.8, mutedLayers = {}, timer = null;

function stepTime(tr, s) { // 16th steps. swing (0..0.5) pushes every off 16th later; on-beats and 8ths stay on the grid
  const sd = 60 / tr.bpm / 4;
  return s * sd + (s % 2 === 1 ? (tr.swing || 0) * sd : 0);
}
function playEvent(c, bus, tr, e, t) {
  const fn = INST[e.inst];
  if (!fn) throw new Error('no instrument ' + e.inst);
  const out = bus.layers[e.layer].g, dur = e.len * 60 / tr.bpm / 4;
  e.notes.forEach((n, k) => fn(c, out, t, e.layer === 'drums' ? n : hz(n), dur, e.vel, k));
}
function Session(tr, from) {
  this.tr = tr; this.c = compile(tr);
  this.bus = makeBus(ctx, fx, tr);
  for (const l in mutedLayers) if (mutedLayers[l]) this.bus.layers[l].g.gain.value = 0;
  const t0 = ctx.currentTime + 0.08;
  this.bus.out.gain.setValueAtTime(0, t0); this.bus.out.gain.linearRampToValueAtTime(1, t0 + (from === undefined ? 0.6 : 0.03));
  this.start = from === undefined ? t0 : ctx.currentTime - from;
  this.useIntro = this.c.introLen > 0; this.segStart = this.start; this.i = 0; this.marks = [];
  this.pushMarks();
}
Session.prototype.seg = function () { return this.useIntro ? { ev: this.c.intro, len: this.c.introLen, mk: this.c.marks[0] } : { ev: this.c.loop, len: this.c.loopLen, mk: this.c.marks[1] }; };
Session.prototype.pushMarks = function () {
  for (const m of this.seg().mk) this.marks.push(Object.assign({ time: this.segStart + stepTime(this.tr, m.step) }, m));
  if (this.marks.length > 200) this.marks.splice(0, this.marks.length - 200);
};
Session.prototype.tick = function (until) {
  for (;;) {
    const s = this.seg();
    if (this.i >= s.ev.length) {
      this.segStart += s.len * 60 / this.tr.bpm / 4; this.useIntro = false; this.i = 0; this.pushMarks();
      if (!this.c.loop.length) return;
      continue;
    }
    const e = s.ev[this.i], t = this.segStart + stepTime(this.tr, e.step);
    if (t > until) return;
    if (t >= ctx.currentTime - 0.02) playEvent(ctx, this.bus, this.tr, e, t);
    this.i++;
  }
};
Session.prototype.fadeOut = function (secs) {
  const g = this.bus.out.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + secs);
  this.dead = t + secs;
};

let old = [];
function loop() {
  if (cur) cur.tick(ctx.currentTime + 0.2);
  old = old.filter((s) => { if (ctx.currentTime < s.dead) { s.tick(ctx.currentTime + 0.2); return true; } s.bus.out.disconnect(); return false; });
  timer = (cur || old.length) ? setTimeout(loop, 40) : null;
}
function ensure() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    fx = makeFx(ctx, ctx.destination); fx.master.gain.value = volume;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) ctx.suspend(); else if (cur) ctx.resume();
    });
  }
  if (ctx.state === 'suspended') ctx.resume();
}

// the time between "play" and what the player hears (long with wireless headphones)
const lag = () => (ctx ? ctx.outputLatency || ctx.baseLatency || 0 : 0);

const music = {
  register(tr) { compile(tr); tracks[tr.id] = tr; return this; },
  get tracks() { return Object.values(tracks).map((t) => ({ id: t.id, name: t.name })); },
  get current() { return cur ? cur.tr.id : null; },
  get context() { return ctx; },
  play(id, fade, from) {
    const tr = tracks[id]; if (!tr) throw new Error('no track ' + id);
    ensure();
    if (cur && cur.tr.id === id && from === undefined) return;
    if (cur) { cur.fadeOut(fade == null ? 1.2 : fade); old.push(cur); }
    cur = new Session(tr, from === undefined ? from : from + lag());
    if (!timer) loop();
  },
  stop(fade) {
    if (!cur) return;
    cur.fadeOut(fade == null ? 0.8 : fade); old.push(cur); cur = null;
  },
  setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (fx) fx.master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05); },
  get volume() { return volume; },
  get seconds() { return cur ? ctx.currentTime - lag() - cur.start : null; },
  setLayer(name, on) {
    mutedLayers[name] = !on;
    if (cur) { const L = cur.bus.layers[name]; L.g.gain.setTargetAtTime(on ? L.base : 0, ctx.currentTime, 0.05); }
  },
  position() { // what is sounding now: {track, label, bar, bars, beat}
    if (!cur) return null;
    const now = ctx.currentTime; let m = null;
    for (const x of cur.marks) if (x.time <= now) m = x;
    if (!m) return { track: cur.tr.id, label: '', bar: 0, bars: 0, beat: 0 };
    return { track: cur.tr.id, label: m.label, bar: m.bar, bars: m.bars, beat: 1 + Math.floor((now - m.time) / (60 / cur.tr.bpm)) % 4 };
  },
  // offline render for tests / audio export. Plays intro, then loops.
  render(id, secs, rate) {
    const tr = tracks[id], sr = rate || 44100;
    const oc = new OfflineAudioContext(2, Math.ceil(secs * sr), sr);
    const f = makeFx(oc, oc.destination), bus = makeBus(oc, f, tr), c = compile(tr);
    bus.out.gain.value = 1; f.master.gain.value = 0.8;
    let start = 0, first = true;
    while (start < secs) {
      const ev = first && c.introLen ? c.intro : c.loop, len = first && c.introLen ? c.introLen : c.loopLen;
      for (const e of ev) { const t = start + stepTime(tr, e.step) + 0.02; if (t < secs) playEvent(oc, bus, tr, e, t); }
      start += len * 60 / tr.bpm / 4; first = false;
      if (!len) break;
    }
    return oc.startRendering();
  },
  _compile: compile,
  _track: (id) => tracks[id],
};
window.music = music;
})();
