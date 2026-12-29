// A run that is still going stays in the browser. The page can load again at any time (a call, a new version of the
// game, a phone that needs its memory), and then home says "Continue". It works for each scene, because `state` is
// plain data. A scene that must not do this has  keep: false.  From Nightswell (stash.js).
import * as core from './core.js';

const NAME = 'kept', FRESH = 60 * 60 * 1000, MOST = 200000; // an older run is over; letters
const shape = (st) => Object.keys(st).sort().join();

export function keep() {
  const s = core.current(), st = s && s.state;
  if (!st || core.isManual() || s.keep === false) return;
  const text = st.over ? null : JSON.stringify(st);
  if (text && text.length > MOST) return;
  core.store.set(NAME, text && { id: s.id, level: s.level || 0, at: Date.now(), state: st, saved: s.saved || null });
}
export const forget = () => core.store.set(NAME, null);

// Puts the kept run back into its scene. Returns the scene, or null when there is none that fits this version of the game.
export function back() {
  const k = core.store.get(NAME, null), s = k && core.getScene(k.id);
  if (!s || !k.state || Date.now() - k.at > FRESH) return null;
  core.go(k.id);
  if (s.levels) s.pick(k.level); else s.reset();
  if (shape(s.state) !== shape(k.state)) return null;
  s.state = k.state;
  s.saved = k.saved;
  return s;
}
export function install() {
  addEventListener('pagehide', keep);
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  setInterval(() => { if (!core.isPaused()) keep(); }, 4000);
}
