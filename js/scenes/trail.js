// Tiger Trail: a board game on a real trail. You are a tiger. In each round you play a card and walk, or you leave the
// trail and find a sign. This file says what happens when. The rules of the board game are in js/trail/rules.js, how the
// tigers walk is in walks.js, the picture is in picture.js, and what lies on top of it in table.js.
import * as core from '../platform/core.js';
import * as hud from '../platform/hud.js';
import { makeRun } from '../platform/run.js';
import { ahead, follow, newCamera } from '../platform/3d/follow.js';
import * as R from '../trail/rules.js';
import * as W from '../trail/walks.js';
import * as table from '../trail/table.js';
import { SPOTS, findPlace, height } from '../trail/land.js';
import { MEET, QUESTIONS, SIGNS, SOURCES, ZONES } from '../trail/facts.js';
import { WATER } from '../trail/climate.js';
import { build, hidden, pose } from '../trail/picture.js';
import { summary } from '../trail/journal.js';

const SEC = core.FPS, DT = 1 / SEC;
const BACK = 0.4; // where the camera looks while your tiger walks back: 0 = at its space, 1 = at the tiger
const FOUND = 1.5; // m: so near you find a sign
const sum = (a) => a.reduce((x, y) => x + y, 0);
const pressed = (id, key) => core.PRESSED.has(`UI:${id}`) || core.PRESSED.has(`Digit${key}`);
const best = (g) => { const top = Math.max(...g.players.map((p) => p.score)); return g.players.filter((p) => p.score === top); };
const note = (st, text, seconds) => { st.note = { text, off: st.t + seconds * SEC }; };

// Points go up when the player sees why. The rules know them already
function gain(st, run, i, n, name = '') {
  const b = st.tigers[i], opt = { at: [b.x, b.y + 1.9, b.z], big: true };
  b.points += n;
  if (i) hud.gain(name, n, opt); else run.gain(name, n, opt);
}

