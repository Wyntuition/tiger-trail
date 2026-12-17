// Starter scene: a one-button side scroller. Jump over rocks, pick up coins, reach the flag.
// Replace it with your game. It shows the scene rules the QA bots need:
// rules in step(), state.over = null | 'won' | 'lost', state.score, seeded random.
import * as core from '../platform/core.js';
import * as kit from '../platform/kit.js';
import { sound } from '../platform/sound.js';

const GROUND = 440, GRAV = 0.9, JUMP = -15.5, SPEED = 6, GOAL = 6000;

export function makePlay() {
  const s = {
    id: 'play', tap: true, touch: { buttons: ['TA'] },
    title: (w) => w.play || 'Play',
    help: (w, touch) => (touch ? 'Tap to jump.' : 'Space or Up to jump.') + ` Jump the ${w.rock || 'rocks'}, grab the ${w.coin || 'coins'}, reach the flag.`,
    state: null,
    enter() { if (!s.state || s.state.over) s.reset(); },
    reset(seed = 1) {
      const r = core.rng(seed), rocks = [], coins = [];
      for (let x = 900; x < GOAL - 300; x += 380 + Math.floor(r() * 320)) {
        rocks.push({ x, w: 34 + Math.floor(r() * 30), h: 34 + Math.floor(r() * 26) });
        if (r() < 0.6) coins.push({ x: x + 190, y: GROUND - 110 - Math.floor(r() * 60), got: false });
      }
      s.state = { x: 0, y: GROUND, vy: 0, onGround: true, hearts: 3, hurtT: 0, score: 0, rocks, coins, over: null, t: 0 };
    },
    step() {
      const st = s.state;
      if (st.over) { if (core.PRESSED.has('Space') || core.PRESSED.has('TAP') || core.PRESSED.has('Enter')) s.reset(); return; }
      st.t++;
      const jump = ['Space', 'ArrowUp', 'KeyW', 'TAP', 'TA'].some((k) => core.PRESSED.has(k));
      if (jump && st.onGround) { st.vy = JUMP; st.onGround = false; sound.play('jump'); }
      st.vy += GRAV; st.y += st.vy;
      if (st.y >= GROUND) { st.y = GROUND; st.vy = 0; st.onGround = true; }
      st.x += SPEED;
      if (st.hurtT > 0) st.hurtT--;
      const px = st.x + 160; // hero's screen x is 160
      for (const r of st.rocks) {
        if (st.hurtT === 0 && px + 18 > r.x && px - 18 < r.x + r.w && st.y > GROUND - r.h) {
          st.hearts--; st.hurtT = 60; sound.play('hurt');
          if (st.hearts <= 0) { st.over = 'lost'; sound.play('lose'); }
        }
      }
      for (const c of st.coins) if (!c.got && Math.abs(px - c.x) < 30 && Math.abs(st.y - 24 - c.y) < 40) { c.got = true; st.score += 10; sound.play('pickup'); }
      if (st.x >= GOAL && !st.over) { st.over = 'won'; st.score += st.hearts * 50; sound.play('win'); }
    },
    draw(renderer) {
      const st = s.state, P = core.pack, cam = st.x, g = kit.begin(renderer);
      const sky = g.createLinearGradient(0, 0, 0, core.VH); sky.addColorStop(0, P.sky[0]); sky.addColorStop(1, P.sky[1]);
      g.fillStyle = sky; g.fillRect(0, 0, core.VW, core.VH);
      // far hills scroll slower
      g.fillStyle = P.far;
      for (let i = -1; i < 6; i++) { const x = i * 240 - (cam * 0.3) % 240; g.beginPath(); g.arc(x + 120, GROUND + 40, 150, Math.PI, 0); g.fill(); }
      g.fillStyle = P.ground; g.fillRect(0, GROUND, core.VW, core.VH - GROUND);
      g.fillStyle = P.rock;
      for (const r of st.rocks) { const x = r.x - cam; if (x > -80 && x < core.VW + 80) g.fillRect(x, GROUND - r.h, r.w, r.h); }
      g.fillStyle = P.coin;
      for (const c of st.coins) if (!c.got) { const x = c.x - cam; g.beginPath(); g.arc(x, c.y, 12, 0, 7); g.fill(); }
      const fx = GOAL + 160 - cam; g.fillStyle = '#fff'; g.fillRect(fx, GROUND - 120, 6, 120); g.fillStyle = P.coin; g.fillRect(fx + 6, GROUND - 120, 40, 26);
      // hero: a round blob that blinks while hurt
      if (!(st.hurtT && (st.hurtT >> 2) % 2)) {
        g.fillStyle = P.hero; g.beginPath(); g.arc(160, st.y - 22, 22, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(170, st.y - 28, 6, 0, 7); g.fill();
      }
      kit.end();
      kit.text(`${P.words.coin || 'Coins'}: ${st.score}`, 20, 44);
      for (let i = 0; i < st.hearts; i++) kit.heart(core.ctx, core.VW - 40 - i * 34, 30, 1.2);
      kit.bar(20, 60, 200, 14, st.x / GOAL);
      if (st.over === 'won') kit.card('You made it!', [`Score ${st.score}`, core.isTouch() ? 'Tap to play again' : 'Space to play again']);
      if (st.over === 'lost') kit.card('Ouch!', [`Score ${st.score}`, core.isTouch() ? 'Tap to try again' : 'Space to try again'], '#ff8a8a');
    },
  };
  return s;
}
