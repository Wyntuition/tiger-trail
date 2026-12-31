// A run: what almost every game of ours had to write again. Points with a name, a multiplier, lives, safe time after a
// hit, a hit that stands still for a moment, prompts, levels, stars, and an end that the player cannot skip by accident.
// From the Nightswell boards (board.js): 15 small games were made with it.
//
//   export const makeScene = () => makeRun({
//     id, title, help, view, touch, feel, music,   // as in every scene
//     lives: 3,                                    // 1 = no hearts on the screen
//     levels: [{ id: 'one', name: 'First hills', seed: 4 }],               // see levels.js; may be left out
//     skills: true,                                // the player chooses Easy (2 more lives), Normal or Hard (half as many points again)
//     goals: [{ name: 'Reach the end', is: (st) => st.over === 'won' }],   // one star each
//     badges: [{ id: 'calm', name: 'Not a scratch', how: 'Win with no hit', is: (st) => ... }],   // to collect, see who.js
//     start(random, level, i, skill) { return { x: 0 }; },   // the state of a new run. skill: 0 easy, 1 normal, 2 hard
//     rules(st, hand, run) { ... },                // one step. hand: see hand.js
//     picked(st, id, run) { ... },                 // the answer to run.ask()
//     moves: (st) => [st.hero, [st, 'x', 'speed', 60]],   // what moves: its x, y and z, or the numbers that you name. A screen shows
//                                                  // more pictures than the rules make steps, so draw() gets them (and st.t)
//                                                  // between the last two steps. Leave it out, and the game is jerky at 75 or 144.
//                                                  // 60 = more than this in one step is no way, but a jump to another place
//     draw() { ... }                               // or build and pose, or mount and show
//     race: (st) => [{ way: 0.4, colour: '#f66' }],                       // rivals, as dots on the bar that shows st.way
//     summary: (st) => el('table', ...),           // more for the result: who was where, what the player found
//     ready: false                                 // a game where nothing runs away: no "Ready?" after a pause, and points are shown at
//                                                  // their place (at). Where things run, there is one short line under the score
//   });
//
// run.gain('Ring', 10, { at, big })    points times the multiplier, with a line on the screen. big = the player did something great.
//                                      Few words: one line at a time, and a big one goes before a small one
// run.more()  run.calm()               multiplier up, or back to 1
// run.hurt('You hit a rock')           costs a life, or nothing just after another hit. True when it was a hit.
//                                      { cost: 0 } = something else pays for this one: a shield, the coins that you carry
// run.heal()                           gives a life back, never more than at the start. True when one was missing
// run.mark('the bridge')               a player who loses after this can go on from here, for a part of the score
// run.win()  run.lose('Too slow')      the end. wonText and lostText (words, or a function of st) are the title of the result.
//                                      run.lose(why, 0) = no shake: a game where nobody falls or crashes
// run.teach('jump', 'Tap to jump', 'Space: jump')   a prompt, until the player did it twice: run.did('jump'). It comes three times at most.
//                                      True when it is shown, so that the next move can wait: one thing at a time
//                                      A fourth text is for a player who uses the mouse: 'Click to jump'
// run.say('Catch the next ring!')      a prompt for this step, each time it is needed
// run.ask({ title, text, picks: [{ id, label }] })  a card with choices: a quiz, a shop, a talk. The game waits, or goes on
//                                      behind the card with  live: true.  Keys 1, 2, 3 choose too. See ask() in hud.js for more
// run.ease(30, 45)                     30 at first, nearer to 45 each time the player goes on after a loss, 45 from the third time
// run.freeze(6)  run.slow(40)          a hard hit stands still; a great moment runs at half speed
// run.r()                              a random number, 0..1, that belongs to the state
// run.burst, run.shake, run.flash, run.buzz, run.banner, run.play     see fx.js, hud.js, sound.js. While the run goes on, a burst
//                                      has 16 sparks at most and a shake is smaller; at the end they are as you say
import * as core from './core.js';
import * as scores from './scores.js';
import * as hud from './hud.js';
import * as fx from './fx.js';
import * as levels from './levels.js';
import * as who from './who.js';
import { hand, keep } from './hand.js';
import { sound } from './sound.js';

const SAFE = 75, LEARNED = 2, READY = 45, SETTLE = 12; // steps after a hit, times that a move was done, steps after a pause, steps after a card opens
const TIMES = 3, AWAY = 120; // a prompt comes so many times, also when nobody does what it says, and it was away for so many steps
const PRICE = 0.8, HELP = 3; // after a loss: what is left of the score, and how many times until it is as easy as run.ease() says
const copy = (st) => JSON.parse(JSON.stringify(st));
// While a run goes on, sparks are few and soon gone: they say "it worked" and must not hide what comes next. At the end they fill the screen
const few = (opt) => { const { n = 14, life = 1 } = opt; return { ...opt, n: n > 8 ? Math.min(16, 8 + (n - 8) * 0.3) : n, life: life * 0.7 }; };