/* ---------- a round ---------- */
function newRound(st) {
  const { g } = st, [p] = g.players, zone = R.zoneOf(p), sign = p.found[zone], at = SPOTS[p.tile], { goal } = st;
  Object.assign(st, { phase: 'choose', auto: false, to: null, note: null, rest: 0, sky: { zone, kind: R.weather(g, zone) } });
  if (!R.canTrack(g, p)) { st.goal = null; return; }
  // the next sign of this climate waits near your space
  const same = goal && goal.zone === zone && goal.sign === sign && Math.hypot(goal.x - at.x, goal.z - at.z) < 20;
  if (!same) st.goal = { ...findPlace(p.tile, (p.tile + sign) % 2 ? 1 : -1, p.tile), zone, sign, near: p.tile };
}
// A rival is still on its way when you play again: what waits for it at the end of that way counts now
function settle(st, run, i) {
  const b = st.tigers[i], { job } = b;
  if (!job) return;
  if (job.kind === 'walk' && job.special === 'tiger') { job.special = null; answered(st, run, i); }
  const sign = job.kind === 'sign' ? job : job.then;
  if (sign && !(sign.wait > 0)) gain(st, run, i, sign.points);
  job.then = null;
  b.sniff = false;
}
// all tigers act at the same time
function rivals(st, run) {
  const { g, tigers } = st, seek = [], go = [];
  for (const i of [1, 2]) {
    settle(st, run, i);
    const p = g.players[i], { style, lane } = W.CAST[i], c = R.rivalChoice(g, p, style, run.r);
    if (c.track) {
      const at = findPlace(p.tile, lane > 0 ? 1 : -1, p.tile + 3);
      W.signJob(tigers[i], at, R.track(g, p, run.r).points);
      seek.push(p.name);
    } else {
      const way = R.play(g, p, c.card, run.r);
      W.walkJob(tigers[i], i, way);
      go.push(`${p.name} walks ${way.to - way.from}.`);
    }
  }
  if (seek.length) go.push(seek.length > 1 ? `${seek.join(' and ')} look for signs.` : `${seek[0]} looks for a sign.`);
  st.news = [st.news, ...go].join(' ');
}
// What a new player must know now. When they know it, the line only says whose turn it is
function prompt(st, run) {
  const { kind } = st.sky, all = [
    ['card', 'Your turn. Tap a card: you walk to the next space of that colour', 'Your turn. Click a card: you walk to the next space of that colour'],
    kind === 'travel' ? ['more', `Good weather for walking: each card goes ${R.EXTRA} spaces more`] : ['sniff', 'Good weather for signs: a sign gives 2 points now'],
  ];
  const tip = all.find(([id, ...words]) => run.teach(id, ...words));
  st.tip = tip ? tip[0] : '';
  if (!tip) run.say('Your turn: play one card');
}
function choose(st, hand, run) {
  const { g, tigers: [me] } = st, [p] = g.players, i = [0, 1].find((k) => pressed(`c${k}`, k + 1));
  if (i !== undefined) {
    run.play('card');
    if (st.tip && st.tip !== 'sniff') run.did(st.tip);
    const way = R.play(g, p, i, run.r), n = way.to - way.from;
    Object.assign(st, { phase: 'resolve', goal: null, fresh: [i === 0, i === 1], news: `You walk ${n} space${n > 1 ? 's' : ''}.` });
    W.walkJob(me, 0, way);
    rivals(st, run);
    return;
  }
  // you can walk at any time in your turn. With no signs left here it is just a walk
  const go = pressed('track', 3) && st.goal, walk = hand.place || Math.hypot(hand.dir, hand.dirY) > 0.12;
  if (!go && !walk) { prompt(st, run); return; }
  if (go && st.tip === 'sniff') run.did('sniff');
  st.phase = 'track'; me.job = null;
  if (hand.place) st.to = [hand.place[0], hand.place[2]];
  run.play('chuff', 0.12);
}
function backToTrail(st) {
  Object.assign(st, { phase: 'choose', auto: false, to: null });
  W.homeJob(st.tigers[0]);
}
function track(st, hand, run) {
  const { goal, tigers: [me] } = st, far = Math.hypot(hand.dir, hand.dirY);
  if (pressed('back', 2)) { backToTrail(st); return; }
  if (pressed('auto', 1) && goal) Object.assign(st, { auto: true, to: null });
  if (hand.place) Object.assign(st, { auto: false, to: [hand.place[0], hand.place[2]] });
  st.steer = far > 0.12;
  if (st.steer) {
    const { ShiftLeft, ShiftRight } = core.K;
    Object.assign(st, { auto: false, to: null });
    W.go(me, ahead(st.cam, hand), far < 0.75 ? W.WALK * far / 0.75 : ShiftLeft || ShiftRight ? W.RUN : W.TROT);
  } else if (st.auto) W.run(me, goal.x, goal.z);
  else if (st.to) { if (W.run(me, ...st.to)) st.to = null; } else W.stand(me);
  if (!goal) { run.say('A free walk. Go back to the trail to play a card'); return; }
  run.teach('scent', 'Follow the gold scent: move your left thumb, or tap the ground', 'Follow the gold scent: arrow keys or WASD, Shift runs. Or click the ground');
  if (W.farFrom(me, goal.x, goal.z) < FOUND) find(st, run);
}
function find(st, run) {
  const { g, goal: { zone, sign }, tigers: [me] } = st, { points } = R.track(g, g.players[0], run.r);
  Object.assign(st, { phase: 'resolve', goal: null, auto: false, to: null, steer: false, fresh: [true, true], news: 'You found a sign.', fact: { zone, sign, points, at: st.t + 1.1 * SEC } });
  Object.assign(me, { sniff: true, job: { kind: 'read', t: 0 } });
  run.did('scent'); run.play('found');
  gain(st, run, 0, points);
  rivals(st, run);
}
function arrive(st, run, i) {
  const b = st.tigers[i], { to, special } = b.job, p = st.g.players[i];
  b.job = b.job.then || null;
  if (special === 'end') { run.play('chuff', i ? 0.12 : 0.35); if (i) note(st, `${p.name} is home!`, 4.5); }
  if (special !== 'tiger') return;
  if (!i) { ask(st, run, R.TILES[to].zone); return; }
  answered(st, run, i);
}
function answered(st, run, i) {
  const ok = run.r() < R.RIVAL_RIGHT;
  R.answer(st.g.players[i], ok);
  if (ok) gain(st, run, i, R.ANSWER);
}
// Your cards come back when your tiger is (almost) there. The rivals still walk. Only the last round waits for all
function ready(st) {
  const { g, card, fact, tigers } = st, [{ job }] = tigers;
  if (card || fact) return false;
  if (g.players.some((p) => p.tile === R.N - 1)) return !tigers.some((b) => b.job);
  return !job || job.kind === 'home' || (job.kind === 'walk' && !job.special && W.nearEnd(tigers[0], 0));
}
function endRound(st, run) {
  const { g, tigers } = st, [p] = g.players;
  R.endRound(g);
  if (!g.done) { newRound(st); return; }
  st.phase = 'over';
  g.players.forEach((q, i) => { const n = R.HOME[q.place - 1]; if (i) tigers[i].points = q.score; else gain(st, run, 0, n, 'Home'); });
  if (best(g).includes(p)) run.win(); else run.lose('', 0);
}

