// The words on the screen during a run: score, multiplier, lives, the way to the end, points with a name, a prompt, a
// card with choices, and the result. Normal page elements, so they are sharp on every phone, a screen reader can read
// them, and they are the same for 2D, 3D and page scenes. From the Nightswell boards.
// A scene made with makeRun() (run.js) has it. Another scene asks for it with  hud: true  and the same state:
//   score, mult?, lives? (with lives: 3 on the scene), way? (0..1), card?, over, end (steps since over), why?
import * as core from './core.js';
import { el, icon, set, button, STAR, HEART, MEDAL } from './page.js';
import { calm } from './fx.js';

// Steps from the end of a run to the result (the player sees what happened), and from there to its buttons (a player
// who still taps to play must not press one by accident).
export const WAIT = 45, READ = 24;
const LINE = 84, SIGN = 114, READS = 2.4; // steps that a line at its place and a banner stay (page.css has the same times), and more for each letter after the 20th
// The one line under the score. What is there stays for HOLD steps when the new line is less important, and a small thing
// that was named less than AGAIN steps ago only changes the score.
const STAYS = { small: 48, big: 66, bad: 84 }, RANK = { small: 0, big: 1, bad: 2 }, HOLD = 40, AGAIN = 300;
// the shell sets these: next(scene) = { label, go } or null, home(), open('id') = a screen of the game's own (pages in js/game.js)
export const hooks = { next: () => null, home: () => {}, open: () => {} };

const n = {};
let layer = null, news = [], sign = null, prompt = '', drawn = {}, signOff = 0, line = null, named = {};
const number = (v) => Math.round(v).toLocaleString('en');
// Nothing runs at the player: a board, a quiz, a talk. There is time to read, so each line can be where the thing happened.
// Where things run, the player looks at the hero and at the way ahead: one line at a time, and always at the same place.
export const waits = (scene) => !scene.hand || scene.ready === false;

/* ---------- what the rules say. Nothing is drawn here, so a fast test costs nothing ---------- */
// What the player got, or why a heart is gone (bad): one line under the score. With  at  it is at that place, and more than one
// can be there: [x, y] (logical px), [x, y, z] (in the world of a 3D scene) or '.me' (an element of a page scene)
export function gain(name, points = 0, { big = false, bad = false, at = null } = {}) {
  const plus = points && `+${number(points)}`;
  if (!name && !(plus && at)) return; // points without a word show only at a place: under the score they say nothing new
  if (news.length > 3) news.shift();
  news.push({ text: [name, plus].filter(Boolean).join(' '), name, kind: bad ? 'bad' : big ? 'big' : 'small', at });
}
export function banner(text, small = '') { sign = { text, small }; }
export function say(text) { prompt = text; }
export function clear() {
  news = []; sign = null; prompt = ''; line = null; named = {};
  if (layer) { n.gains.replaceChildren(); n.line.replaceChildren(); n.banner.classList.remove('go'); }
}

/* ---------- drawing ---------- */
function build() {
  n.score = el('div', { class: 'score' }); n.mult = el('div', { class: 'mult' }); n.lives = el('div', { class: 'lives', role: 'img' });
  n.fill = el('i'); n.way = el('div', { class: 'way' }, n.fill);
  n.gains = el('div', { class: 'gains' }); n.banner = el('div', { class: 'banner', role: 'status' }); n.say = el('div', { class: 'say' }); n.line = el('div', { class: 'line' });
  n.card = el('section', { class: 'sheet card ask', role: 'dialog', hidden: true });
  n.result = el('section', { class: 'sheet card result', role: 'dialog', 'aria-label': 'Result', hidden: true });
  layer = el('div', { id: 'hud' }, el('div', { class: 'top' }, el('div', {}, n.score, n.mult), n.way, n.lives), n.gains, n.line, n.banner, n.say, n.card, n.result);
  core.cv.parentElement.append(layer);
}
const pop = (node, k = 1.25) => { if (!calm && !core.isManual()) node.animate([{ transform: `scale(${k})` }, { transform: 'none' }], 200); };

