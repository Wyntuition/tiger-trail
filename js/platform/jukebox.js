// Plays the music of the scene: it starts with the run, gets softer on pause, and stops when the sound is off.
// The game gives  tracks: () => import('./music/tracks.js')  in js/game.js (music.js says how a track is written),
// and a scene gives  music: 'track id'  (or a function of the state that returns one, so the music can follow the level).
// layers: (state) => ({ drums: state.mult > 1 })  turns parts of the track on and off, so the music follows the play:
// lead, counter, bass, comp, pad, drums.
// In a scene with  beat: makeBeat({ bpm, start })  (beat.js) the run is the clock: the track starts on beat 0, waits when
// the run waits, and jumps back in line when a slow phone lost some time.
import * as core from './core.js';
import { sound } from './sound.js';

const LOUD = 0.5, SOFT = 0.16, OFF = 0.045; // OFF: seconds that the music may be away from the run
const quiet = {}; // the layers that are off
let loading = null, touched = false, playing = null, last = -1, fresh = 0;
const load = (game) => (loading ??= import('./music.js').then(() => game.tracks()).then(() => window.music).catch(() => null));
function wanted() {
  const s = core.current();
  if (!sound.on || document.hidden || !s || !s.music) return null;
  return typeof s.music === 'function' ? s.music(s.state) : s.music;
}
function follow(music, s, id) {
  const t = s.state.t, runs = id && !s.state.over && t !== last, want = (t - s.beat.start) / core.FPS;
  last = t;
  if (!runs) { if (playing) music.stop(0.15); playing = null; return; }
  if (id !== playing) fresh = 8; // the first second: a phone needs a moment to start its sound, so look more closely
  if (id === playing && Math.abs(music.seconds - want) < (fresh-- > 0 ? OFF / 3 : OFF)) return;
  music.play(id, 0.03, want);
  playing = id;
}
export function install(game) {
  if (!game.tracks || core.isManual()) return;
  async function update() {
    if (!touched || (!wanted() && !playing)) return; // browsers allow sound only after a touch or a key
    const music = await load(game), id = wanted(), volume = core.isPaused() ? SOFT : LOUD;
    if (!music) return;
    if (music.context && music.context.state === 'suspended') music.context.resume();
    if (music.volume !== volume) music.setVolume(volume);
    const s = core.current(), layers = s.layers && s.state ? s.layers(s.state) : {};
    for (const k of new Set([...Object.keys(layers), ...Object.keys(quiet)])) if (quiet[k] !== (layers[k] === false)) { quiet[k] = layers[k] === false; music.setLayer(k, !quiet[k]); }
    if (s.beat && s.state) { follow(music, s, id); return; }
    if (id === playing) return;
    playing = id;
    if (id) music.play(id, 0.6); else music.stop(0.4);
  }
  for (const type of ['pointerup', 'keydown']) addEventListener(type, () => { touched = true; update(); });
  core.onChange(update);
  document.addEventListener('visibilitychange', update);
  setInterval(update, 125); // a pause, a new level, the beat
}