/* ---------- cards with words: a question, and a sign that you found ---------- */
const question = ({ zone, i }) => QUESTIONS[zone][i];
const quiz = (st, card) => ({ live: true, low: true, tag: `Climate question: +${R.ANSWER} points`, title: question(st.quiz).q, ...card });
const answers = (st, mark = () => '') => question(st.quiz).a.map((label, k) => ({ id: `a${k}`, label, mark: mark(k) }));
function ask(st, run, zone) {
  const left = QUESTIONS[zone].map((_, i) => i).filter((i) => !st.asked.includes(zone * 10 + i)), i = left.length ? left[Math.floor(run.r() * left.length)] : 0;
  st.asked.push(zone * 10 + i);
  st.quiz = { zone, i };
  run.ask(quiz(st, { picks: answers(st) }));
}
function picked(st, id, run) {
  if (id === 'go') { st.quiz = null; return; }
  if (id === 'read') { st.fact = null; st.tigers[0].sniff = false; W.homeJob(st.tigers[0]); return; }
  const { ok, why } = question(st.quiz), pick = Number(id.slice(1)), right = pick === ok;
  R.answer(st.g.players[0], right);
  run.play(right ? 'right' : 'wrong');
  if (right) gain(st, run, 0, R.ANSWER);
  const mark = (k) => (k === ok ? 'right' : k === pick ? 'wrong' : '');
  run.ask(quiz(st, { picks: answers(st, mark), why: `${right ? 'Yes.' : 'Not this time.'} ${why}`, main: { id: 'go', label: 'Go on' } }));
}
function tell(st, run) {
  const { zone, sign, points } = st.fact, { title, text, src } = SIGNS[zone][sign];
  run.ask({
    live: true, low: true, tag: `Sign ${sign + 1} of 3 in the ${ZONES[zone].name}: +${points}`, title, text, note: `Source: ${SOURCES[src].name}`,
    main: { id: 'read', label: 'Back to the trail' },
  });
}

/* ---------- where the camera looks ---------- */
function look(st, hand) {
  const { g, cam, goal, tigers: [me] } = st, s = SPOTS[g.players[0].tile], at = [me.x, me.y + 0.9, me.z];
  if (st.phase === 'choose') { // the trail in front of you
    // and also when it still walks back to it from a sign: you choose with the board in front of you
    const x = s.x + (me.x - s.x) * BACK, z = s.z + (me.z - s.z) * BACK, off = Math.hypot(me.x - s.x, me.z - s.z);
    follow(cam, { at: [x + Math.cos(s.dir) * 4.5, me.y + 0.9, z - Math.sin(s.dir) * 4.5], yaw: s.dir + 0.12, high: 0.24 + off * 0.012, far: 11.5 + off * 0.7 }, hand);
  } else if (st.over || st.card || st.fact) { // the face of your tiger, while you read
    follow(cam, { at, yaw: me.heading + (st.over ? 0.12 : 0.75) - Math.PI, high: 0.19, far: 5, turn: 1.6 }, hand);
  } else { // behind you. When you stand, it shows where the scent goes
    const wait = st.phase === 'track' && me.speed < 0.2, yaw = !wait ? me.heading + (st.steer ? 0 : 0.25) : goal ? Math.atan2(-(goal.z - me.z), goal.x - me.x) + 0.15 : cam.yaw;
    follow(cam, { at, yaw, high: 0.27, far: 7.2 }, hand);
  }
}

