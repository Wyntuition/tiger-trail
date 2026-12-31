// The page view: for boards, cards, quizzes, puzzles and stories, made with normal page elements
// instead of a canvas. Text wraps, buttons are easy to tap, and screen readers can use it.
//
// A scene with view: 'page' has, in place of draw():
//   mount(root)   build the page once (el() helps)
//   show(root)    change it to match the state; called every frame, so change only what is different
// A button made with button('roll', 'Roll') puts 'UI:roll' in core.PRESSED. Read it in step().
// A 2D or 3D scene may have mount() and show() too. Then the page lies on top of its picture: cards in a hand, a map, points
// for each player. A press goes through it, except on a button.
// A place in this view is a CSS selector: run.gain('Lily', 10, { at: '.me' }), run.burst('.me', { colour: '#ff8' }).
import * as core from './core.js';
import { calm, jolt, take } from './fx.js';

// el('div', { class: 'card', hidden: false }, 'text', child, ...)
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v === true) n.setAttribute(k, ''); else if (v !== false && v !== null && v !== undefined) n.setAttribute(k, v);
  n.append(...kids.flat());
  return n;
}
export function button(id, label, props = {}) {
  const b = el('button', { type: 'button', 'data-ui': id, ...props }, label);
  b.addEventListener('click', () => core.pressUi(id));
  return b;
}
// one line drawing in a 24 x 24 box: icon('M4 4h16')
export function icon(d) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
export const STAR = 'M12 2.6l2.9 6.2 6.7.8-5 4.6 1.4 6.7-6-3.4-6 3.4 1.4-6.7-5-4.6 6.7-.8z';
export const HEART = 'M12 20.5C5 15.5 2.5 12 2.5 8.4A4.8 4.8 0 0 1 12 6.8a4.8 4.8 0 0 1 9.5 1.6c0 3.6-2.5 7.1-9.5 12.1z';
export const MEDAL = 'M7.5 2h9l-2.6 5.4a7 7 0 1 1-3.8 0zM12 10.2l-1.2 2.6-2.8.3 2.1 1.9-.6 2.8 2.5-1.4 2.5 1.4-.6-2.8 2.1-1.9-2.8-.3z';
// set text or a property only when it changes, so show() can run every frame
export function set(n, key, v) { if (n[key] !== v) n[key] = v; }

const roots = new Map();
const layer = el('div', { id: 'page' });

// where an element is, in css px from the corner of the game
function middle(sel) {
  const n = layer.querySelector(sel);
  if (!n) return null;
  const a = n.getBoundingClientRect(), b = core.cv.parentElement.getBoundingClientRect();
  return [a.left + a.width / 2 - b.left, a.top + a.height / 2 - b.top];
}
function sparks() {
  for (const b of take()) {
    const at = !calm && !core.isManual() && middle(b.at);
    if (!at) continue;
    for (let i = 0; i < b.n; i++) {
      const n = el('i', { class: 'spark' }), a = Math.random() * 6.283, far = (0.35 + Math.random() * 0.65) * 90 * b.push, size = (4 + Math.random() * 6) * b.size;
      n.style.cssText = `left:${at[0] / core.zoom}px;top:${at[1] / core.zoom}px;width:${size}px;height:${size}px;background:${b.colour}`;
      layer.append(n);
      const to = `translate(${Math.cos(a) * far}px,${Math.sin(a) * far - b.up * 60}px)`;
      const path = [{ transform: 'none', opacity: 1 }, { transform: to, opacity: 1, offset: 0.6 }, { transform: `${to} translateY(26px) scale(.3)`, opacity: 0 }];
      n.animate(path, { duration: (500 + Math.random() * 400) * b.life, easing: 'cubic-bezier(.1,.7,.4,1)' }).onfinish = () => n.remove();
    }
  }
}

function open(scene) {
  if (!layer.isConnected) core.cv.parentElement.append(layer);
  if (!roots.has(scene.id)) { const root = el('div', { class: 'scene' }); roots.set(scene.id, root); scene.mount(root); }
  layer.replaceChildren(roots.get(scene.id));
}
const onTop = (scene) => !!scene.mount && core.viewOf(scene).name !== 'page';
core.onChange((what) => {
  const scene = core.current();
  if (what === 'scene' && core.viewOf(scene).name !== 'page') if (onTop(scene)) open(scene); else layer.replaceChildren();
});
core.onFrame((scene) => { if (onTop(scene)) scene.show(roots.get(scene.id)); });

export const page = {
  name: 'page',
  enter: open,
  leave() { layer.replaceChildren(); },
  draw(scene) {
    const root = roots.get(scene.id), [x, y] = jolt();
    scene.show(root);
    sparks();
    set(root.style, 'translate', x || y ? `${(x * 5).toFixed(1)}px ${(y * 5).toFixed(1)}px` : '');
  },
  spot(scene, sel) { const at = middle(sel), box = core.cv.parentElement; return at && [at[0] / box.clientWidth * core.VW, at[1] / box.clientHeight * core.VH]; },
  // what a player can read and press now
  look() {
    const seen = (n) => n.getClientRects().length > 0;
    return { words: layer.innerText.trim().length, buttons: [...layer.querySelectorAll('button')].filter((b) => seen(b) && !b.disabled).length, wide: layer.scrollWidth - layer.clientWidth };
  },
};
