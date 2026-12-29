// Rules on the beat of the music: for a rhythm game, or for a world that moves with the song. The steps of the game are
// the clock (60 in a second), so a run is the same each time and a test needs no sound. The jukebox (jukebox.js) starts
// the track on beat 0 and keeps it in line with the run. From Clam Jam (crab game) and Jellyfish Drums (Nightswell).
//
//   music: 'theme', beat: makeBeat({ bpm: 112, start: 60 }),     // in the scene: the bpm of the track; beat 0 is on step 60
//   s.beat.at(st.t)         the beat now: 4.5 is half way between beats 4 and 5
//   s.beat.step(8)          the step of beat 8
//   s.beat.on(st.t, 2)      true on the step of every second beat
//   s.beat.judge(st.t, 8)   a press now, for beat 8: 'perfect', 'good' or ''
//   s.beat.late(st.t, 8)    true when it is too late for beat 8
//   s.beat.pulse(st.t)      1 on the beat, then down to 0: for a light or a hop in draw()
//   line('A4 . C5 - | x . x x')   notes, written as in a track (music.js): [{ beat: 0, long: 1, note: 'A4' }, ...]
// In such a scene run.freeze and run.slow do nothing, because the music does not wait.
import { FPS } from './core.js';

const PERFECT = 4, GOOD = 10; // steps between the press and the beat

export function makeBeat({ bpm, start = FPS }) {
  const long = FPS * 60 / bpm, step = (n) => Math.round(start + n * long), at = (t) => (t - start) / long;
  return {
    bpm, start, long, step, at,
    on(t, every = 1, first = 0) { const n = Math.round(at(t)); return n >= first && (n - first) % every === 0 && step(n) === t; },
    late: (t, n) => t > step(n) + GOOD, // it is over for this beat
    judge(t, n) { const off = Math.abs(t - step(n)); return off <= PERFECT ? 'perfect' : off <= GOOD ? 'good' : ''; },
    pulse: (t) => (t < start ? 0 : 1 - at(t) % 1),
  };
}
// Bars are split with |. A bar has 4 beats and any even number of signs: a note or x, - (the note goes on), . (rest)
export function line(text) {
  const out = [];
  text.split('|').forEach((bar, b) => {
    const signs = bar.trim().split(/\s+/), one = 4 / signs.length;
    signs.forEach((s, i) => { if (s === '-') { if (out.length) out.at(-1).long += one; } else if (s !== '.') out.push({ beat: b * 4 + i * one, long: one, note: s }); });
  });
  return out;
}