export function makeRun(def) {
  const s = {
    view: '2d', lives: 3, most: 9, hand: true, hud: true, goals: [], badges: [], ...def,
    level: 0, state: null, result: null,
    saved: null, // run.mark(): { name, state }
    enter() { if (!s.state || s.state.over) s.reset(); },
    // Real play: a new course for each run, and the same course again in a level with a seed. A test gives the seed.
    reset(seed = core.isManual() ? 1 : 1 + Math.floor(Math.random() * 1e6)) {
      const row = (s.levels && s.levels[s.level]) || {}, r = core.rng((row.seed || seed) * 7919 + 13), skill = levels.skillOf(s);
      const full = s.lives + (skill === 0 && s.lives > 1 ? 2 : 0);
      s.result = s.saved = null; before = [];
      hud.clear(); fx.clear();
      s.state = {
        t: 0, score: 0, lives: full, full, hits: 0, goes: 0, mult: 1, safe: 0, stop: 0, slow: 0, over: null, why: '', end: 0, way: null, card: null,
        level: s.level, skill, dice: 1 + Math.floor(r() * 2e9), ...def.start(r, row, s.level, skill),
      };
      if (s.levels) hud.banner(row.name, `Level ${s.level + 1}`);
    },
    pick(level) { s.level = Math.max(0, Math.min(levels.count(s) - 1, level)); s.reset(); },
    // after a pause: a moment to put the finger back
    resume() {
      if (!s.hand || s.ready === false || !s.state || s.state.over || core.isManual()) return;
      s.state.stop = Math.max(s.state.stop, READY);
      hud.banner('Ready?');
    },
    // after a loss: go on from the last mark
    goOn() {
      const { hits, goes } = s.state, { name, state } = s.saved;
      hud.clear(); fx.clear();
      s.result = null; before = [];
      s.state = { ...copy(state), hits, goes: goes + 1, lives: state.full, safe: SAFE, mult: 1, score: Math.round(state.score * PRICE) };
      hud.banner(name[0].toUpperCase() + name.slice(1), 'Go on from here');
    },
    step() {
      const st = s.state;
      half = 0;
      if (st.stop > 0) { note(); st.stop--; keep(); return; }
      if (st.slow > 0) { half = st.slow % 2 + 1; if (st.slow-- % 2) { keep(); return; } } // half 1: the first of the two steps, 2: the second
      note();
      st.t++;
      if (st.over) { after(st); return; }
      if (st.card) {
        const { live } = st.card, id = chosen(st.card);
        if (id) { st.card = null; s.picked(st, id, run); }
        if (!live) return;
      }
      if (st.safe > 0) st.safe--;
      hud.say('');
      s.rules(st, hand, run);
    },
  };
  // the answer to a card: a press on its button, or the keys 1, 2, 3. A player who still taps to play must not answer by accident
  function chosen({ picks = [], main, at }) {
    if (s.state.t - at < SETTLE) return '';
    const open = [...(picks.some((o) => o.mark) ? [] : picks), ...(main ? [main] : [])];
    return (open.find((o) => core.PRESSED.has('UI:' + o.id)) || open.find((_, i) => core.PRESSED.has('Digit' + (i + 1))) || {}).id;
  }
  // What draw() (or pose, or show) sees: the things of `moves` between the last two steps. The rules never see these places.
  let before = [], half = 0; // [thing, name, number before the last step, what is too far]
  function note() {
    if (!s.moves) return;
    before = [[s.state, 't', s.state.t, 2]];
    for (const o of s.moves(s.state)) {
      const [thing, ...names] = Array.isArray(o) ? o : [o, 'x', 'y', 'z'], far = typeof names.at(-1) === 'number' ? names.pop() : Infinity;
      for (const name of names) if (typeof thing[name] === 'number') before.push([thing, name, thing[name], far]);
    }
  }
  function between(draw) {
    const k = core.isManual() ? 1 : half ? (half - 1 + core.part) / 2 : core.part, now = k < 1 ? before.map(([o, name]) => o[name]) : [];
    now.forEach((v, i) => { const [o, name, was, far] = before[i]; if (Math.abs(v - was) <= far) o[name] = was + (v - was) * k; });
    s.shown = s.state && s.state.t; // the moment that the picture shows, for the tests
    try { return draw(); } finally { now.forEach((v, i) => { before[i][0][before[i][1]] = v; }); }
  }
  if (def.moves) for (const name of ['draw', 'pose', 'show']) if (def[name]) s[name] = (...a) => between(() => def[name].apply(s, a));

  function after(st) {
    st.end++;
    const ready = st.end > hud.WAIT + hud.READ, key = core.PRESSED.has('Enter') || core.PRESSED.has('Space');
    const next = st.over === 'won' && hud.hooks.next(s), main = next ? 'next' : st.over === 'lost' && s.saved ? 'goon' : 'again';
    const press = !ready ? '' : key ? main : ['next', 'goon', 'again'].find((id) => core.PRESSED.has('UI:' + id));
    if (press === 'again') s.reset();
    else if (press === 'next' && next) next.go();
    else if (press === 'goon' && s.saved) s.goOn();
    else if (def.after) def.after(st, hand, run);
  }
  function finish(how, why) {
    const st = s.state, board = levels.boardOf(s), best = scores.best(board);
    if (st.over) return;
    st.over = how; st.why = why; st.end = 0;
    st.score = Math.round(st.score * (how === 'won' && st.skill === 2 ? 1.5 : 1));
    const stars = s.goals.map((g) => !!g.is(st));
    const place = scores.add(board, st.score), earned = who.count(s.badges.filter((b) => b.is(st)).map((b) => b.id));
    s.result = {
      stars, fresh: levels.save(s, s.level, how === 'won', stars), // the stars, and which ones are new
      best: Math.max(best, st.score), record: st.score > best && best > 0, place,
      badges: s.badges.filter((b) => earned.includes(b.id)), // the new ones
    };
    sound.play(how === 'won' ? 'win' : 'lose');
  }

  let known = null;
  const did = () => (known ??= core.store.get('did', {})); // the moves that this player knows
  const seen = {}; // the prompts that this player saw since the page is open: { times, at }
  const placed = (opt) => (hud.waits(s) ? opt : { ...opt, at: null }); // where things run, no words in the way of the player
  const run = {
    r() { const st = s.state; st.dice = (st.dice * 16807) % 2147483647; return (st.dice - 1) / 2147483646; },
    gain(name, points = 0, opt = {}) {
      const st = s.state, n = Math.round(points * st.mult);
      st.score += n;
      if (!opt.quiet) hud.gain(name, n, placed(opt));
      return n;
    },
    more(n = 1) { s.state.mult = Math.min(s.most, s.state.mult + n); },
    calm() { s.state.mult = 1; },
    hurt(why, { safe = SAFE, cost = 1, ...opt } = {}) {
      const st = s.state;
      if (st.safe > 0 || st.over) return false;
      st.lives -= cost; st.hits++; st.why = why; st.safe = safe; st.mult = 1; run.freeze(5);
      run.shake(2.5); fx.flash('#ff3b4e', 0.22); fx.buzz(st.lives > 0 ? 90 : [90, 50, 220]);
      sound.play('hurt');
      if (st.lives > 0) hud.gain(why, 0, placed({ bad: true, ...opt })); else finish('lost', why);
      return true;
    },
    heal(name = 'A life back', opt = {}) {
      const st = s.state;
      if (st.lives >= st.full) return false;
      st.lives++;
      hud.gain(name, 0, placed({ big: true, ...opt }));
      return true;
    },
    mark(name) { s.saved = { name, state: copy(s.state) }; },
    win(why = '') { finish('won', why); },
    lose(why = '', shake = 1.5) { finish('lost', why); fx.shake(shake); },
    teach(id, finger, keys = finger, mouse = keys) {
      if ((did()[id] || 0) >= LEARNED) return false;
      const o = seen[id] ??= { times: 0, at: -AWAY }, now = core.steps;
      if (now >= o.at + AWAY) o.times++;
      o.at = now;
      if (o.times > TIMES && !hud.waits(s)) return false;
      hud.say(core.isTouch() ? finger : hand.mouse ? mouse : keys);
      return true;
    },
    did(id) {
      const d = did();
      if ((d[id] || 0) >= LEARNED) return;
      d[id] = (d[id] || 0) + 1;
      core.store.set('did', d);
    },
    say: hud.say,
    ask(card) { s.state.card = { ...card, at: s.state.t }; },
    ease: (now, easy) => now + (easy - now) * Math.min(1, s.state.goes / HELP),
    // on the beat of the music (beat.js) the run never waits
    freeze(n) { if (!s.beat) s.state.stop = Math.max(s.state.stop, n); },
    slow(n) { if (!s.beat) s.state.slow = Math.max(s.state.slow, n + n % 2); },
    burst(at, opt = {}) { fx.burst(at, s.state.over ? opt : few(opt)); },
    shake(v = 1) { fx.shake(s.state.over ? v : v * 0.6); },
    flash: fx.flash, buzz: fx.buzz, banner: hud.banner, play: sound.play,
  };
  s.run = run;
  return s;
}
