// Page shell: boots a game from its manifest. Builds the scene buttons, Menu, Style, Pack,
// Sound and Restart buttons, the help line and the keys, then starts the loop.
// From crab-adventures-site js/main.js, with the game list taken out.
//
// Manifest (the game's js/game.js):
//   { id, title, scenes: [scene, ...], start?: 'id', keys?: {Digit1: 'id', ...},
//     aliases?: {testName: 'id'}, packs?: {name: {label, words, ...colours}}, style?: 'cartoon',
//     helpKeys?: 'extra key help', showFps?: false }
import * as core from './core.js';
import { STYLES } from './styles.js';
import { sound } from './sound.js';

const $ = (id) => document.getElementById(id);

export function boot(game) {
  core.configure({ id: game.id, packs: game.packs || core.config.packs, style: game.style, showFps: !!game.showFps });
  const scenes = game.scenes;
  scenes.forEach(core.register);
  sound.on = core.store.get('sound', true);

  // one button per scene
  const nav = $('scenes'), btn = {};
  for (const s of scenes) {
    const b = document.createElement('button');
    b.type = 'button'; b.onclick = () => core.go(s.id);
    nav.appendChild(b); btn[s.id] = b;
  }
  if (scenes.length < 2) nav.hidden = true;

  const bStyle = $('bStyle'), bPack = $('bPack'), bSound = $('bSound'), bMenu = $('bMenu');
  for (const [k, v] of Object.entries(STYLES)) { const o = document.createElement('option'); o.value = k; o.textContent = v.label; bStyle.appendChild(o); }
  bStyle.onchange = () => { core.setStyle(bStyle.value); menu(false); };
  if (Object.keys(core.config.packs).length < 2) bPack.hidden = true;
  bPack.onclick = () => core.cyclePack();
  bSound.onclick = () => { sound.on = !sound.on; core.store.set('sound', sound.on); ui(); };
  $('bRestart').onclick = () => core.current().reset();
  const bGuides = $('bGuides'); if (bGuides && game.guides === false) bGuides.hidden = true;

  function menu(open) {
    document.body.classList.toggle('menu', open);
    bMenu.setAttribute('aria-expanded', open);
    bMenu.textContent = open ? 'Close' : 'Menu';
  }
  bMenu.onclick = () => menu(!document.body.classList.contains('menu'));
  document.querySelectorAll('header .btns').forEach((n) => n.addEventListener('click', (e) => { if (e.target.closest('button')) menu(false); }));

  const manyPacks = Object.keys(core.config.packs).length > 1;
  const keyHelp = ' Keys: ' + [game.helpKeys, scenes.length > 1 ? 'number keys switch game' : '', 'T style', manyPacks ? 'P pack' : '', 'R restart']
    .filter(Boolean).join(', ') + '.';
  function ui() {
    const w = core.pack.words || {}, cur = core.current();
    for (const s of scenes) { btn[s.id].textContent = s.title(w); btn[s.id].setAttribute('aria-pressed', cur === s); }
    bStyle.value = core.style;
    bPack.textContent = 'Pack: ' + core.pack.label;
    bSound.textContent = 'Sound: ' + (sound.on ? 'on' : 'off');
    if (!cur) return;
    // touch controls the scene asks for
    const t = cur.touch || {};
    document.body.className = document.body.className.replace(/\bt-\S+/g, '').trim();
    if (t.pad) document.body.classList.add('t-pad');
    for (const b of t.buttons || []) document.body.classList.add('t-' + b);
    $('title').textContent = scenes.length > 1 ? game.title + ': ' + cur.title(w) : game.title;
    $('help').textContent = cur.help(w, core.isTouch()) + (core.isTouch() ? '' : keyHelp);
  }

  const keys = game.keys || Object.fromEntries(scenes.slice(0, 9).map((s, i) => ['Digit' + (i + 1), s.id]));
  core.onChange((what) => {
    if (what.startsWith('key:')) {
      const code = what.slice(4);
      if (keys[code]) core.go(keys[code]);
      if (code === 'KeyT') core.cycleStyle();
      if (code === 'KeyP') core.cyclePack();
      if (code === 'KeyR') core.current().reset();
    }
    ui();
  });

  const aliases = game.aliases || {};
  const want = core.query('mode') || core.query('scene');
  const startId = core.getScene(want) ? want : core.getScene(aliases[want]) ? aliases[want] : game.start || scenes[0].id;
  core.go(startId);
  ui();
  core.start();

  // test hook: only with ?test=1
  if (core.query('test') !== null) import('./test.js').then((m) => m.install(game));
}
