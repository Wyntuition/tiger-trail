// Page shell: boots a game from its manifest. It fills the window with the game and adds the screens
// that every game needs: home, how to play and pause. Then it starts the loop.
// From crab-adventures-site js/main.js and js/shell.js and the Nightswell boards, with the games taken out.
//
// Manifest (the game's js/game.js):
//   { id, title, scenes: [scene, ...], start?: 'id', tagline?: 'one line for the home screen',
//     fit?: 'fill' (the shape of the screen) or 'wide' (always 16:9),
//     views?: [view3d, page] (for scenes with view: '3d' or 'page'),
//     packs?: {name: {label, words, ...colours}}, style?: 'cartoon', keys?: {Digit1: 'id', ...},
//     styles?: ['cartoon'] (only these art styles; with one, the player has no choice: for a game with a look of its own),
//     tracks?: () => import('./music/tracks.js') (music, see jukebox.js),
//     inOrder?: true (the scenes are levels: after a win comes the next scene), locks?: true (a level opens after a win),
//     screens?: false (the game has its own home and pause screens; the same when its page has an id="home"),
//     pages?: [{ id: 'journal', label: 'Journal', build(root) {}, fill(root) {} }]: screens of the game's own, such as an
//       album, a map or a shop. Each has a button on the home and the pause screen, and hooks.open('journal') (hud.js) opens it,
//     home?: () => ... (with your own screens: what the Home button of the result does),
//     aliases?: {testName: 'id'}, helpKeys?: 'extra key help', guides?: false, showFps?: false }
// A scene may have  pic: 'img/hop.webp'  for its card on the home screen.
//
// Which screen comes first: home. An address with ?mode= (and &level=2) or ?test=1 goes straight into the game
// (add &home=1 to see the home screen in a test).
import * as core from './core.js';
import * as levels from './levels.js';
import * as scores from './scores.js';
import * as kept from './kept.js';
import { hooks } from './hud.js';
import { install as installMusic } from './jukebox.js';
import { STYLES } from './styles.js';
import { sound } from './sound.js';
import { el, icon, STAR } from './page.js';
import { makeBest, something } from './best.js';

const PAUSE = 'M9 5v14M15 5v14', LOCK = 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z';
// A button. When the game's own page has one with the same id (bRestart, bSound, bPack ...), that one works too.
function press(id, label, act, cls = '') {
  const b = el('button', { type: 'button', id, class: cls }, label), theirs = id && document.getElementById(id);
  b.addEventListener('click', act);
  if (theirs) theirs.addEventListener('click', act);
  return b;
}
const number = (n) => n.toLocaleString('en');

