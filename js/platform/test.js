// Test hook: window.game, loaded by shell.js only with ?test=1. From crab-adventures-site
// js/test.js and the hook in js/main.js, made general.
// In test mode the real-time loop stops stepping: only game.step(n) moves time,
// so a bot run is the same every time.
//
//   game.scenes                 scene ids          game.scene     current id
//   game.setScene(nameOrAlias)  switch scene       game.state     current scene's state object
//   game.step(n)                n fixed 60 Hz steps (input in game.keys is held during them)
//   game.press(code) / release(code) / tap()       keyboard codes, or touch keys (TL, TR, TAP, TA, ...)
//   game.render()               draw one frame now (for screenshots)
//   game.time                   seconds stepped since the last setScene
//   game.errors                 errors thrown by the page
//   game.setStyle, styles, style, setPack, packs, pack, fps, current, core
//   game.extra                  whatever the manifest gives as test: {...} (bot helpers)
import * as core from './core.js';
import { STYLES } from './styles.js';

export function install(game) {
  core.setManual(true);
  const aliases = game.aliases || {};
  const errors = [];
  addEventListener('error', (e) => errors.push(String(e.message || e)));
  addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  let steps = 0;
  const resolve = (n) => (core.getScene(n) ? n : aliases[n]);

  window.game = {
    core,
    get scenes() { return core.sceneIds(); },
    get scene() { return core.current().id; },
    get current() { return core.current(); },
    get state() { return core.current().state; },
    setScene(n) { const id = resolve(n); if (!id) throw new Error('unknown scene ' + n); core.go(id); steps = 0; },
    reset() { core.current().reset(); steps = 0; },
    step(n = 1) { for (let i = 0; i < n; i++) { core.tick(); steps++; } },
    get time() { return steps / core.FPS; },
    keys: core.K,
    press(code) { if (!core.K[code]) core.PRESSED.add(code); core.K[code] = true; const s = core.current(); if (s.key) s.key(code); },
    release(code) { core.K[code] = false; },
    tap() { core.PRESSED.add('TAP'); },
    pointer(x, y) { const s = core.current(); if (s.pointerDown) s.pointerDown(x, y, {}); },
    render() { core.render(); },
    errors,
    setStyle: core.setStyle,
    get styles() { return Object.keys(STYLES); },
    get style() { return core.style; },
    setPack: core.setPack,
    get packs() { return Object.keys(core.config.packs); },
    get pack() { return core.packName; },
    get fps() { return core.fps; },
    extra: game.test || {},
    ready: true,
  };
}