export function makeScene() {
  return makeRun({
    id: 'trail', view: '3d', film: false, lives: 1, ready: false, touch: { stick: true, look: true }, land: height,
    title: () => 'Tiger Trail',
    help: () => 'Play a card to walk to the next space of that colour.\nOr leave the trail and find a sign of tiger life.\nRead the weather. It tells you which is better today.',
    aim: () => 'Win: have the most points when the first tiger gets home.',
    how: (w, touch) => [
      [touch ? 'Each turn, tap a card' : 'Each turn, click a card', 'Walk to the next space of that colour'],
      ['Or find a sign', `${touch ? 'Your thumb walks' : 'Arrow keys walk'}: 1 or 2 points`],
      ['Stop on a paw', `Answer a question right: ${R.ANSWER} points`],
      ['Get home first', `${R.HOME[0]} points. Second gets ${R.HOME[1]}, third gets ${R.HOME[2]}`],
    ],
    wonText: (st) => (best(st.g).length > 1 ? 'A shared win!' : 'You win!'),
    lostText: (st) => `${best(st.g)[0].name} wins this time`,
    goals: [
      { name: 'Win', is: (st) => st.over === 'won' },
      { name: (st) => `Find 6 signs (you found ${sum(st.g.players[0].found)})`, is: (st) => sum(st.g.players[0].found) >= 6 },
      { name: (st) => `Answer 2 questions right (you had ${st.g.players[0].right})`, is: (st) => st.g.players[0].right >= 2 },
    ],
    badges: [
      { id: 'first', name: 'First one home', how: 'Be the first tiger at the gate', is: (st) => st.g.players[0].place === 1 && st.g.players.filter((p) => p.place === 1).length === 1 },
      { id: 'four', name: 'Four climates', how: 'Find a sign in each climate in one game', is: (st) => st.g.players[0].found.every((n) => n > 0) },
      { id: 'nose', name: 'A very good nose', how: 'Find 9 signs in one game', is: (st) => sum(st.g.players[0].found) >= 9 },
      { id: 'wise', name: 'Climate expert', how: 'Answer 3 questions right, and none wrong', is: (st) => st.g.players[0].right >= 3 && st.g.players[0].right === st.g.players[0].asked },
    ],
    start(r) {
      const g = R.newGame(W.CAST.map((c) => c.name), r), tigers = W.CAST.map((_, i) => W.newTiger(i)), [me] = tigers, { dir } = SPOTS[0];
      const st = {
        g, tigers, wild: W.newWild(), cam: newCamera([me.x + Math.cos(dir) * 4.5, me.y + 0.9, me.z - Math.sin(dir) * 4.5], dir, { high: 0.24, far: 11.5 }),
        goal: null, steer: false, news: '', tip: '', fresh: [false, false], asked: [], quiz: null, fact: null, seen: -1, water: 0,
      };
      newRound(st);
      st.water = WATER[st.sky.zone][st.sky.kind];
      return st;
    },
    rules(st, hand, run) {
      const { g, tigers, sky: { zone, kind } } = st, [me] = tigers, [p] = g.players;
      st.water += (WATER[zone][kind] - st.water) * (1 - Math.exp(-0.9 * DT));
      W.flood(st.water);
      if (st.seen !== zone) { st.seen = zone; run.banner(ZONES[zone].name, `${ZONES[zone].climate}. Home of the ${ZONES[zone].tiger}.`); }
      if (core.PRESSED.has('UI:why')) note(st, ZONES[zone][kind].why, 5);
      if (st.phase === 'choose') choose(st, hand, run);
      if (st.phase === 'track') track(st, hand, run);
      tigers.forEach((b, i) => {
        if (!i && st.phase === 'track') return;
        const said = b.job ? W.work(b, i, g.players[i].tile) : W.stand(b);
        if (said === 'sign') gain(st, run, i, b.job.points);
        if (said === 'there') arrive(st, run, i);
      });
      W.roam(st.wild, me, (i) => { note(st, MEET[i], 6); run.play('chuff', 0.25); });
      if (st.fact && !st.card && st.t >= st.fact.at) tell(st, run);
      if (st.phase === 'resolve') {
        run.say(p.tile === R.N - 1 ? 'You run for home!' : st.news || '');
        st.rest = ready(st) ? st.rest + 1 : 0;
        if (st.rest > 0.2 * SEC) endRound(st, run);
      }
      const goes = g.players.map((q) => q.tile / (R.N - 1));
      tigers.forEach((b, i) => { b.way = (b.way || 0) + (goes[i] - (b.way || 0)) * 0.02; });
      st.way = me.way;
      look(st, hand);
    },
    picked,
    after(st, hand) {
      for (const b of st.tigers) W.stand(b);
      W.roam(st.wild, null);
      look(st, hand);
    },
    moves: (st) => [...[...st.tigers, ...st.wild].map((b) => [b, 'x', 'y', 'z', 'heading']), [st.cam, 'x', 'y', 'z', 'yaw', 'high', 'far'], [st, 'water']],
    summary,
    build,
    pose,
    mount: table.mount,
    show() { table.show(this, hidden); },
  });
}
