// Tiger Trail: a 3D board race. Pick 1 of 2 colour cards, move to the next space of that
// colour, meet the tigers of 9 regions and collect their cards. First to the sanctuary wins.
// Rules in step(); draw() only draws. Random numbers from core.rng(seed).
import * as core from '../platform/core.js';
import * as kit from '../platform/kit.js';
import { sound } from '../platform/sound.js';
import { camera, frame, place } from '../view3d.js';
import { makeTiles, buildWorld, COLORS, EVENTS, END, PATH_Y } from '../world.js';
import { REGIONS, SCIENCE, GENERAL } from '../tigers.js';
import { tigerBody, tigerLegs, plinth, pawn } from '../models.js';

const HOP = 12;          // steps per space when a piece moves
const AI_WAIT = 50;      // steps a rival waits before it plays a card
const TOAST = 150;       // steps a message stays (Space skips it)
const CATCH_UP = 8;      // last place, this many spaces behind the leader: 3 cards
const FULL_SET = 500, WIN = 500, PER_CARD = 100;

const PLAYERS = [
  { name: 'You', css: '#ff4d5e', ai: false },
  { name: 'Asha', css: '#3f8ff5', ai: true },
  { name: 'Kofi', css: '#f5f5f5', ai: true },
];

const tiles = makeTiles();
let W = null; // the 3D world, built on first draw (looks only)

// cards: { c: colour, n: 1 | 2 } or { tiger: true }
function makeDeck(r) {
  const d = [];
  for (let c = 0; c < COLORS.length; c++) { for (let i = 0; i < 6; i++) d.push({ c, n: 1 }); for (let i = 0; i < 3; i++) d.push({ c, n: 2 }); }
  for (let i = 0; i < 5; i++) d.push({ tiger: true });
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

// where a card takes a piece from tile `from`
export function dest(from, card) {
  if (card.tiger) { for (let k = from + 1; k < END; k++) if (tiles[k].type === 'tiger') return k; return END; }
  let seen = 0;
  for (let k = from + 1; k < END; k++) if (tiles[k].type === 'color' && tiles[k].color === card.c && ++seen === card.n) return k;
  return END;
}

function wrap(text, width, font) {
  core.ctx.font = font;
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (core.ctx.measureText(t).width > width && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

const CARD_W = 112, CARD_H = 150;
function cardRects(n) {
  const gap = 22, total = n * CARD_W + (n - 1) * gap, x0 = (core.VW - total) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (CARD_W + gap), y: core.VH - CARD_H - 34, w: CARD_W, h: CARD_H }));
}

