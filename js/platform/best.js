// The screen "Best runs": who plays now, the five best runs of each level with the names of the players, and the badges.
// From Nightswell (awards.js). The shell (shell.js) opens it from the home screen when there is something to show.
import * as core from './core.js';
import * as levels from './levels.js';
import * as scores from './scores.js';
import * as who from './who.js';
import { el, icon, MEDAL } from './page.js';

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const number = (n) => n.toLocaleString('en');
const titleOf = (s) => s.title(core.pack.words || {});

// every list of scores with a run in it: [{ name, runs }]
function boards(scenes) {
  const out = [];
  for (const s of scenes) for (let i = 0; i < levels.count(s); i++) for (const k of s.skills ? [0, 1, 2] : [1]) {
    const runs = scores.list(levels.boardOf(s, i, k));
    const name = [scenes.length > 1 || !s.levels ? titleOf(s) : '', s.levels ? s.levels[i].name : '', s.skills ? levels.SKILLS[k] : ''];
    if (runs.length) out.push({ name: name.filter(Boolean).join(', '), runs });
  }
  return out;
}
const badges = (scenes) => [...new Map(scenes.flatMap((s) => (s.badges || []).map((b) => [b.id, b]))).values()];
export const something = (scenes) => badges(scenes).length > 0 || boards(scenes).length > 0;

// { node, fill }: the parts of the screen, and a function that writes them again
export function makeBest(scenes) {
  const people = el('div', { class: 'row people', role: 'group', 'aria-label': 'Who plays?' }), lists = el('div', { class: 'boards' }), prizes = el('div', { class: 'prizes' });
  const name = el('input', { id: 'newName', maxlength: who.LONGEST, placeholder: 'Your name', 'aria-label': 'Your name', autocomplete: 'off', enterkeyhint: 'done' });
  const form = el('form', { class: 'row' }, name, el('button', { type: 'submit', id: 'bName' }, 'Add'));
  form.addEventListener('submit', (e) => { e.preventDefault(); who.play(name.value); name.value = ''; name.blur(); fill(); });

  function fill() {
    const all = who.all(), me = who.me(), named = all.some((p) => p.name);
    people.hidden = !named;
    name.placeholder = named ? 'New player' : 'Your name';
    people.replaceChildren(...all.map((p) => {
      const b = el('button', { type: 'button', 'aria-pressed': String(p.id === me.id) }, who.nameOf(p.id));
      b.addEventListener('click', () => { who.play(p.name); fill(); });
      return b;
    }));
    lists.replaceChildren(...boards(scenes).map(({ name: title, runs }) => el('section', {}, el('h3', {}, title),
      el('ol', {}, ...runs.map((r) => el('li', {}, el('b', {}, number(r.n)), el('span', {}, named ? who.nameOf(r.who) : ''), el('small', {}, r.at ? day.format(r.at) : '')))))));
    if (!lists.children.length) lists.append(el('p', {}, 'No runs yet. Play one!'));
    const list = badges(scenes), got = list.filter((b) => me.badges[b.id]).length;
    prizes.hidden = !list.length;
    prizes.replaceChildren(el('h3', {}, `Badges: ${got} of ${list.length}`), el('ul', {}, ...list.map((b) => {
      const times = me.badges[b.id] || 0;
      return el('li', { class: times ? 'got' : '' }, icon(MEDAL), el('div', {}, el('b', {}, b.name + (times > 1 ? ` ×${times}` : '')), el('small', {}, b.how)));
    })));
  }
  return { node: [people, form, lists, prizes], fill };
}