export function boot(game) {
  core.configure({ id: game.id, packs: game.packs || core.config.packs, style: game.style, styles: game.styles, fit: game.fit || 'wide', showFps: !!game.showFps });
  (game.views || []).forEach(core.registerView);
  const scenes = game.scenes, many = scenes.length > 1, packs = Object.keys(core.config.packs);
  const aliases = game.aliases || {}, test = core.query('test') !== null;
  const own = game.screens === false || !!document.getElementById('home'); // the game's own screens
  scenes.forEach(core.register);
  sound.on = core.store.get('sound', true);

  /* ---------- screens ---------- */
  let open = '', begun = false;
  const parts = {};
  function show(name) {
    if (own) { begun = true; ui(); return; }
    open = name;
    document.body.dataset.screen = name;
    core.setPaused(!!name);
    if (!name) begun = true;
    for (const k in parts) parts[k].hidden = k !== name;
    ui();
    if (!name && document.activeElement) document.activeElement.blur();
    else if (name && !core.isTouch()) parts[name].querySelector('.main').focus({ preventScroll: true });
  }
  // back into a run that waits
  function goOn() { const s = core.current(); show(''); if (going() && s.resume) s.resume(); }
  const going = () => { const st = core.current() && core.current().state; return begun && !!st && !st.over; };
  // a new run of a scene: in this level, or in the first one that is not won yet
  function start(s, level) {
    if (core.current() !== s) core.go(s.id);
    if (s.levels) s.pick(level ?? levels.first(s)); else if (begun || s.state.over) s.reset();
    show('');
  }
  // a scene's button on the home screen. The first time it says how to play. With levels it lets you choose one.
  function visit(s) {
    const seen = core.store.get('seen', {}), here = core.current() === s;
    if (!here) { core.go(s.id); begun = false; }
    if (many && (s.levels || !seen[s.id])) { core.store.set('seen', { ...seen, [s.id]: 1 }); show('intro'); } else if (here && going()) goOn(); else start(s);
  }
  const restart = () => { core.current().reset(); show(''); };
  // out of a screen of the game's own
  const leave = () => { if (from) show(from); else goOn(); };
  const toggle = (name, set) => () => { set(); core.store.set(name, name === 'sound' ? sound.on : !core.store.get(name, true)); ui(); };
  const toggleSound = toggle('sound', () => { sound.on = !sound.on; });

  const nav = el('nav', { id: 'scenes', class: 'games', 'aria-label': 'Choose a game' }), btn = {};
  for (const s of scenes) {
    const name = el('b'), note = el('small'), b = press(null, '', () => visit(s), s.pic ? 'pic' : '');
    if (s.pic) b.append(el('img', { src: s.pic, alt: '' }));
    b.append(name, note);
    btn[s.id] = { b, name, note };
    nav.append(b);
  }
  nav.hidden = !many;
  nav.style.setProperty('--cols', Math.ceil(scenes.length / Math.ceil(scenes.length / 5)));
  const guide = () => (game.guides === false ? '' : el('a', { class: 'btn', href: 'guides/' }, 'Guide'));
  // the game's own screens. They go back to where the player came from
  const pages = own ? [] : game.pages || [], roots = {};
  let from = '';
  const visitPage = (id) => { if (open !== id) from = open; show(id); };
  const pageButtons = () => pages.map((p) => press(null, p.label, () => visitPage(p.id)));

  const homeHelp = el('p', { class: 'how' }), homeLevels = el('div', { class: 'levels' }), introLevels = el('div', { class: 'levels' });
  // Easy, Normal, Hard, on both screens
  const choose = (k) => () => { levels.setSkill(k); begun = false; ui(); };
  const skills = [0, 1].map(() => el('div', { class: 'skills', role: 'group', 'aria-label': 'How hard' }, ...levels.SKILLS.map((name, k) => press(null, name, choose(k)))));
  const introName = el('h2'), introHelp = el('p', { class: 'how' }), where = el('h2'), pauseHelp = el('p', { class: 'how' });
  const bPlay = press('bPlay', 'Play', () => (going() ? goOn() : start(core.current())), 'main');
  const bNew = press('bNew', 'New run', () => start(core.current(), core.current().level));
  parts.home = el('section', { class: 'screen', 'aria-label': game.title, hidden: true }, el('div', { class: 'sheet home' },
    el('h1', { id: 'title' }, game.title), el('p', { class: 'tagline' }, game.tagline || ''), homeHelp, bPlay, bNew, skills[0], homeLevels, nav,
    el('div', { class: 'row' }, ...pageButtons(), press('bBest', 'Best runs', () => show('best')), press('bSoundHome', '', toggleSound), guide())));
  const best = makeBest(scenes);
  parts.best = el('section', { class: 'screen dim', 'aria-label': 'Best runs', hidden: true }, el('div', { class: 'sheet card' },
    el('h2', {}, 'Best runs'), ...best.node, press('bBestBack', 'Back', () => show('home'), 'main')));
  for (const p of pages) {
    roots[p.id] = el('div', { class: 'own' });
    p.build(roots[p.id]);
    parts[p.id] = el('section', { class: 'screen dim', 'aria-label': p.label, 'data-page': p.id, hidden: true },
      el('div', { class: 'sheet card wide' }, el('h2', {}, p.label), roots[p.id], press(null, 'Back', () => leave(), 'main')));
  }
  const bStart = press('bStart', 'Start', () => start(core.current()), 'main');
  parts.intro = el('section', { class: 'screen dim', 'aria-label': 'How to play', hidden: true }, el('div', { class: 'sheet card' },
    introName, introHelp, bStart, skills[1], introLevels, press('bBack', 'Back', () => show('home'), 'quiet')));

  const bStyle = document.getElementById('bStyle') || el('select', { id: 'bStyle', 'aria-label': 'Art style' });
  bStyle.replaceChildren(...Object.entries(STYLES).map(([k, v]) => el('option', { value: k }, v.label)));
  bStyle.onchange = () => core.setStyle(bStyle.value);
  const styleRow = el('label', { class: 'sel' }, 'Style ', bStyle);
  styleRow.hidden = bStyle.length < 2;
  const bPack = press('bPack', '', () => core.cyclePack()), bSound = press('bSound', '', toggleSound), bBuzz = press('bBuzz', '', toggle('buzz', () => {}));
  bPack.hidden = packs.length < 2;
  bBuzz.hidden = !navigator.vibrate || !core.isTouch();
  const bFull = press('bFull', 'Full screen', () => {
    const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    Promise.resolve(done).catch(() => { bFull.hidden = true; });
  });
  bFull.hidden = !document.fullscreenEnabled;
  parts.pause = el('section', { class: 'screen dim', 'aria-label': 'Paused', hidden: true }, el('div', { class: 'sheet card' },
    where, pauseHelp, press('bResume', 'Resume', goOn, 'main'),
    el('div', { class: 'row' }, ...pageButtons(), press('bRestart', 'Restart', restart), press('bHome', many ? 'All games' : 'Home', () => show('home'))),
    el('div', { class: 'row small' }, styleRow, bPack, bSound, bBuzz, bFull, guide())));

  const bPause = press('bPause', icon(PAUSE), () => show('pause'));
  bPause.setAttribute('aria-label', 'Pause');
  if (own) document.body.dataset.screens = 'own'; else document.body.append(bPause, ...Object.values(parts));

  /* ---------- words and buttons ---------- */
  const starRow = (list) => el('span', { class: 'stars' }, ...list.map((on) => { const i = icon(STAR); if (on) i.classList.add('got'); return i; }));
  function fillLevels(box, s) {
    box.hidden = !s.levels;
    if (!s.levels) return;
    const next = levels.first(s);
    box.replaceChildren(...s.levels.map((l, i) => {
      const { stars, best } = levels.saved(s, i), shut = !!game.locks && i > 0 && !levels.saved(s, i - 1).won;
      const b = press(null, el('b', {}, String(i + 1)), () => start(s, i), i === next ? 'next' : '');
      b.append(shut ? icon(LOCK) : starRow(stars), el('small', {}, l.name));
      b.setAttribute('aria-label', `Level ${i + 1}: ${l.name}. ${shut ? 'Locked' : `${stars.filter(Boolean).length} of ${stars.length} stars, best ${best}`}`);
      b.disabled = shut;
      return b;
    }));
  }
  function note(s) {
    const { got, of } = levels.stars(s), best = scores.best(s.id);
    return s.levels && of ? `★ ${got} of ${of}` : best ? `Best ${number(best)}` : '';
  }
  // touch controls the scene asks for: { pad: true, buttons: ['TA', { key: 'TB', label: 'Kick' }] }
  function controls(t = {}) {
    const acts = document.querySelector('.acts'), want = (t.buttons || []).map((b) => (b.key ? b : { key: b, label: b.slice(1) }));
    document.body.classList.toggle('t-pad', !!t.pad);
    document.body.classList.toggle('t-btns', want.length > 0 && core.isTouch());
    for (const { key, label } of want) {
      let b = document.querySelector(`[data-hold="${key}"]`);
      if (!b && acts) { b = el('div', { 'data-hold': key }); core.holdButton(b); acts.prepend(b); }
      if (b) { b.textContent = label; b.setAttribute('aria-label', label); b.classList.toggle('word', label.length > 2); }
    }
    for (const b of document.querySelectorAll('[data-hold]')) b.classList.toggle('show', want.some((w) => w.key === b.dataset.hold));
  }
  const keyHelp = ' Keys: ' + [game.helpKeys, 'Esc pause', 'R restart', 'T style', packs.length > 1 ? 'P pack' : ''].filter(Boolean).join(', ') + '.';
  function ui() {
    const w = core.pack.words || {}, cur = core.current();
    for (const s of scenes) { const o = btn[s.id]; o.name.textContent = s.title(w); o.b.setAttribute('aria-pressed', cur === s); o.note.textContent = open === 'home' ? note(s) : ''; }
    bStyle.value = core.style;
    bPack.textContent = 'Pack: ' + core.pack.label;
    for (const b of [bSound, parts.home.querySelector('#bSoundHome')]) b.textContent = 'Sound: ' + (sound.on ? 'on' : 'off');
    bBuzz.textContent = 'Vibration: ' + (core.store.get('buzz', true) ? 'on' : 'off');
    if (!cur) return;
    controls(cur.touch);
    const name = cur.title(w), help = cur.help(w, core.isTouch()), level = cur.levels ? cur.levels[cur.level] : null, next = cur.levels && levels.first(cur);
    document.title = many && !open ? `${name} - ${game.title}` : game.title;
    bPlay.textContent = going() ? 'Continue' : many ? `Play ${name}` : next ? `Play level ${next + 1}` : 'Play';
    bNew.hidden = !going();
    homeHelp.textContent = many ? '' : help;
    skills[0].hidden = many || !cur.skills; skills[1].hidden = !cur.skills;
    for (const row of skills) [...row.children].forEach((b, k) => b.setAttribute('aria-pressed', k === levels.skillOf(cur)));
    if (open === 'home') { if (many) homeLevels.hidden = true; else fillLevels(homeLevels, cur); parts.home.querySelector('#bBest').hidden = !something(scenes); }
    if (open === 'best') best.fill();
    for (const p of pages) if (open === p.id && p.fill) p.fill(roots[p.id]);
    if (open === 'intro') { fillLevels(introLevels, cur); bStart.textContent = next ? `Start level ${next + 1}` : 'Start'; }
    introName.textContent = name; introHelp.textContent = help;
    where.textContent = level ? `${name}: ${level.name}` : name;
    pauseHelp.textContent = help + (core.isTouch() ? '' : keyHelp);
  }

  /* ---------- after a run ---------- */
  hooks.home = own ? game.home : () => { begun = false; show('home'); };
  hooks.open = visitPage;
  hooks.next = (s) => {
    const level = (s.level || 0) + 1, after = game.inOrder && scenes[scenes.indexOf(s) + 1];
    if (s.levels && level < s.levels.length) return { label: 'Next level', go: () => s.pick(level) };
    return after ? { label: 'Next level', go: () => start(after, 0) } : null;
  };

  /* ---------- keys ---------- */
  const keys = game.keys || (many ? Object.fromEntries(scenes.slice(0, 9).map((s, i) => ['Digit' + (i + 1), s.id])) : {});
  function moveFocus(by) {
    const all = [...parts[open].querySelectorAll('button,a,select')].filter((b) => b.getClientRects().length && !b.disabled), i = all.indexOf(document.activeElement);
    all[(i + by + all.length) % all.length].focus();
  }
  core.onChange((what) => {
    if (what.startsWith('key:')) {
      const code = what.slice(4);
      if (code === 'Escape') { if (roots[open]) leave(); else if (open === 'intro' || open === 'best') show('home'); else if (open === 'pause') goOn(); else if (!open) show('pause'); }
      if (open && document.activeElement !== bStyle) { if (code === 'ArrowDown' || code === 'ArrowRight') moveFocus(1); if (code === 'ArrowUp' || code === 'ArrowLeft') moveFocus(-1); }
      // In a run these keys are too near to the ones that steer, so they wait for the pause screen, and R asks first
      const busy = going() && !open && !own;
      if (keys[code] && !busy) visit(core.getScene(keys[code]));
      if (code === 'KeyT' && !busy) core.cycleStyle();
      if (code === 'KeyP' && !busy) core.cyclePack();
      if (code === 'KeyR' && !open) { if (busy) { show('pause'); parts.pause.querySelector('#bRestart').focus(); } else core.current().reset(); }
    }
    if (what === 'scene') loading();
    ui();
  });
  // A call or another app: the game waits. So it does on a computer when the player clicks outside it: the keys go there now
  const wait = () => { if (!open && !core.isManual() && going()) show('pause'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) wait(); });
  addEventListener('blur', () => { if (!core.isTouch()) wait(); });
  // models that still load, or a device that cannot draw the game
  const help = document.getElementById('help');
  function loading() {
    if (!help) return;
    const problem = core.problem();
    help.hidden = !problem && core.isReady();
    if (!help.hidden) { help.textContent = problem || 'Loading…'; if (!problem) setTimeout(loading, 100); }
  }

  /* ---------- start ---------- */
  const want = core.query('mode') || core.query('scene');
  const direct = core.getScene(want) ? want : core.getScene(aliases[want]) ? aliases[want] : null;
  if (test) core.setManual(true);
  if (direct || test || !kept.back()) core.go(direct || game.start || scenes[0].id); else begun = true;
  if (direct && core.query('level') && core.current().levels) core.current().pick(core.query('level') - 1);
  show((direct || test) && core.query('home') === null ? '' : 'home');
  loading();
  core.start();
  if (!test) { kept.install(); installMusic(game); }

  // sliders for the scene's feel numbers: only with ?tune=1
  if (core.query('tune') !== null) import('./tune.js').then((m) => m.install());
  // test hook: only with ?test=1
  if (test) import('./test.js').then((m) => m.install(game));
}