function top(scene, st) {
  const score = number(st.score || 0), mult = st.mult > 1 ? `×${st.mult}` : '', full = st.full ?? scene.lives, lives = scene.lives > 1 ? `${st.lives}/${full}` : '';
  if (drawn.score !== score) { if (drawn.score !== undefined && st.score > 0) pop(n.score); drawn.score = score; n.score.textContent = score; }
  if (drawn.mult !== mult) { drawn.mult = mult; n.mult.textContent = mult; if (mult) pop(n.mult, 1.6); }
  if (drawn.lives !== lives) {
    const was = drawn.count;
    drawn.lives = lives; drawn.count = st.lives;
    n.lives.setAttribute('aria-label', `${st.lives} of ${full} left`);
    n.lives.replaceChildren(...Array.from({ length: lives ? full : 0 }, (_, i) => { const h = icon(scene.lifeIcon || HEART); if (i >= st.lives) h.classList.add('gone'); return h; }));
    if (lives && was !== undefined) pop(n.lives.children[Math.max(was, st.lives) - 1] || n.lives, 2); // the heart that came or went
  }
  const way = typeof st.way === 'number' ? Math.round(Math.min(1, Math.max(0, st.way)) * 200) / 2 : null;
  if (drawn.way !== way) { drawn.way = way; n.way.classList.toggle('none', way === null); n.fill.style.width = `${way || 0}%`; }
  const race = scene.race && way !== null ? scene.race(st).map((o) => `${Math.round(Math.min(1, Math.max(0, o.way)) * 200) / 2}% ${o.colour}`) : [];
  if (drawn.race === race.join()) return;
  drawn.race = race.join();
  n.way.replaceChildren(n.fill, ...race.map((at) => { const dot = el('b'); [dot.style.left, dot.style.background] = at.split(' '); return dot; }));
}
// a line at its place
function there(scene, view, { text, kind, at }) {
  const line = el('div', { class: kind }, text), spot = at.length > 2 ? view.spot && view.spot(scene, at) : at; // 2 numbers are px already
  line.off = core.steps + LINE;
  n.gains.append(line);
  if (!spot) return;
  line.classList.add('at');
  const side = Math.min(50, line.offsetWidth / 2 / layer.clientWidth * 100 + 2); // the whole line stays on the screen
  line.x = Math.min(100 - side, Math.max(side, spot[0] / core.VW * 100)); line.wide = side;
  line.y = Math.min(80, Math.max(12, spot[1] / core.VH * 100)); line.high = line.offsetHeight / layer.clientHeight * 100;
  // a new line does not cover one that you still read: it comes under it
  for (const o of n.gains.children) {
    const near = o !== line && o.y && o.off - core.steps > LINE / 2 && Math.abs(o.x - line.x) < o.wide + side - 4;
    if (near && Math.abs(o.y - line.y) < (o.high + line.high) / 2) line.y = o.y + (o.high + line.high) / 2;
  }
  line.style.left = `${line.x}%`; line.style.top = `${line.y}%`;
}
// the one line under the score
function strip({ text, name, kind }) {
  const t = core.steps, more = line ? RANK[line.kind] - RANK[kind] : -1;
  if (line && (t === line.from ? more >= 0 : more > 0 && t < line.from + HOLD)) return; // what is there is more important
  if (kind === 'small' && (prompt || signOff || t < (named[name] || 0))) return; // there is something to read already, or the player knows it
  named[name] = t + AGAIN;
  line = { kind, from: t, off: t + STAYS[kind] };
  const node = el('div', { class: kind }, text);
  node.style.animationDuration = `${STAYS[kind] / core.FPS}s`;
  n.line.replaceChildren(node);
}
function words(scene, st) {
  const view = core.viewOf(scene);
  for (const g of news.splice(0)) if (g.at) there(scene, view, g); else strip(g);
  for (const o of [...n.gains.children]) if (core.steps >= o.off) o.remove();
  while (n.gains.children.length > 5) n.gains.firstChild.remove();
  if (line && core.steps >= line.off) { n.line.replaceChildren(); line = null; }
  if (signOff && core.steps >= signOff) { n.banner.classList.remove('go'); signOff = 0; }
  if (sign) {
    n.banner.replaceChildren(sign.text, ...(sign.small ? [el('small', {}, sign.small)] : []));
    const stays = SIGN + Math.max(0, sign.small.length - 20) * READS;
    n.banner.style.animationDuration = `${stays / core.FPS}s`;
    n.banner.classList.remove('go'); void n.banner.offsetWidth; n.banner.classList.add('go');
    signOff = sign.text ? core.steps + stays : 0;
    sign = null;
  }
  // a prompt waits for a moment when the player just got something, and then it takes the place of that line
  const reads = line && core.steps < line.from + HOLD, say = st.over || st.card || (reads && !waits(scene)) ? '' : prompt;
  if (say && line && !waits(scene)) { n.line.replaceChildren(); line = null; }
  set(n.say, 'textContent', say);
}
// st.card = { title, text, picks: [{ id, label }] }: a quiz, a shop, a talk. A press gives 'UI:<id>'. It may also have
//   tag       a line above the title: 'Question 2 of 5: +2 points'
//   why       a text under the choices, for example the reason after an answer
//   main      { id, label }: the large button that goes on
//   note      small print: a source, a rule
//   low       true: the card is low on the screen, so that the player sees the hero
// and a choice with mark: 'right' or 'wrong' shows how good it was. It cannot be pressed.
function ask(st) {
  const card = st.over ? null : st.card || null, key = card && JSON.stringify(card);
  if (drawn.card === key) return;
  drawn.card = key;
  n.card.hidden = !card;
  if (!card) return;
  const { tag = '', title, text = '', picks = [], why = '', main, note = '', low } = card;
  const choice = (p) => button(p.id, p.label, { class: p.mark || '', disabled: !!p.mark || picks.some((o) => o.mark) });
  const go = main ? button(main.id, main.label, { class: 'main' }) : '';
  n.card.setAttribute('aria-label', title);
  n.card.classList.toggle('low', !!low);
  n.card.replaceChildren(el('p', { class: 'tag' }, tag), el('h2', {}, title), el('p', {}, text), el('div', { class: 'picks' }, ...picks.map(choice)),
    el('p', {}, why), el('p', { class: 'note' }, note), go);
  if (go && !core.isTouch()) go.focus({ preventScroll: true });
}
// How far the picture must go to the left and up, in parts of the screen, so that a low card does not cover the hero in the
// middle of it: [0, 0.2]. For world.shift (3d/view3d.js)
export function aside() {
  if (!n.card || n.card.hidden || !n.card.classList.contains('low')) return [0, 0];
  const { left, right, top } = n.card.getBoundingClientRect(), side = left + right > innerWidth * 1.2; // at the right side, or at the bottom
  return side ? [(1 - left / innerWidth) / 2, 0] : [0, (1 - top / innerHeight) / 2];
}
function result(scene, st) {
  const open = st.over && st.end > WAIT ? st : null;
  if (open && drawn.result === open) {
    set(n.points, 'textContent', number(st.score * Math.min(1, (st.end - WAIT) / READ)));
    n.after.classList.toggle('soon', st.end <= WAIT + READ);
    return;
  }
  if (!open && !drawn.result) return;
  drawn.result = open;
  n.result.hidden = !open;
  layer.classList.toggle('done', !!open);
  if (!open) return;
  const r = { stars: [], fresh: [], best: 0, record: false, place: 0, badges: [], ...scene.result }, won = st.over === 'won', next = won ? hooks.next(scene) : null;
  const text = (v) => (typeof v === 'function' ? v(st) : v);
  const goals = (scene.goals || []).map((g, i) => el('li', { class: `${r.stars[i] ? 'got' : ''} ${r.fresh[i] ? 'new' : ''}` }, icon(STAR), text(g.name)));
  const on = !won && scene.saved ? scene.saved.name : '';
  const main = next ? button('next', next.label, { class: 'main' }) : on ? button('goon', `Go on from ${on}`, { class: 'main' }) : button('again', won ? 'Play again' : 'Try again', { class: 'main' });
  const home = hooks.home ? el('button', { type: 'button' }, 'Home') : '';
  if (home) home.addEventListener('click', () => hooks.home());
  n.points = el('p', { class: 'points' }, '0');
  n.after = el('div', { class: 'after soon' }, main, next || on ? button('again', on ? 'Restart' : 'Again') : '', home);
  n.result.replaceChildren(
    el('h2', {}, won ? text(scene.wonText) || 'You did it!' : text(scene.lostText) || 'So close!'), el('p', { class: 'why' }, st.why || ''), n.points,
    el('p', { class: r.record ? 'record' : '' }, r.record ? 'New best!' : r.best ? `Best ${number(r.best)}${r.place > 1 ? `. This is number ${r.place}` : ''}` : ''),
    scene.summary ? scene.summary(st) : '',
    goals.length ? el('ul', { class: 'goals', 'aria-label': 'Stars' }, ...goals) : '',
    r.badges.length ? el('p', { class: 'badge' }, icon(MEDAL), `New badge: ${r.badges.map((b) => b.name).join(', ')}`) : '',
    n.after);
  if (!core.isTouch()) main.focus({ preventScroll: true });
}
core.onFrame((scene) => {
  const on = !!(scene.hud && scene.state);
  if (!layer) { if (!on) return; build(); }
  if (drawn.on !== on) { drawn = { on }; layer.hidden = !on; document.body.classList.toggle('has-hud', on); }
  if (!on) return;
  if (drawn.scene !== scene) { drawn = { on, scene }; layer.classList.toggle('runs', !waits(scene)); }
  const st = scene.state;
  top(scene, st); words(scene, st); ask(st); result(scene, st);
});