export function makeTrail() {
  const s = {
    id: 'trail', tap: false, touch: {},
    title: (w) => w.trail || 'Tiger Trail',
    help: (w, touch) => (touch ? 'Tap a card to play it. Drag to turn the world.' : 'Left and Right choose a card, Space plays it. Drag or Q and E turn the world.')
      + ' Move to the next space of that colour. Land on tiger spaces to collect tiger cards. First to the sanctuary wins.',
    state: null,
    view: { x: 0, y: 0, z: 0, yaw: 0, off: 0.5, ready: false },
    clicks: [],
    drag: null,
    enter() { if (!s.state || s.state.over) s.reset(); },
    reset(seed = 1) {
      s.r = core.rng(seed);
      s.clicks = [];
      s.state = {
        seed, t: 0, turn: 0, phase: 'pick', hand: [], sel: 0, aiT: 0,
        players: PLAYERS.map(() => ({ tile: 0, cards: [], wait: 0 })),
        queue: [], hopT: 0, slide: false, toast: null, fact: null, factSeen: REGIONS.map(() => 0),
        deck: makeDeck(s.r), di: 0, over: null, score: 0, winner: -1, played: 0,
      };
      s.view.ready = false;
      s.startTurn();
    },
    draw1() {
      const st = s.state;
      if (st.di >= st.deck.length) { st.deck = makeDeck(s.r); st.di = 0; }
      return st.deck[st.di++];
    },
    startTurn() {
      const st = s.state, p = st.players[st.turn];
      if (p.wait > 0) {
        p.wait--;
        s.say(`${PLAYERS[st.turn].name} ${st.turn ? 'waits' : 'wait'} this turn.`, 'The weather holds you up.', 'next');
        return;
      }
      const lead = Math.max(...st.players.map((q) => q.tile)), last = Math.min(...st.players.map((q) => q.tile));
      const n = p.tile === last && lead - p.tile >= CATCH_UP ? 3 : 2;
      st.hand = [];
      for (let i = 0; i < n; i++) st.hand.push(s.draw1());
      st.sel = 0; st.phase = 'pick'; st.aiT = AI_WAIT;
    },
    // the card index that goes furthest (the bot and the help use it)
    bestCard() {
      const st = s.state, from = st.players[st.turn].tile;
      let bi = 0;
      st.hand.forEach((c, i) => { if (dest(from, c) > dest(from, st.hand[bi])) bi = i; });
      return bi;
    },
    play(i) {
      const st = s.state, p = st.players[st.turn], card = st.hand[i];
      const to = dest(p.tile, card);
      st.queue = [];
      for (let k = p.tile + 1; k <= to; k++) st.queue.push(k);
      st.hand = []; st.phase = 'move'; st.hopT = HOP; st.slide = false; st.played++;
      sound.play('pickup');
    },
    say(title, text, then, extra = {}) {
      const st = s.state;
      st.toast = { title, text, t: TOAST, then, ...extra };
      st.phase = 'toast';
    },
    land() {
      const st = s.state, p = st.players[st.turn], t = tiles[p.tile], who = PLAYERS[st.turn].name;
      if (t.type === 'end') {
        st.winner = st.turn;
        const me = st.players[0];
        st.score = me.cards.length * PER_CARD + (me.cards.length === REGIONS.length ? FULL_SET : 0) + (st.turn === 0 ? WIN : 0);
        st.over = st.turn === 0 ? 'won' : 'lost';
        st.phase = 'over';
        sound.play(st.over === 'won' ? 'win' : 'lose');
        return;
      }
      if (t.type === 'tiger') {
        const reg = REGIONS[t.region], fresh = !p.cards.includes(t.region);
        if (fresh) p.cards.push(t.region);
        if (st.turn === 0) {
          const line = reg.facts[st.factSeen[t.region] % reg.facts.length];
          st.factSeen[t.region]++;
          st.fact = { region: t.region, line, fresh };
          st.phase = 'fact';
          sound.play('pickup');
          return;
        }
        s.say(`${who} met the ${reg.tiger}!`, fresh ? `${who} gets its tiger card.` : 'A second visit.', 'next', { region: t.region });
        return;
      }
      if (t.type === 'event' && !st.slide) {
        const ev = EVENTS[t.event];
        if (ev.wait) { p.wait += ev.wait; s.say(ev.title, ev.text, 'next', { event: t.event }); sound.play('hurt'); return; }
        const to = Math.max(0, Math.min(END, p.tile + ev.go));
        st.queue = [];
        if (to > p.tile) for (let k = p.tile + 1; k <= to; k++) st.queue.push(k);
        else for (let k = p.tile - 1; k >= to; k--) st.queue.push(k);
        s.say(ev.title, ev.text, 'slide', { event: t.event });
        sound.play(ev.go > 0 ? 'jump' : 'hurt');
        return;
      }
      s.nextTurn();
    },
    nextTurn() {
      const st = s.state;
      st.turn = (st.turn + 1) % PLAYERS.length;
      s.startTurn();
    },
    step() {
      const st = s.state;
      const hit = (...ks) => ks.some((k) => core.PRESSED.has(k));
      const go = hit('Space', 'Enter', 'TAP', 'TA');
      st.t++;
      // camera turn: keys (looks only, kept outside the state)
      if (core.K.KeyQ) s.view.off -= 0.03;
      if (core.K.KeyE) s.view.off += 0.03;
      const click = s.clicks.shift();
      s.clicks.length = 0;
      if (st.over) { if (go || click) s.reset(st.seed); return; }
      if (st.phase === 'pick') {
        if (PLAYERS[st.turn].ai) {
          if (--st.aiT <= 0) s.play(Math.floor(s.r() * st.hand.length));
          return;
        }
        if (hit('ArrowLeft', 'KeyA')) { st.sel = (st.sel + st.hand.length - 1) % st.hand.length; sound.play('jump'); }
        if (hit('ArrowRight', 'KeyD')) { st.sel = (st.sel + 1) % st.hand.length; sound.play('jump'); }
        if (click) {
          const i = cardRects(st.hand.length).findIndex((r) => click[0] >= r.x && click[0] <= r.x + r.w && click[1] >= r.y && click[1] <= r.y + r.h);
          if (i >= 0) { s.play(i); return; }
        }
        if (go) s.play(st.sel);
        return;
      }
      if (st.phase === 'move') {
        if (--st.hopT > 0) return;
        const p = st.players[st.turn];
        p.tile = st.queue.shift();
        st.hopT = st.slide ? 6 : HOP;
        if (!st.slide) sound.play('jump');
        if (!st.queue.length) s.land();
        return;
      }
      if (st.phase === 'fact') {
        if (go || click) { st.fact = null; s.nextTurn(); }
        return;
      }
      if (st.phase === 'toast') {
        const T = st.toast;
        if (--T.t > 0 && !go && !click) return;
        st.toast = null;
        if (T.then === 'slide') { st.phase = 'move'; st.slide = true; st.hopT = 6; }
        else s.nextTurn();
      }
    },
    pointerDown(x, y) {
      s.clicks.push([x, y]);
      s.drag = { x };
    },
    pointerMove(x, y, e) {
      if (!s.drag || !(e.buttons & 1)) { s.drag = null; return; }
      s.view.off += (x - s.drag.x) * 0.008;
      if (Math.abs(x - s.drag.x) > 6) s.clicks.length = 0; // a drag is not a click
      s.drag.x = x;
    },
    draw(renderer) {
      if (!W) W = buildWorld(tiles);
      const st = s.state, P = core.pack;
      // where each piece stands (with the hop in between spaces)
      const piece = (i) => {
        const p = st.players[i];
        const [x, z] = W.pos[p.tile];
        let px = x, pz = z, py = PATH_Y + 0.28;
        if (st.phase === 'move' && st.turn === i && st.queue.length) {
          const [nx, nz] = W.pos[st.queue[0]], f = 1 - st.hopT / (st.slide ? 6 : HOP);
          px = x + (nx - x) * f; pz = z + (nz - z) * f; py += st.slide ? 0 : Math.sin(f * Math.PI) * 0.9;
        }
        const others = st.players.filter((q, j) => j !== i && q.tile === p.tile).length;
        const a = (i / PLAYERS.length) * Math.PI * 2;
        if (others) { px += Math.cos(a) * 0.55; pz += Math.sin(a) * 0.55; }
        return [px, py, pz];
      };
      // camera: follow the piece whose turn it is; look at a tiger when its card is shown
      const v = s.view;
      let focus = piece(st.turn);
      const tk = Math.min(END - 2, st.players[st.turn].tile);
      const dx = W.pos[tk + 2][0] - W.pos[tk][0], dz = W.pos[tk + 2][1] - W.pos[tk][1];
      let want = Math.atan2(-dx, -dz) + v.off;
      const reg = st.fact ? st.fact.region : st.toast && st.toast.region !== undefined ? st.toast.region : -1;
      if (reg >= 0) { const tp = tigerPos(reg, st.t); focus = [tp[0], tp[1], tp[2]]; }
      if (!v.ready) { v.x = focus[0]; v.y = focus[1]; v.z = focus[2]; v.yaw = want; v.ready = true; }
      v.x += (focus[0] - v.x) * 0.08; v.y += (focus[1] - v.y) * 0.08; v.z += (focus[2] - v.z) * 0.08;
      let dy = want - v.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.yaw += dy * 0.05;
      const cam = camera([v.x, v.y, v.z], v.yaw, 0.62, 15);

      const g = kit.begin(renderer);
      const sky = g.createLinearGradient(0, 0, 0, core.VH);
      sky.addColorStop(0, P.sky[0]); sky.addColorStop(0.55, P.sky[1]); sky.addColorStop(1, P.fogCss);
      g.fillStyle = sky; g.fillRect(0, 0, core.VW, core.VH);
      g.fillStyle = P.sun; g.beginPath(); g.arc(core.VW * 0.78, 70, 34, 0, 7); g.fill();
      const r = frame(cam, { fog: P.fog, near: 16, far: 46 });
      r.add(W.world); r.add(W.props); r.add(W.board);
      // tigers: living ones walk, lost ones are statues
      REGIONS.forEach((rg, i) => {
        const [x, y, z, yaw, swim] = tigerPos(i, st.t);
        const coat = rg.lost ? 'statue' : rg.id === 'amur' ? 'pale' : rg.id === 'sumatran' ? 'deep' : 'normal';
        const tf = place(x, y, z, yaw, rg.id === 'sumatran' ? 0.85 : 1);
        if (rg.lost) r.add(plinth(), place(x, y - 0.25, z));
        r.add(tigerBody(coat), tf);
        if (!swim) r.add(tigerLegs(st.t * 0.12, coat, rg.lost), tf);
        if (rg.id === 'bengal' || rg.id === 'amur') {
          // a cub follows its mother
          const [cx, cy, cz, cyaw, cswim] = tigerPos(i, st.t - 40);
          const ctf = place(cx, cy, cz, cyaw, 0.5);
          r.add(tigerBody(coat), ctf);
          if (!cswim) r.add(tigerLegs(st.t * 0.2, coat), ctf);
        }
      });
      PLAYERS.forEach((pl, i) => { const [x, y, z] = piece(i); r.add(pawn(pl.css), place(x, y, z, 0, 0.9)); });
      for (const f of W.flakes) r.dot(f[0] + Math.sin(st.t * 0.02 + f[2]) * 0.6, 9 - ((f[1] + st.t * 0.02) % 9), f[2], 0.9, '#ffffff');
      r.draw(g, renderer !== 'lowres');
      kit.end();
      hud(st, P);
    },
  };

  // where region i's tiger is at time t: a slow loop beside its tiger space
  function tigerPos(i, t) {
    const k = tiles.findIndex((tl) => tl.type === 'tiger' && tl.region === i);
    const [x0, z0] = W.pos[k], [x1, z1] = W.pos[Math.min(END, k + 1)];
    const nx = -(z1 - z0), nz = x1 - x0, nl = Math.hypot(nx, nz) || 1;
    const side = i % 2 ? 1 : -1;
    const cx = x0 + (nx / nl) * 4.6 * side, cz = z0 + (nz / nl) * 4.6 * side;
    if (REGIONS[i].lost) { const h = Math.max(0.2, W.heightAt(cx, cz)); return [cx, h + 0.25, cz, Math.atan2(-(z0 - cz), x0 - cx), false]; }
    const a = t * 0.004 + i;
    const x = cx + Math.cos(a) * 2.6, z = cz + Math.sin(a) * 1.8;
    const h = W.heightAt(x, z), swim = h < 0.05;
    const yaw = Math.atan2(-(Math.cos(a) * 1.8), -Math.sin(a) * 2.6);
    return [x, swim ? -0.62 : h, z, yaw, swim];
  }

  function hud(st, P) {
    const ctx = core.ctx, me = st.players[0], here = REGIONS[tiles[Math.min(END - 1, Math.max(1, me.tile))].region];
    // region panel
    ctx.fillStyle = 'rgba(10,20,34,0.55)'; ctx.fillRect(12, 12, 400, 78);
    kit.text(here.lost ? `${here.place.split(',')[0]} (lost tiger)` : here.place.split(',')[0], 24, 40, 20, P.title);
    kit.soft(here.climate, 24, 64, 15, 'rgba(255,255,255,0.92)', 'left');
    kit.soft(`Tiger cards: ${me.cards.length} of ${REGIONS.length}`, 24, 84, 15, '#ffd23f', 'left');
    // players and progress
    ctx.fillStyle = 'rgba(10,20,34,0.55)'; ctx.fillRect(core.VW - 232, 12, 220, 24 + PLAYERS.length * 26);
    PLAYERS.forEach((pl, i) => {
      const y = 34 + i * 26;
      ctx.fillStyle = pl.css; ctx.beginPath(); ctx.arc(core.VW - 214, y - 5, 8, 0, 7); ctx.fill();
      kit.soft((st.turn === i && !st.over ? '▶ ' : '') + pl.name, core.VW - 198, y, 15, '#fff', 'left');
      kit.bar(core.VW - 120, y - 13, 96, 12, st.players[i].tile / END, pl.css);
    });
    const touch = core.isTouch();
    if (st.phase === 'pick') {
      const ai = PLAYERS[st.turn].ai, rects = cardRects(st.hand.length);
      st.hand.forEach((c, i) => drawCard(ctx, c, rects[i], !ai && i === st.sel, ai));
      const msg = ai ? `${PLAYERS[st.turn].name} is choosing a card…`
        : (st.hand.length > 2 ? 'Catch-up luck: 3 cards! ' : '') + (touch ? 'Tap a card to play it.' : '← → choose, Space plays the card.');
      kit.soft(msg, core.VW / 2, core.VH - 12, 18);
    }
    if (st.phase === 'toast' && st.toast) {
      const T = st.toast;
      ctx.fillStyle = 'rgba(10,20,34,0.78)'; ctx.fillRect(core.VW / 2 - 300, 108, 600, 96);
      kit.text(T.title, core.VW / 2, 146, 28, '#ffd23f', 'center');
      kit.soft(T.text, core.VW / 2, 182, 16);
    }
    if (st.phase === 'fact' && st.fact) factCard(ctx, st);
    if (st.over) {
      const won = st.over === 'won';
      kit.card(won ? 'You reached the sanctuary!' : `${PLAYERS[st.winner].name} got there first`,
        [`Tiger cards: ${me.cards.length} of ${REGIONS.length}${me.cards.length === REGIONS.length ? ' (full set +500)' : ''}`, `Score ${st.score}`,
          GENERAL[st.played % GENERAL.length], touch ? 'Tap to play again' : 'Space to play again'], won ? '#ffd23f' : '#ff9f8a');
    }
  }

  function drawCard(ctx, c, r, on, small) {
    const y = r.y - (on ? 16 : 0);
    ctx.save();
    ctx.globalAlpha = small ? 0.85 : 1;
    ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = on ? '#ffd23f' : '#1a1030'; ctx.lineWidth = on ? 6 : 3;
    ctx.beginPath(); ctx.roundRect(r.x, y, r.w, r.h, 14); ctx.fill(); ctx.stroke();
    if (c.tiger) {
      ctx.fillStyle = '#ff8a1e'; ctx.beginPath(); ctx.roundRect(r.x + 10, y + 10, r.w - 20, r.h - 20, 10); ctx.fill();
      ctx.fillStyle = '#2a1f1a';
      for (let i = 0; i < 4; i++) ctx.fillRect(r.x + 22 + i * 20, y + 18, 7, r.h - 36);
      kit.text('Tiger!', r.x + r.w / 2, y + r.h / 2 + 8, 24, '#fff', 'center');
    } else {
      const col = COLORS[c.c].css;
      for (let i = 0; i < c.n; i++) {
        ctx.fillStyle = col; ctx.beginPath();
        ctx.roundRect(r.x + 18, y + (c.n === 1 ? r.h / 2 - 28 : 20 + i * 62), r.w - 36, 54, 10); ctx.fill();
      }
      ctx.fillStyle = '#1a1030'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(c.n === 2 ? `Double ${COLORS[c.c].name}` : COLORS[c.c].name, r.x + r.w / 2, y + r.h - 8);
    }
    ctx.restore();
  }

  function factCard(ctx, st) {
    const rg = REGIONS[st.fact.region], x = core.VW / 2 - 330, y = 96, w = 660, h = 340;
    ctx.fillStyle = 'rgba(255,250,240,0.96)'; ctx.strokeStyle = '#1a1030'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = rg.lost ? '#7d8086' : '#ff8a1e'; ctx.beginPath(); ctx.roundRect(x, y, w, 60, [18, 18, 0, 0]); ctx.fill();
    kit.text((st.fact.fresh ? 'New tiger card: ' : '') + rg.tiger, core.VW / 2, y + 42, 28, '#fff', 'center');
    let ty = y + 92;
    const line = (t, font, col) => {
      for (const l of wrap(t, w - 56, font)) { ctx.font = font; ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.fillText(l, x + 28, ty); ty += 24; }
      ty += 6;
    };
    line(rg.status, 'bold 18px system-ui, sans-serif', rg.lost ? '#a32020' : '#1a1030');
    line(`Home: ${rg.place}. ${rg.climate}`, '17px system-ui, sans-serif', '#2a3a4a');
    line(st.fact.line, 'italic 18px system-ui, sans-serif', '#1a1030');
    line(`${rg.group === 'sunda' ? 'Sunda island tiger' : 'Mainland tiger'}. ${SCIENCE[(st.factSeen[st.fact.region] + st.fact.region) % SCIENCE.length]}`, '15px system-ui, sans-serif', '#4a5a6a');
    ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillStyle = '#1a1030'; ctx.textAlign = 'center';
    ctx.fillText(core.isTouch() ? 'Tap to go on' : 'Space to go on', core.VW / 2, y + h - 16);
  }

  return s;
}
