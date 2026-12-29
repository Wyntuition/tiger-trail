// Sliders for a scene's feel numbers, on the phone, while you play. Loaded only with ?tune=1.
// A scene lists its numbers in one object: feel: { speed: 6, jump: 15.5 }, and its rules read them
// from there. "Copy" gives the numbers to paste into the scene file. Nothing is saved.
import * as core from './core.js';
import { el } from './page.js';

export function install() {
  const box = el('aside', { id: 'tune' });
  document.body.append(box);
  function fill() {
    const scene = core.current(), feel = scene.feel || {}, first = scene.feelStart || (scene.feelStart = { ...feel });
    const rows = Object.keys(feel).map((k) => {
      const value = el('b', {}, String(feel[k]));
      const span = Math.abs(first[k]) || 1;
      const input = el('input', { type: 'range', min: first[k] - span, max: first[k] + span * 2, step: span / 50, 'aria-label': k });
      input.value = feel[k];
      input.oninput = () => { feel[k] = +(+input.value).toFixed(3); value.textContent = feel[k]; };
      return el('label', {}, k, input, value);
    });
    const copy = el('button', { type: 'button' }, 'Copy');
    copy.onclick = async () => {
      const text = JSON.stringify(feel);
      try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; } catch (_) { box.append(el('code', {}, text)); }
    };
    const back = el('button', { type: 'button' }, 'Undo all');
    back.onclick = () => { Object.assign(feel, first); fill(); };
    box.replaceChildren(...(rows.length ? rows : [el('span', {}, 'This scene has no feel numbers.')]), el('div', {}, copy, back));
  }
  core.onChange((what) => { if (what === 'scene') fill(); });
  fill();
}
