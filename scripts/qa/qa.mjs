#!/usr/bin/env node
// QA run for a game made with the platform: boot, menus, CSP, rendering in every art style,
// speed, home and pause screens, phones held both ways, touch, how fair it is for several kinds of player, the player guide, specs, and a bot for every scene.
// Generalised from crab-adventures-site scripts/qa/qa.mjs. Checks are in README.md beside it.
//
// Usage: node scripts/qa/qa.mjs [game-folder] [--tier smoke|changed|full] [--base ref] [--list] [--only a,b] [--out dir]
//   game-folder  default: this repo (the game is the repo root)
//   --tier       smoke (fast), changed (smoke + scenes your files reach), full (default)
//   --base       for --tier changed: compare with this ref (default origin/main)
//   --list       print the checks the tier picks, run nothing
//   --only       some checks: a group (render), an id (gameplay.play) or a prefix (gameplay.*)
//   --out        report folder (default scripts/qa/reports/<date-time>)
//   --jobs       how many checks run at the same time (default: one for each processor, 4 at most). Speed checks run alone.
// Exit code: 0 when no check fails, 1 when one or more fail.
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { blindfold, launch } from './lib/browser.mjs';
import { serve } from './lib/server.mjs';
import { selectChecks, changedFiles, sceneFiles } from './select.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const VALUED = ['--only', '--out', '--tier', '--base', '--jobs'];
const gameDir = resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && VALUED.includes(args[i - 1]))) || join(HERE, '..', '..'));

const SCENES = Object.keys(sceneFiles(gameDir));
const TIER = opt('--tier') || (opt('--only') ? null : 'full');
const pick = TIER ? selectChecks(gameDir, TIER, TIER === 'changed' ? changedFiles(gameDir, opt('--base') || 'origin/main') : []) : null;
const only = opt('--only') ? opt('--only').split(',') : pick ? pick.only : null;
const wanted = (id) => !only || only.some((o) => o === id || o === id.split('.')[0] || (o.endsWith('*') && id.startsWith(o.slice(0, -1))));

const PHONE = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true };
const UPRIGHT = { ...PHONE, viewport: { width: 390, height: 844 } };
const WINDOW = { viewport: { width: 1280, height: 720 } };
// a small laptop, a full screen, and half of a screen beside another window
const WINDOWS = { small: [1280, 720], full: [1920, 1080], half: [960, 1040] };
// a clock that the check moves: window.picture(ms) shows the next picture of the real loop, `ms` after the one before
const madeClock = () => {
  let list = [], now = 1000;
  window.requestAnimationFrame = (f) => list.push(f);
  performance.now = () => now;
  window.picture = (ms) => { now += ms; const all = list; list = []; for (const f of all) f(now); };
};
// writes down what goes to the graphics card, and when: window.sent = [[window.when, 'a new material'], ...]
const watchCard = () => {
  window.sent = [];
  const card = WebGL2RenderingContext.prototype, big = 128 * 128;
  const wrap = (name, what) => { const real = card[name]; card[name] = function send(...a) { const w = what(a); if (w) window.sent.push([window.when, w]); return real.apply(this, a); }; };
  const picture = (w, h) => (w * h >= big ? `a picture of ${w}x${h}` : ''), from = (a) => a.find((q) => q && q.width) || {};
  wrap('linkProgram', () => 'a new material');
  wrap('texStorage2D', (a) => picture(a[3], a[4]));
  wrap('texImage2D', (a) => (a.length > 6 ? picture(a[3], a[4]) : picture(from(a).width, from(a).height)));
  wrap('bufferData', (a) => (a[1] && a[1].byteLength > 4e5 ? `a shape of ${Math.round(a[1].byteLength / 1000)} KB` : ''));
};
// the checks that need a real 3D picture. The others go much faster without one (blindfold in lib/browser.mjs)
const SEES = /^(render|phone|computer\.(small|full|half))\b/;
// a bot's act() as text, to run inside the page
function source(bot) {
  const src = bot.act.toString();
  return /^(async\s+)?(function|\(|\w+\s*=>)/.test(src) ? `(${src})` : `({ ${src} }).act`;
}
// run a bot's act() as several kinds of player (js/platform/players.js)
function playtest(page, bot, opt) {
  return page.evaluate(`window.game.playtest(${source(bot)}, ${JSON.stringify({ keys: bot.keys, seconds: (bot.fair || {}).seconds, ...opt })})`);
}

/* ---------- checks ---------- */
const checks = [];
const check = (id, what, run) => checks.push({ id, what, run });
// A game may have its own home and pause screens (screens: false in js/game.js). Then these checks look at less.
const ownScreens = (page) => page.evaluate(() => document.body.dataset.screens === 'own');
const OWN = 'the game has its own screens';
// Big models load slowly, and more so with four pages at the same time. It looks by the clock: a slow page has few frames
const ready = (page) => page.waitForFunction(() => window.game && window.game.ready, null, { timeout: 60000, polling: 40 }).catch(() => {});

check('boot.load', 'The page loads with ?test=1, the test hook is ready, no errors', async ({ open }) => {
  const { page, errs } = await open('?test=1');
  const ok = await page.evaluate(() => !!(window.game && window.game.ready));
  return { ok: ok && !errs.length, detail: errs.join(' | ') || 'ready' };
});
check('boot.csp', 'The CSP header is sent and the page breaks no CSP rule', async ({ open }) => {
  const { resp, errs } = await open('?test=1');
  const csp = resp.headers()['content-security-policy'] || '';
  const bad = errs.filter((e) => /Content Security Policy|Refused to/i.test(e));
  return { ok: /script-src 'self'/.test(csp) && !bad.length, detail: csp ? bad.join(' | ') || 'strict CSP, no violations' : 'no CSP header (_headers)' };
});
check('boot.scenes', 'Every js/scenes/<id>.js is a scene in the game, and each one runs 2 s', async ({ open }) => {
  const { page, errs } = await open('?test=1');
  const ids = await page.evaluate(() => window.game.scenes);
  const missing = SCENES.filter((s) => !ids.includes(s));
  for (const id of ids) await page.evaluate((id) => { window.game.setScene(id); window.game.step(120); window.game.render(); }, id);
  return { ok: !missing.length && !errs.length, detail: missing.length ? 'not registered: ' + missing.join(', ') : errs.join(' | ') || ids.join(', ') };
});
check('boot.keys', 'T changes the art style, but not in a run; each scene has a button on the home screen', async ({ open }) => {
  const { page } = await open('?test=1'), look = () => page.evaluate(() => [window.game.style, window.game.pack, window.game.scene].join()), own = await ownScreens(page);
  const before = await look();
  // T, P and the numbers are near the keys that steer: a press in a run must not change the game under the player's hands
  for (const k of ['t', 'p', '2']) await page.keyboard.press(k);
  const run = await look();
  await page.keyboard.press('Escape'); await page.keyboard.press('t');
  const after = await look(), n = await page.locator('nav#scenes button').count(), one = await page.evaluate(() => window.game.styles.length < 2);
  if (own) return { ok: before !== run || run !== after, detail: OWN };
  const bad = [
    before !== run && 'T, P or a number changes the game in a run', run === after && !one && 'T does nothing on the pause screen', n !== SCENES.length && `${n} scene buttons`,
  ].filter(Boolean);
  return { ok: !bad.length, detail: bad.join('; ') || `${run} -> ${after}, ${n} scene buttons` };
});
check('boot.restart', 'Restart puts the scene back to its start state', async ({ open }) => {
  const { page } = await open('?test=1');
  const r = await page.evaluate(() => {
    const g = window.game, snap = () => { try { return JSON.stringify(g.state); } catch (_) { return 'x'; } }, b = document.getElementById('bRestart');
    g.reset(); const a = snap(); g.press('Space'); g.tap(); g.press('ArrowRight'); g.step(90); g.release('ArrowRight'); g.release('Space'); const mid = snap();
    if (b) b.click(); else dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r' }));
    return { same: snap() === a, moved: mid !== a };
  });
  return { ok: r.same, detail: r.moved ? 'state moved, then came back' : 'state did not move in 90 steps (still checked)' };
});
for (const id of SCENES) {
  check(`render.${id}`, `${id}: draws a real picture in every art style and pack`, async ({ open, shots }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`);
    const res = await page.evaluate(() => {
      const g = window.game, out = [];
      for (const p of g.packs) for (const s of g.styles) { g.setPack(p); g.setStyle(s); g.step(30); out.push({ name: `${p}/${s}`, ...g.look() }); }
      g.setPack(g.packs[0]); g.setStyle('cartoon'); g.render();
      return out;
    });
    await page.locator('.frame').screenshot({ path: join(shots, `${id}.png`) });
    // a canvas needs 6 colours or more; a page needs words and no sideways scroll
    const bad = res.filter((r) => ('colours' in r ? r.colours < 6 : r.words < 10 || r.wide > 0));
    return { ok: !bad.length && !errs.length, detail: bad.length ? 'blank or too wide: ' + bad.map((r) => r.name).join(', ') : errs.join(' | ') || `${res.length} looks drawn` };
  });
  check(`perf.${id}`, `${id}: a step takes under 2 ms and a frame under 12 ms (3D: 400,000 triangles and 250 draw calls or fewer on a phone)`, async ({ open }) => {
    const { page } = await open(`?test=1&mode=${id}`);
    const r = await page.evaluate(() => {
      const g = window.game; g.step(60);
      let t = performance.now(); g.step(600); const step = (performance.now() - t) / 600;
      const cost = g.cost(); if (cost) return { step, cost };
      // the browser puts off the drawing until somebody looks at a pixel
      const wait = () => g.core.ctx.getImageData(0, 0, 1, 1);
      let frame = 1e9;
      g.render(); wait();
      // the best of three: other programs use the processor too
      for (let k = 0; k < 3; k++) { t = performance.now(); for (let i = 0; i < 25; i++) g.render(); wait(); frame = Math.min(frame, (performance.now() - t) / 25); }
      return { step, frame };
    });
    // no graphics card here, so 3D is judged by what it draws, not by time. A computer may draw more than a phone
    if (r.cost) {
      const phone = await (await open(`?test=1&mode=${id}`, PHONE)).page.evaluate(() => { window.game.step(660); return window.game.cost(); });
      const list = [['a phone', phone, 400000, 250], ['a computer', r.cost, 1000000, 400]], many = list.some(([, c, , calls]) => c.calls > calls);
      const hint = many ? ': fuse() joins the small meshes of a figure (js/platform/3d/fuse.js), Many draws equal things at once (many.js)' : '';
      return {
        ok: r.step < 2 && list.every(([, c, triangles, calls]) => c.triangles <= triangles && c.calls <= calls),
        detail: `step ${r.step.toFixed(3)} ms, ${list.map(([name, c]) => `${name} draws ${c.triangles} triangles in ${c.calls} calls`).join(', ')}${hint}`,
      };
    }
    return { ok: r.step < 2 && r.frame < 12, detail: `step ${r.step.toFixed(3)} ms, frame ${r.frame.toFixed(2)} ms` };
  });
  // The rules make 60 steps a second, and a computer screen shows 75, 120 or 144 pictures. Each picture must show a moment
  // that is as much later as its own time, or things stand still and jump.
  check(`smooth.${id}`, `${id}: things move evenly on a screen with 60, 75, 120 or 144 pictures a second`, async ({ open }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`, { viewport: { width: 320, height: 200 } }, madeClock);
    const r = await page.evaluate(() => {
      const g = window.game, s = g.current, off = {}, made = s.run && s.hud; // a scene can have a run() of its own
      if (!made || s.view === 'page') return { skip: made ? 'a page: nothing moves with the steps' : 'not made with makeRun()' };
      if (!s.moves) return { none: true };
      g.core.setManual(false);
      for (const hz of [60, 75, 120, 144]) {
        const r = g.core.rng(7);
        let late = 0, was = null, worst = 0;
        g.reset(1);
        for (let i = 0; i < 90; i++) {
          const before = late, st = g.state;
          late = (r() - 0.5) * 0.4; // a screen is never exactly on time
          const ms = 1000 / hz + late - before;
          window.picture(ms);
          const calm = st === g.state && !st.stop && !st.slow && !st.card; // a hit stands still, and that is right
          if (i > 45 && calm && was !== null) worst = Math.max(worst, Math.abs((s.shown - was) * 1000 / 60 / ms - 1));
          was = calm ? s.shown : null;
        }
        off[hz] = Math.round(worst * 100);
      }
      return { off };
    });
    if (r.skip) return { ok: !errs.length, detail: errs.join(' | ') || r.skip };
    if (r.none) return { ok: false, detail: 'the scene does not say what moves: add moves: (st) => [...] (js/platform/run.js), or moves: () => [] when nothing does' };
    const text = Object.entries(r.off).map(([hz, v]) => `${hz}: ${v}%`).join(', ');
    return { ok: Object.values(r.off).every((v) => v <= 12) && !errs.length, detail: errs.join(' | ') || `off by at most ${text}` };
  });
  // A graphics card needs a moment for each new material, picture and large shape. In the middle of a run the game stops for
  // that moment. js/platform/3d/view3d.js prepares everything that it knows of before the run.
  check(`hitch.${id}`, `${id}: a 3D run shows nothing that the graphics card must prepare first`, async ({ open, bots }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`, { viewport: { width: 320, height: 180 } }, watchCard);
    const late = await page.evaluate(`(() => {
      const g = window.game, s = g.current, act = ${(bots[id] || {}).act ? source(bots[id]) : '() => {}'}, late = [];
      if (s.view !== '3d') return null;
      for (let level = 0; level < g.levels; level++) {
        if (s.pick) s.pick(level); else g.reset(1);
        g.step(1); g.render();
        window.sent.length = 0;
        for (let i = 0; i < 60 * 90 && !(g.state.over && g.state.end > 90); i++) {
          window.when = (s.pick ? 'level ' + (level + 1) + ', ' : '') + (i / 60).toFixed(1) + ' s';
          if (!g.state.over) act(g);
          g.step(1);
          if (i % 9 === 0) g.render();
        }
        late.push(...window.sent.map(([when, what]) => when + ': ' + what));
        for (const k in g.keys) g.release(k);
        g.lift();
      }
      return late;
    })()`);
    if (!late) return { ok: true, detail: 'not 3D' };
    const more = late.length > 3 ? ` and ${late.length - 3} more` : '', hint = 'make it in build(), or in a Pool (js/platform/3d/many.js), and never hide a light';
    return { ok: !late.length && !errs.length, detail: errs.join(' | ') || (late.length ? `${late.slice(0, 3).join('; ')}${more}: ${hint}` : 'all prepared before the run') };
  });
  // A platformer (a scene with `course`): js/platform/way.js tries all jumps from all places where the hero can stand.
  check(`way.${id}`, `${id}: each level of a platformer can be won, nobody gets stuck, everything can be reached`, async ({ open, bots }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`), least = { jump: 3, ...(bots[id] || {}).fair }.jump;
    const levels = await page.evaluate(() => {
      const g = window.game, s = g.current;
      return s.course ? (s.levels || [0]).map((l, i) => g.way(i).report()) : null;
    });
    if (!levels) return { ok: true, detail: 'no course(level): not a platformer' };
    const at = (list) => list.slice(0, 4).map(([c, r]) => `${c},${r}`).join(' ') + (list.length > 4 ? ' ...' : ''), bad = [];
    levels.forEach((w, i) => {
      const say = (text) => bad.push(`level ${i + 1}: ${text}`);
      if (!(w.sec < 1e6)) { say(`nobody can get to the goal, only to ${w.far} (column,row)`); return; }
      if (w.stuck.length) say(`no way to the goal from ${at(w.stuck)} (column, row)`);
      if (w.traps.length) say(`no way out of ${at(w.traps)}`);
      if (w.missed.length) say(`out of reach: ${w.missed.slice(0, 4).map((o) => o.name).join(', ')}`);
      if (w.tight && w.tight.steps < least) say(`the jump at ${w.tight.c},${w.tight.r} must be right in ${w.tight.steps} steps`);
    });
    const table = levels.map((w, i) => `level ${i + 1} in ${w.sec.toFixed(0)} s, hardest jump ${w.tight ? w.tight.steps : '-'} steps`).join('; ');
    return { ok: !bad.length && !errs.length, detail: bad.length ? `${bad.join('; ')}. See it: node scripts/levels.mjs` : errs.join(' | ') || table };
  });
  check(`gameplay.${id}`, `${id}: the bot in qa/bots.js wins`, async ({ open, bots }) => {
    const bot = bots[id];
    if (!bot || !(bot.win || bot.act)) return { ok: false, detail: `no bot: add ${id}: { act(g) {...} } to qa/bots.js` };
    const { page, errs } = await open(`?test=1&mode=${id}`);
    if (!bot.win) {
      const r = await playtest(page, bot, { kinds: ['careful'], runs: 10 });
      const { wins, sec, score } = r.careful;
      return { ok: wins > 0 && !errs.length, detail: errs.join(' | ') || `won ${Math.round(wins * 10)} of 10 runs, middle time ${sec.toFixed(1)} s, score ${score}` };
    }
    const r = await page.evaluate(bot.win);
    return { ok: !!(r && r.ok) && !errs.length, detail: (r && r.detail) || errs.join(' | ') };
  });
  check(`gameplay.${id}.idle`, `${id}: doing nothing does not win`, async ({ open, bots }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`);
    const bot = bots[id] || {};
    const r = bot.idle ? await page.evaluate(bot.idle) : await page.evaluate(() => {
      const g = window.game; g.reset(); g.step(60 * 120);
      const over = g.state && g.state.over; return { ok: over !== 'won', detail: `after 120 s idle: ${over || 'still playing'}` };
    });
    return { ok: !!r.ok && !errs.length, detail: r.detail || errs.join(' | ') };
  });
  // Is it fair? The same bot, played as careful, average and beginner, and a player who does not look.
  check(`players.${id}`, `${id}: skill matters, a beginner gets time to learn, a good player gets something to do all the time`, async ({ open, bots }) => {
    const bot = bots[id] || {};
    if (!bot.act) return { ok: true, detail: 'not tested: the bot has win() only; add act(g) to test kinds of players' };
    const { page, errs } = await open(`?test=1&mode=${id}`, UPRIGHT); // a phone: the thumb of a beginner misses by a part of the screen
    const fair = { careful: 0.8, beginner: 8, runs: 12, quiet: 8, ...bot.fair };
    const r = await playtest(page, bot, { runs: fair.runs });
    const bad = [], never = r.careful.levels.flatMap((w, i) => (w ? [] : [i + 1]));
    if (r.careful.wins < fair.careful) bad.push('too hard for a careful player');
    if (never.length) bad.push(`a careful player never wins level ${never.join(', ')}`);
    if (r.careful.wins <= r.masher.wins && r.careful.score <= r.masher.score) bad.push('pressing without looking is as good');
    if (r.beginner.sec < fair.beginner) bad.push(`a beginner lasts less than ${fair.beginner} s`);
    if (r.idle.wins > 0) bad.push('doing nothing can win');
    if (r.holder.wins > 0.15) bad.push('holding one key wins'); // one time in 12 can be luck, against an opponent that makes mistakes
    if (r.careful.quiet > fair.quiet) bad.push(`a good player gets nothing for ${r.careful.quiet.toFixed(0)} s (points or a hit)`);
    // Easy, Normal, Hard: a beginner must get further on Easy than on Hard
    if (await page.evaluate(() => !!window.game.current.skills)) {
      const far = [];
      for (const k of [0, 2]) {
        await page.evaluate((k) => window.game.setSkill(k), k);
        const b = (await playtest(page, bot, { runs: fair.runs, kinds: ['beginner'] })).beginner;
        far.push(b.wins * 1000 + b.sec);
      }
      await page.evaluate(() => window.game.setSkill(1));
      if (far[0] <= far[1]) bad.push('Easy is not easier than Hard for a beginner');
    }
    const table = Object.entries(r).map(([k, v]) => `${k} ${Math.round(v.wins * 100)}% ${v.sec.toFixed(0)}s ${v.score}`).join(', ');
    const hurt = ['average', 'beginner'].filter((k) => r[k].hurt.length).map((k) => `${k === 'average' ? 'Average players' : 'Beginners'} get hurt ${r[k].hurt.join(', ')}`).join('. ');
    return { ok: !bad.length && !errs.length, detail: [bad.join('; ') || errs.join(' | '), table].filter(Boolean).join(': ') + (hurt && `. ${hurt}`) };
  });
  // The player must see the hero all the time. The bot plays each level one time, on three screens, and glance() moves the camera.
  check(`inside.${id}`, `${id}: the hero stays in the picture, on a phone and on a computer`, async ({ open, bots }) => {
    const bot = bots[id] || {}, limit = 0.5; // s: a big jump may touch the edge for a moment
    if (!bot.act) return { ok: true, detail: 'not tested: the bot has win() only' };
    if (bot.inside === false) return { ok: true, detail: 'the bot says: the hero may leave the picture' };
    const bad = [], names = [];
    let worst = 0;
    const errors = await Promise.all([['an upright phone', UPRIGHT], ['a phone on its side', PHONE], ['a computer', WINDOW]].map(async ([name, size]) => {
      const { page, errs } = await open(`?test=1&mode=${id}`, { ...size, deviceScaleFactor: 0.25 }); // few pixels: nobody looks at them
      const all = await page.evaluate(`(async () => {
        const g = window.game, s = g.current, act = ${source(bot)}, { hand } = await import('./js/platform/hand.js'), out = [];
        for (let level = 0; level < g.levels; level++) {
          if (s.pick) s.pick(level);
          hand.hero = null; g.reset(1);
          let gone = 0;
          const r = { level: level + 1, gone: 0, when: 0, seen: false };
          for (let i = 0; i < 60 * 150 && !g.state.over; i += 3) {
            for (let k = 0; k < 3; k++) { act(g); g.step(1); }
            const at = g.glance(3), { VW, VH } = g.core;
            r.seen ||= !!at;
            if (!r.seen || (at && at[0] > VW * 0.02 && at[0] < VW * 0.98 && at[1] > VH * 0.02 && at[1] < VH * 0.98)) { gone = 0; continue; }
            gone += 3;
            if (gone > r.gone) { r.gone = gone; r.when = i; }
          }
          for (const k in g.keys) g.release(k);
          g.lift();
          out.push(r);
        }
        return out;
      })()`);
      if (all.some((r) => r.seen)) names.push(name);
      for (const r of all) {
        worst = Math.max(worst, r.gone / 60);
        if (r.gone / 60 > limit) bad.push(`${name}${all.length > 1 ? `, level ${r.level}` : ''}: ${(r.gone / 60).toFixed(1)} s, ${Math.round(r.when / 60)} s after the start`);
      }
      return errs;
    }));
    if (!names.length) return { ok: !errors.flat().length, detail: errors.flat().join(' | ') || 'nobody says where the hero is. If there is one: hand.hero = [x, y] in draw(), or world.spot([x, y, z]) in pose()' };
    return { ok: !bad.length && !errors.flat().length, detail: bad.length ? 'out of the picture on ' + bad.join('; ') : errors.flat().join(' | ') || `out of it for ${worst.toFixed(1)} s at most` };
  });
  // A player looks at the hero and at the way ahead, not at words. The bot plays each level as somebody who knows all the moves.
  check(`words.${id}`, `${id}: few words on the screen during a run, and none where the player looks`, async ({ open, bots }) => {
    const bot = bots[id] || {}, limit = { words: 0.5, middle: 0.1, ...bot.words };
    if (!bot.act) return { ok: true, detail: 'not tested: the bot has win() only' };
    const runs = await Promise.all([['an upright phone', UPRIGHT], ['a computer', WINDOW]].map(async ([name, size]) => {
      const { page, errs } = await open(`?test=1&mode=${id}`, { ...size, deviceScaleFactor: 0.25 });
      const all = await page.evaluate(`(async () => {
        const g = window.game, s = g.current, act = ${source(bot)}, { waits } = await import('./js/platform/hud.js'), out = [];
        if (!s.hud || waits(s)) return null;
        if (s.run) s.run.teach = () => false;
        const seen = (n) => { const r = n.getBoundingClientRect(); return n.textContent.trim() && r.width ? (r.top + r.bottom) / 2 / innerHeight : 0; };
        for (let level = 0; level < g.levels; level++) {
          if (s.pick) s.pick(level);
          g.reset(1);
          const r = { level: level + 1, looks: 0, words: 0, middle: 0, most: 0, said: {} };
          for (let i = 0; i < 60 * 150 && !g.state.over; i += 6) {
            for (let k = 0; k < 6; k++) { act(g); g.step(1); }
            g.render();
            const lines = [...document.querySelectorAll('#hud :is(.gains > *, .line > *, .banner.go, .say)')]
              .map((n) => [seen(n), n.textContent]).filter(([at]) => at > 0);
            r.looks++; r.words += +!!lines.length; r.most = Math.max(r.most, lines.length); r.middle += +lines.some(([at]) => at > 0.25 && at < 0.75);
            for (const [, text] of lines) r.said[text.replace(/ \\+.*/, '')] = (r.said[text.replace(/ \\+.*/, '')] || 0) + 1;
          }
          for (const k in g.keys) g.release(k);
          g.lift();
          out.push(r);
        }
        return out;
      })()`);
      return { name, errs, all };
    }));
    const errors = runs.flatMap((o) => o.errs);
    if (!runs[0].all) return { ok: !errors.length, detail: errors.join(' | ') || 'nothing runs at the player here (ready: false or hand: false), so there is time to read' };
    const bad = [], share = (r, k) => r[k] / (r.looks || 1), pc = (v) => `${Math.round(v * 100)}%`;
    const every = runs.flatMap((o) => o.all);
    for (const { name, all } of runs) {
      for (const r of all) {
        const place = `${name}${all.length > 1 ? `, level ${r.level}` : ''}`;
        const top = Object.entries(r.said).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `"${k}" ${(v / 10).toFixed(1)} s`).join(', ');
        if (share(r, 'words') > limit.words) bad.push(`${place}: words for ${pc(share(r, 'words'))} of the run (${top})`);
        if (share(r, 'middle') > limit.middle) bad.push(`${place}: words in the middle of the picture for ${pc(share(r, 'middle'))} of the run (${top})`);
      }
    }
    const worst = (k) => pc(Math.max(...every.map((r) => share(r, k)))), most = Math.max(...every.map((r) => r.most));
    const good = `words for ${worst('words')} of a run at most, ${most} at a time, in the middle for ${worst('middle')}`;
    return { ok: !bad.length && !errors.length, detail: bad.join('; ') || errors.join(' | ') || good };
  });
  // A real finger on the screen (not game.tap()): something in the state must change because of it.
  check(`touch.${id}`, `${id}: a finger on a phone changes the game`, async ({ open }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`, PHONE);
    const spots = await page.evaluate(() => {
      const g = window.game, s = g.current, out = [], t = s.touch || {};
      g.reset(); g.step(1); g.render();
      const mid = (n, fx = 0.5) => { const r = n.getBoundingClientRect(); return r.width ? [r.left + r.width * fx, r.top + r.height / 2] : null; };
      const button = [...document.querySelectorAll('#page button, #hud button')].find((b) => !b.disabled && b.getClientRects().length);
      if (s.view === 'page') out.push({ name: 'a button', at: mid(button || document.body) });
      if (t.pad) out.push({ name: 'the pad', at: mid(document.querySelector('[data-pad]'), 0.85) });
      if (t.stick) out.push({ name: 'the stick', at: mid(g.core.cv, 0.25), drag: true });
      if (t.run) for (const [name, n, fx] of [['the left end', '.runner', 0.2], ['the right end', '.runner', 0.8]]) out.push({ name, at: mid(document.querySelector(n), fx) });
      if (t.run) out.push({ name: 'a tap on the right', at: mid(g.core.cv, 0.8) });
      for (const b of t.buttons || []) out.push({ name: 'button ' + (b.key || b), at: mid(document.querySelector(`[data-hold="${b.key || b}"]`)) });
      if (s.tap || s.pointerDown) out.push({ name: 'the canvas', at: mid(g.core.cv) });
      // one finger (hand.js): a tap or a drag must do something
      if (s.hand && s.view !== 'page' && !t.stick && !t.run) out.push({ name: 'a tap or a drag', at: mid(g.core.cv), also: true });
      return out;
    });
    if (!spots.length) return { ok: false, detail: 'no touch control: set hand, touch, tap, pointerDown or view: page' };
    const cdp = await page.context().newCDPSession(page), dead = [];
    const steps = (n) => page.evaluate((n) => window.game.step(n), n), state = () => page.evaluate(() => JSON.stringify(window.game.state));
    // early: the finger is on the glass before the run begins. way: how far it slides, in css px
    const run = async (spot, drag, { early = false, way = [20, 40, 60] } = {}) => {
      await page.evaluate((early) => { const g = window.game; g.reset(); g.step(1); g.core.setPaused(early); }, early);
      const send = (type, dx = 0) => spot && cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: spot[0] + dx, y: spot[1] - dx / 2 }] });
      await send('touchStart'); await page.waitForTimeout(120);
      if (early) await page.evaluate(() => window.game.core.setPaused(false));
      await steps(6);
      if (drag) for (const dx of way) { await send('touchMove', dx); await steps(2); }
      await steps(6);
      await send('touchEnd'); await page.waitForTimeout(60); await steps(drag ? 4 : 10);
      return state();
    };
    const still = await run(null, false), stillDrag = await run(null, true);
    const works = async (o) => (o.drag ? await run(o.at, true) !== stillDrag : await run(o.at) !== still || (o.also && await run(o.at, true) !== stillDrag));
    for (const o of spots) if (!o.at || !await works(o)) dead.push(o.name);
    // a thumb that waits on the glass for the start must count when the run begins
    const waits = !dead.length && spots.find((o) => ['the left end', 'the stick', 'a tap or a drag'].includes(o.name));
    if (waits && await run(waits.at, true) !== await run(waits.at, true, { way: [0, 0, 0] })) { // a game that only wants taps does not steer
      if (await run(waits.at, true, { early: true }) === stillDrag) dead.push('a thumb that waits for the start'); else spots.push({ name: 'a thumb that waits for the start' });
    }
    // a thumb that runs comes down anywhere, and a small slide back turns the hero round. A short tap there jumps too (slide.js)
    const slides = await page.evaluate(async () => {
      const g = window.game, { hand } = await import('./js/platform/hand.js'), px = 1 / g.core.cv.getBoundingClientRect().width;
      if (!(g.current.touch || {}).run) return null;
      g.reset(); g.step(1);
      let x = 0.3;
      const to = (dx) => { for (let i = 0; i < 4; i++) { x += dx * px / 4; g.finger.move(x, 0.55); g.step(2); } return hand.dir; };
      g.finger.down(x, 0.55); g.step(8);
      const got = [Math.abs(hand.dir), to(20), to(-14), to(14)].join();
      g.finger.up(); g.step(2);
      const stops = Math.abs(hand.dir);
      g.step(20); g.finger.down(0.3, 0.4); g.step(5); g.finger.up(); g.step(1);
      return [got, stops, hand.hit ? 'jump' : 'no jump'].join();
    });
    if (slides && slides !== '1,1,-1,1,0,jump') dead.push(`a slide of the left thumb (hold, right, back, right, let go, a short tap: ${slides})`);
    if (slides) spots.push({ name: 'a slide to and fro' }, { name: 'a short tap on the left' });
    // a thumb that steers a rider: a slow slide steers and is no trick, a flick is one until the finger goes up, a short tap jumps (stroke.js)
    const ride = await page.evaluate(async () => {
      const g = window.game, { hand } = await import('./js/platform/hand.js'), r = g.core.cv.getBoundingClientRect(), got = [];
      if (!(g.current.touch || {}).ride) return null;
      g.reset(); g.step(1);
      let x = 200, y = 500;
      const to = (w, h, n) => { for (let i = 0; i < n; i++) { x += w / n; y += h / n; g.finger.move(x / r.width, y / r.height); g.step(1); if (hand.stroke) got.push(hand.stroke.join(':')); } };
      g.finger.down(x / r.width, y / r.height); g.step(9);
      to(46, 0, 30); got.push('steers ' + hand.dir);
      g.step(9); to(-70, -70, 6); got.push(hand.kept ? 'goes on' : 'ends');
      g.finger.up(); g.step(1); got.push(hand.kept ? 'goes on' : 'ends', hand.dir);
      g.step(20); g.finger.down(0.7, 0.6); g.step(5); g.finger.up(); g.step(1); got.push(hand.hit ? 'jump' : 'no jump');
      return got.join(', ');
    });
    if (ride && ride !== 'steers 1, -1:-1, goes on, ends, 0, jump') dead.push(`a thumb that steers and flicks (${ride})`);
    if (ride) spots.push({ name: 'a flick for a trick' }, { name: 'a short tap' });
    return { ok: !dead.length && !errs.length, detail: dead.length ? 'nothing happens: ' + dead.join(', ') : errs.join(' | ') || spots.map((o) => o.name).join(', ') };
  });
  // A real mouse in a computer window: a move, a click or a drag must do something. A scene that asks only for keys on a computer (tap) is fine.
  check(`mouse.${id}`, `${id}: a mouse on a computer changes the game`, async ({ open }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`);
    const spots = await page.evaluate(() => {
      const g = window.game, s = g.current, r = g.core.cv.getBoundingClientRect(), t = s.touch || {};
      if (s.tap && !s.hand && !s.pointerDown) return null;
      g.reset(); g.step(1); g.render();
      const mid = (n) => { const b = n.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
      const button = [...document.querySelectorAll('#page button, #hud button')].find((b) => !b.disabled && b.getClientRects().length);
      const held = (t.buttons || []).length && document.querySelector('[data-hold]');
      const out = [button, held, t.pad && document.querySelector('[data-pad]')].filter((n) => n && n.getClientRects().length).map(mid);
      return [...out, ...[0.25, 0.5, 0.75].map((x) => [r.left + r.width * x, r.top + r.height * 0.55])];
    });
    if (!spots) return { ok: true, detail: 'keys only (tap: true)' };
    const steps = (n) => page.evaluate((n) => window.game.step(n), n);
    const run = async (at, drag = true) => {
      await page.mouse.move(4, 4);
      await page.evaluate(() => { const g = window.game; g.reset(); g.step(1); });
      if (at) { await page.mouse.move(at[0], at[1]); await page.mouse.down(); }
      await steps(6);
      if (at && drag) await page.mouse.move(at[0] + 60, at[1] - 40, { steps: 3 });
      await steps(6);
      if (at) await page.mouse.up();
      await steps(10);
      return page.evaluate(() => JSON.stringify(window.game.state));
    };
    const still = await run(null);
    let live = 0;
    for (const at of spots) if (await run(at) !== still) live++;
    // two thumbs, but one mouse: the hero must go to where it points, or to the place on the ground that the player clicks
    const looks = await page.evaluate(() => !!(window.game.current.touch || {}).look);
    const sides = await page.evaluate(async () => {
      const g = window.game, { hand } = await import('./js/platform/hand.js'), r = g.core.cv.getBoundingClientRect();
      g.reset(); g.step(1); g.render();
      const [x, y] = hand.hero || [g.core.VW / 2, g.core.VH / 2];
      const { stick, run, ride } = g.current.touch || {};
      return +stick === 1 || run || ride ? [-60, 60].map((d) => [r.left + x / g.core.VW * r.width + d, r.top + y / g.core.VH * r.height]) : null;
    });
    const same = sides && await run(sides[0], !looks) === await run(sides[1], !looks);
    const lost = !same ? '' : looks ? 'a click on the ground does nothing: use hand.place, and say land(x, z) in the scene'
      : 'the hero does not go to the mouse: use hand.dir, and say in draw() where the hero is (hand.hero)';
    const works = `${live} of ${spots.length} places${sides ? ', and the hero goes to the mouse' : ''}`;
    return { ok: live > 0 && !lost && !errs.length, detail: errs.join(' | ') || lost || (live ? works : 'a click and a drag do nothing') };
  });
  check(`keys.${id}`, `${id}: the keyboard plays the game too`, async ({ open, bots }) => {
    if ((bots[id] || {}).pointerOnly) return { ok: true, detail: 'the bot says: finger or mouse only' };
    const { page, errs } = await open(`?test=1&mode=${id}`);
    const live = await page.evaluate(() => {
      const g = window.game, buttons = [...document.querySelectorAll('#page button')].filter((b) => !b.disabled);
      const run = (k) => { g.reset(); g.step(2); if (k) g.press(k); g.step(12); if (k) g.release(k); g.step(20); return JSON.stringify(g.state); };
      const still = run(null), all = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter'].filter((k) => run(k) !== still);
      return all.length ? all : buttons.length ? ['Tab and Enter on the buttons'] : [];
    });
    return { ok: live.length > 0 && !errs.length, detail: live.join(', ') || 'no key does anything' };
  });
  // The run is kept over a page reload (js/platform/kept.js), so everything that matters must be in state, as plain data.
  check(`kept.${id}`, `${id}: a run that is saved and loaded goes on the same way`, async ({ open, bots }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`);
    const r = await page.evaluate(`(() => {
      const g = window.game, s = g.current, act = ${(bots[id] || {}).act ? source(bots[id]) : '() => {}'};
      const calm = () => { for (const k in g.keys) g.release(k); g.lift(); };
      if (s.keep === false) return { off: true };
      g.reset(4);
      for (let i = 0; i < 300 && !g.state.over; i++) { act(g); g.step(1); }
      calm(); g.step(30);
      if (g.state.over) return { early: true };
      const copy = JSON.stringify(g.state), size = copy.length;
      const on = () => { for (let i = 0; i < 180; i++) { if (i % 40 === 0) g.tap(); g.step(1); } return JSON.stringify(g.state); };
      const one = on(); s.state = JSON.parse(copy); calm();
      return { same: on() === one, size };
    })()`);
    if (r.off || r.early) return { ok: true, detail: r.off ? 'keep: false' : 'the run ends before 5 s' };
    return { ok: r.same && r.size < 200000 && !errs.length, detail: !r.same ? 'it goes on in another way: something is not in state' : `${Math.round(r.size / 1000)} KB` };
  });
  check(`end.${id}`, `${id}: the end shows a result, a late tap does not skip it, and a new run is new`, async ({ open }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`, PHONE);
    const r = await page.evaluate(() => {
      const g = window.game, s = g.current, bad = [];
      if (!s.run || !s.hud) return { off: true };
      const panel = () => document.querySelector('#hud .result');
      g.reset(2); g.step(30); s.run.lose('A test');
      const st = g.state;
      for (let i = 0; i < 60; i++) { if (i % 6 === 0) { g.tap(); g.press('Space'); g.release('Space'); } g.step(1); }
      g.render();
      if (g.state !== st) bad.push('a tap just after the end skips the result');
      if (panel().hidden || !panel().innerText.includes('A test')) bad.push('the result does not show the reason');
      g.step(40); g.render(); panel().querySelector('.main').click(); g.step(1);
      if (g.state === st || g.state.over) bad.push('the button of the result does not start a new run');
      const fresh = () => { g.core.setManual(false); s.reset(); g.core.setManual(true); return JSON.stringify(g.state); };
      const fixed = s.levels && s.levels[s.level].seed;
      if (!fixed && fresh() === fresh()) bad.push('each run is the same course');
      // run.mark(): the button "Go on" starts there, with all lives
      g.reset(2); g.step(30); s.run.mark('the test'); g.step(30); const at = s.saved.state.t; s.run.lose('A test');
      g.step(90); g.render(); panel().querySelector('.main').click(); g.step(1);
      if (g.state.over || g.state.t > at + 5 || g.state.lives !== g.state.full) bad.push('"Go on" does not go back to the mark');
      return { bad };
    });
    return { ok: !!r.off || (!r.bad.length && !errs.length), detail: r.off ? 'not made with makeRun()' : r.bad.join('; ') || errs.join(' | ') || 'shows the reason, waits, starts again' };
  });
  // run.ask({ low: true }) is for a card that the player reads while the hero is in the picture
  check(`card.${id}`, `${id}: a card with low: true does not cover the hero`, async ({ open, bots }) => {
    if (!(bots[id] || {}).act) return { ok: true, detail: 'no act(g) in qa/bots.js' };
    const bad = [];
    for (const [name, size] of [['a phone on its side', PHONE], ['an upright phone', UPRIGHT], ['a computer', WINDOW]]) {
      const { page, errs } = await open(`?test=1&mode=${id}`, size);
      const r = await page.evaluate(`(async () => {
        const g = window.game, act = ${source(bots[id])}, { hand } = await import('./js/platform/hand.js'), low = () => g.state.card && g.state.card.low;
        g.reset(3);
        for (let i = 0; i < 60 * 120 && !g.state.over && !low(); i++) { act(g); g.step(1); }
        if (!low()) return 'none';
        for (const k in g.keys) g.release(k);
        g.lift();
        for (let i = 0; i < 90; i++) { g.step(1); g.render(); } // the picture glides to its place
        if (!hand.hero) return 'nobody knows where the hero is: say it in draw() or pose() with hand.hero';
        const cv = g.core.cv.getBoundingClientRect(), c = document.querySelector('#hud .low').getBoundingClientRect();
        const x = cv.left + hand.hero[0] / g.core.VW * cv.width, y = cv.top + hand.hero[1] / g.core.VH * cv.height;
        return x > c.left && x < c.right && y > c.top && y < c.bottom ? 'the card covers the hero' : '';
      })()`);
      if (r === 'none') return { ok: !errs.length, detail: errs.join(' | ') || 'no low card in 120 s' };
      if (r) bad.push(`${name}: ${r}`);
      bad.push(...errs);
    }
    return { ok: !bad.length, detail: bad.join('; ') || 'the player sees the hero on 3 screens' };
  });
}
/* ---------- screens: home, how to play, pause ---------- */
// what is open, and whether each button of it can be reached on this screen (seen, or scrolled to)
const screenNow = (page) => page.evaluate(() => {
  const name = window.game.screen, box = name && [...document.querySelectorAll('.screen')].find((s) => !s.hidden);
  if (!box) return { name, bad: [] };
  const wide = box.scrollWidth > box.clientWidth + 1 ? ['scrolls sideways'] : [], grow = box.currentCSSZoom || 1, moved = box.scrollTop * grow; // a big window makes the words larger
  const bad = [...box.querySelectorAll('button,a,select')].filter((b) => b.getClientRects().length).filter((b) => {
    const r = b.getBoundingClientRect();
    return r.left < 0 || r.right > innerWidth || r.top + moved < 0 || r.bottom + moved > box.scrollHeight * grow + 1;
  }).map((b) => 'cannot reach ' + (b.id || b.textContent));
  return { name, bad: [...wide, ...bad] };
});
check('screens.start', 'The game opens on the home screen; Play and then Start begin a run; a link with ?mode= opens the card of that scene', async ({ open }) => {
  const plain = await open('');
  await plain.page.waitForFunction(() => document.body.dataset.screens || document.body.dataset.screen !== undefined, null, { timeout: 20000 }).catch(() => {});
  if (await ownScreens(plain.page)) return { ok: !plain.errs.length, detail: plain.errs.join(' | ') || OWN };
  const first = await plain.page.evaluate(() => document.body.dataset.screen);
  await plain.page.click('#bPlay');
  const card = await plain.page.evaluate(() => document.body.dataset.screen);
  await plain.page.click('#bStart');
  const after = await plain.page.evaluate(() => document.body.dataset.screen);
  const link = await open(`?mode=${SCENES[0]}`), direct = await link.page.evaluate(() => document.body.dataset.screen);
  const errs = [...plain.errs, ...link.errs];
  return { ok: first === 'home' && card === 'intro' && after === '' && direct === 'intro' && !errs.length, detail: errs.join(' | ') || `opens on "${first}", after Play "${card}", after Start "${after}", with ?mode= "${direct}"` };
});
check('screens.intro', 'Each scene says how to play before a run from the home screen, in a few words, and the game waits for Start', async ({ open, shots }) => {
  const bad = [];
  for (const [kind, size] of [['phone', PHONE], ['upright', UPRIGHT], ['computer', undefined]]) {
    const { page, errs } = await open('?test=1&home=1', size), touch = kind !== 'computer';
    if (await ownScreens(page)) return { ok: !errs.length, detail: errs.join(' | ') || OWN };
    const ids = await page.evaluate(() => window.game.scenes), press = (q) => (touch ? page.locator(q).tap() : page.locator(q).click());
    for (const [i, id] of ids.entries()) {
      const play = ids.length > 1 ? `nav#scenes button:nth-child(${i + 1})` : '#bPlay', say = (what) => bad.push(`${id} (${kind}): ${what}`);
      const name = async () => (await screenNow(page)).name;
      if (touch) await press(play); else await page.locator(play).dblclick(); // the second click must not press Start
      if (await name() !== 'intro') { say('no how-to-play card'); break; }
      const r = await page.evaluate(() => {
        const g = window.game, box = document.querySelector('.screen:not([hidden])'), was = JSON.stringify(g.state), b = box.querySelector('#bStart').getBoundingClientRect();
        g.step(60);
        const text = (q) => [...box.querySelectorAll(q)].map((n) => n.textContent.trim());
        return { still: JSON.stringify(g.state) === was, aim: text('.how p')[0], keys: text('.keys dt'), does: text('.keys dd'), seen: b.top >= 0 && b.bottom <= innerHeight };
      });
      if (!r.still) say('the game runs behind the card');
      if (!touch) { // Enter that is held since Play must not press Start
        await press('#bBack'); await page.locator(play).focus();
        await page.keyboard.down('Enter');
        for (let k = 0; k < 6; k++) { await page.waitForTimeout(100); await page.keyboard.down('Enter'); }
        await page.keyboard.up('Enter');
        if (await name() !== 'intro') { say('Enter that is held skips the card'); break; }
      }
      if (!r.keys.length) say('say the controls in how()');
      if (r.keys.length > 4) say(`${r.keys.length} controls: four at most`);
      if (!r.aim || r.aim.length > 60) say(`aim() has ${r.aim.length} letters: 1 to 60`);
      for (const t of [...r.keys, ...r.does]) if (!t || t.length > 40) say(`"${t}" has ${t.length} letters: 1 to 40`);
      if (!r.seen) say('Start is not on the screen');
      await page.screenshot({ path: join(shots, `how-${id}-${kind}.png`) });
      await press('#bStart'); await press('#bPause'); await press('#bHome'); await press(play);
      // the run waits: go on with it. With several scenes and levels the card is where you choose one, so it always comes
      const choose = ids.length > 1 && await page.evaluate((id) => !!window.game.core.getScene(id).levels, id);
      if ((await name() === 'intro') !== choose) say(choose ? 'no choice of levels' : 'the card comes back after Continue');
      if (choose) { await press('#bBack'); continue; }
      await press('#bPause'); await press('#bHome');
    }
    bad.push(...errs);
  }
  return { ok: !bad.length, detail: bad.join('; ') || 'on a phone held both ways and on a computer' };
});
check('screens.pause', 'Pause stops the game and input, Resume goes on from the same place, Escape does both, R asks first', async ({ open }) => {
  const { page, errs } = await open('?test=1');
  if (await ownScreens(page)) return { ok: !errs.length, detail: errs.join(' | ') || OWN };
  const state = () => page.evaluate(() => JSON.stringify(window.game.state)), name = async () => (await screenNow(page)).name;
  await page.evaluate(() => { window.game.reset(); window.game.step(30); });
  const a = await state();
  await page.click('#bPause');
  const opened = await name();
  await page.keyboard.press('ArrowUp'); await page.evaluate(() => { window.game.tap(); window.game.step(60); });
  const held = await state() === a;
  await page.click('#bResume');
  const same = await state() === a && await name() === '';
  await page.keyboard.press('Escape'); const esc = await name(); await page.keyboard.press('Escape'); const back = await name();
  await page.keyboard.press('KeyR'); const asks = await name() === 'pause' && await state() === a && await page.evaluate(() => document.activeElement.id === 'bRestart');
  const ok = opened === 'pause' && held && same && esc === 'pause' && back === '' && asks;
  return { ok: ok && !errs.length, detail: errs.join(' | ') || (ok ? 'stops and goes on' : JSON.stringify({ opened, held, same, esc, back, asks })) };
});
check('screens.options', 'A choice of the game itself (options in js/game.js) can be taken, and it is still there after a reload', async ({ open }) => {
  const { page, errs } = await open('?test=1&home=1', PHONE), bad = [];
  if (await ownScreens(page)) return { ok: !errs.length, detail: errs.join(' | ') || OWN };
  const last = page.locator('.screen:not([hidden]) .option:not([hidden]) [role=group] button:last-child'), names = await last.allTextContents();
  const taken = () => last.evaluateAll((all) => all.map((b) => b.getAttribute('aria-pressed') === 'true'));
  for (let i = 0; i < names.length; i++) await last.nth(i).tap();
  (await taken()).forEach((yes, i) => { if (!yes) bad.push(`"${names[i]}" cannot be chosen`); });
  if (names.length) {
    await page.reload();
    await ready(page);
    (await taken()).forEach((yes, i) => { if (!yes) bad.push(`"${names[i]}" is lost after a reload`); });
  }
  return { ok: !bad.length && !errs.length, detail: [...bad, ...errs].join(' | ') || (names.length ? `takes and keeps ${names.join(', ')}` : 'the game has no choice of its own') };
});
check('screens.best', 'Best runs: a run is in the list, a player can type a name, and the letters do not work as game keys', async ({ open, shots }) => {
  const bad = [];
  for (const size of [PHONE, UPRIGHT]) {
    const { page, errs } = await open('?test=1&home=1', size);
    if (await ownScreens(page)) return { ok: !errs.length, detail: errs.join(' | ') || OWN };
    const played = await page.evaluate(() => {
      const g = window.game, s = g.current;
      if (!s.run || !s.hud) return false;
      g.reset(); g.step(5); s.run.gain('Test', 50); s.run.win();
      return true;
    });
    if (!played) return { ok: true, detail: 'not made with makeRun()' };
    await page.reload(); // the list is kept
    await ready(page);
    const style = await page.evaluate(() => window.game.style);
    await page.tap('#bBest');
    await page.fill('#newName', ''); await page.type('#newName', 'Pat R'); await page.press('#newName', 'Enter');
    const screen = await screenNow(page), r = await page.evaluate(() => {
      const text = (q) => document.querySelector(q)?.textContent;
      return { name: text('.people [aria-pressed=true]'), in: text('.boards li span'), style: window.game.style };
    });
    if (screen.name !== 'best' || r.style !== style) bad.push('a letter in the name worked as a key');
    if (r.name !== 'Pat R' || r.in !== 'Pat R') bad.push(`the name is "${r.name}", in the list "${r.in}"`);
    bad.push(...screen.bad, ...errs);
    await page.evaluate(() => { window.blind = false; window.game.render(); });
    await page.screenshot({ path: join(shots, `best-${size === PHONE ? 'sideways' : 'upright'}.png`) });
    await page.keyboard.press('Escape');
    if ((await screenNow(page)).name !== 'home') bad.push('Escape does not go back');
  }
  return { ok: !bad.length, detail: [...new Set(bad)].join('; ') || 'run, name, back' };
});
const SIZES = [['phone', 'sideways', PHONE], ['phone', 'upright', UPRIGHT]];
for (const [name, [width, height]] of Object.entries(WINDOWS)) SIZES.push(['computer', name, { viewport: { width, height } }]);
for (const [kind, way, size] of SIZES) {
  const what = kind === 'phone' ? `Phone held ${way}` : `Computer window of ${WINDOWS[way].join('x')}`;
  check(`${kind}.${way}`, `${what}: no sideways scroll, the game uses the screen, every button can be reached and is large enough`, async ({ open, shots }) => {
    const { page, errs } = await open('?test=1&home=1', size), bad = [], own = await ownScreens(page);
    const press = (id) => (kind === 'phone' ? page.tap(id) : page.click(id)), short = Math.min(size.viewport.width, size.viewport.height);
    const look = async (want) => {
      const s = await screenNow(page);
      if (s.name !== want) bad.push(`${want} screen did not open`);
      bad.push(...s.bad.map((b) => `${want}: ${b}`));
      await page.screenshot({ path: join(shots, `${kind}-${way}-${want || 'game'}.png`) });
    };
    // a main button is at least 1/30 of the short side of the screen, so nobody must look twice
    const large = async (id) => {
      const h = await page.locator(id).evaluate((n) => n.getBoundingClientRect().height);
      if (h < short / 30) bad.push(`${id} is only ${Math.round(h)} px high`);
    };
    if (!own) {
      await look('home'); await large('#bPlay');
      await press('#bPlay');
      await look('intro'); await large('#bStart'); await press('#bStart');
    }
    const r = await page.evaluate(() => {
      window.game.render();
      const f = document.querySelector('.frame').getBoundingClientRect(), shape = f.width / f.height, { VW, VH, cv } = window.game.core;
      const view = document.body.dataset.view, fill = view === 'page' || document.body.dataset.fit === 'fill';
      const bent = view === '2d' || view === '3d' ? Math.abs(cv.width / cv.height / shape - 1) + Math.abs(VW / VH / shape - 1) : 0;
      return { sw: document.documentElement.scrollWidth, w: innerWidth, h: innerHeight, fw: f.width, fh: f.height, fill, bent };
    });
    if (r.sw > r.w) bad.push(`page is ${r.sw} px wide on a ${r.w} px screen`);
    if (r.fill ? r.fw < r.w - 1 || r.fh < r.h - 1 : r.fw < r.w * 0.6) bad.push(`game is only ${Math.round(r.fw)}x${Math.round(r.fh)} px`);
    if (r.bent > 0.02) bad.push('the picture is stretched');
    if (own) await page.screenshot({ path: join(shots, `${kind}-${way}-game.png`) }); else { await look(''); await large('#bPause'); await press('#bPause'); await look('pause'); }
    // the game's own screens (pages in js/game.js) open from the pause screen, and Escape goes back to it
    for (const [id, label] of await page.$$eval('[data-page]', (all) => all.map((p) => [p.dataset.page, p.getAttribute('aria-label')]))) {
      await page.locator('section.screen:not([hidden])').getByRole('button', { name: label, exact: true }).click();
      await look(id);
      await page.keyboard.press('Escape');
      if ((await screenNow(page)).name !== 'pause') bad.push(`Escape on ${label} does not go back`);
    }
    return { ok: !bad.length && !errs.length, detail: bad.join('; ') || errs.join(' | ') || `game ${Math.round(r.fw)}x${Math.round(r.fh)} of ${r.w}x${r.h} px${own ? ', ' + OWN : ''}` };
  });
}
check('computer.slow', 'A slow device draws fewer pixels after two seconds, and gets them back when that does not help', async ({ open }) => {
  const small = { viewport: { width: 320, height: 200 } }, bad = [], seen = [];
  // how long one picture takes, for the part of all pixels that is drawn
  for (const [name, time] of [['fast', '8 + 8 * k'], ['slow', '6 + 40 * k'], ['very slow', '100 + 1500 * k'], ['saves power', '1000 / 30']]) {
    const { page, errs } = await open('?test=1', small, madeClock);
    const [at2, end] = await page.evaluate((time) => {
      const core = window.game.core, ms = new Function('k', `return ${time}`), out = [];
      core.register({ id: 'blank', state: {}, title: () => '', help: () => '', enter() {}, reset() {}, step() {}, draw() {} }); // only the loop counts here
      core.go('blank');
      core.setManual(false);
      for (let t = 0; t < 6000;) { const d = ms(core.pixels ** 2); window.picture(d); if (t < 2000 && t + d >= 2000) out.push(core.pixels); t += d; }
      return [...out, core.pixels];
    }, time);
    seen.push(`${name} ${Math.round(at2 * 100)}%, then ${Math.round(end * 100)}%`); bad.push(...errs);
    if (name === 'very slow' ? end > 0.5 : name === 'slow' ? at2 > 0.7 || end > 0.7 : end < 1) bad.push(`a device that is ${name} ends with ${Math.round(end * 100)}% of the width`);
  }
  return { ok: !bad.length, detail: [...bad, ...seen].join('; ') };
});
// claude.ai shows a game inside its own page. There the keys go to the page that was clicked last
check('computer.inside', 'Inside another page, a click gives the keys to the game, and a click outside pauses it', async ({ open }) => {
  const { page, errs } = await open(`?mode=${SCENES[0]}`, { viewport: { width: 1100, height: 760 } }, null, true), game = page.frames()[1], bad = [];
  await game.waitForFunction(() => document.body.dataset.screens || document.body.dataset.screen !== undefined, null, { timeout: 20000 });
  if (!await ownScreens(game)) await game.click('#bStart'); // the card that says how to play
  await game.evaluate(() => { window.keys = 0; addEventListener('keydown', () => { window.keys++; }); });
  await page.click('#chat');
  await page.mouse.click(500, 400);
  await page.keyboard.press('ArrowUp');
  if (!await game.evaluate(() => window.keys)) bad.push('a click in the picture does not give the keys to the game: do not call preventDefault() on the press of a mouse');
  await page.click('#chat');
  const waits = await ownScreens(game) || await game.waitForFunction(() => document.body.dataset.screen === 'pause', null, { timeout: 2000 }).catch(() => null);
  if (!waits) bad.push('the game goes on without the player when they click outside');
  // On a slow page the game gives the focus to a button long after the click. The browser says no and logs it, and nothing is lost
  const wrong = errs.filter((e) => !e.includes('focus-without-user-activation'));
  return { ok: !bad.length && !wrong.length, detail: bad.join('; ') || wrong.join(' | ') || 'gets the keys, waits' };
});
check('phone.same', 'The same presses give the same run on every screen shape (rules do not read the screen)', async ({ open }) => {
  const runs = [], bad = [];
  // all with touch: a prompt says "tap" there and "press Space" on a computer, and that is not a rule
  for (const size of [{ ...PHONE, viewport: { width: 1280, height: 800 } }, PHONE, UPRIGHT]) {
    const { page } = await open('?test=1', size);
    runs.push(await page.evaluate((ids) => ids.map((id) => {
      const g = window.game;
      g.setScene(id); g.reset(5);
      for (let i = 0; i < 300; i++) { if (i % 45 === 0) g.tap(); if (i % 60 === 10) g.press('ArrowRight'); if (i % 60 === 30) g.release('ArrowRight'); g.step(1); if (i % 100 === 50) g.render(); }
      return JSON.stringify(g.state);
    }), SCENES));
  }
  SCENES.forEach((id, i) => { if (runs.some((r) => r[i] !== runs[0][i])) bad.push(id); });
  return { ok: !bad.length, detail: bad.length ? 'different on a phone: ' + bad.join(', ') : 'same on 3 screens' };
});
check('guides.load', 'The player guide loads and shows every game in guides.json', async ({ open }) => {
  const { page, errs } = await open('guides/');
  await page.waitForSelector('section.mode', { timeout: 5000 }).catch(() => {});
  const n = await page.locator('section.mode').count();
  const want = JSON.parse(readFileSync(join(gameDir, 'guides/guides.json'), 'utf8')).modes.length;
  return { ok: n === want && !errs.length, detail: `${n} of ${want} guide pages` + (errs.length ? ' | ' + errs.join(' | ') : '') };
});
check('sync.guides', 'Every scene has an entry in guides/guides.json, and its pictures are there', async () => {
  const g = JSON.parse(readFileSync(join(gameDir, 'guides/guides.json'), 'utf8'));
  const miss = SCENES.filter((s) => !g.modes.some((m) => m.id === s)).map((s) => 'no guide entry: ' + s);
  const lost = g.modes.flatMap((m) => m.shots || []).filter(([f]) => !existsSync(join(gameDir, 'guides/img', f))).map(([f]) => 'no picture: ' + f);
  return { ok: !miss.length && !lost.length, detail: [...miss, ...lost].join(', ') || 'all scenes have one' };
});
check('sync.specs', 'Every scene has docs/specs/<id>.md with a Status line', async () => {
  const miss = SCENES.filter((s) => { const f = join(gameDir, 'docs/specs', s + '.md'); return !existsSync(f) || !/\*\*Status:\*\*/.test(readFileSync(f, 'utf8')); });
  return { ok: !miss.length, detail: miss.length ? 'no spec: ' + miss.join(', ') : 'all scenes have one' };
});
check('sync.names', 'No two files have names that differ only in capital letters: a Mac and Windows keep one of them', async () => {
  const seen = new Map(), twins = [];
  for (const f of readdirSync(gameDir, { recursive: true })) {
    if (/(^|[\\/])(node_modules|\.git)([\\/]|$)/.test(f)) continue;
    const same = seen.get(f.toLowerCase());
    if (same) twins.push(`${same} and ${f}`);
    seen.set(f.toLowerCase(), f);
  }
  return { ok: !twins.length, detail: twins.join(', ') || `${seen.size} names` };
});

/* ---------- run ---------- */
const todo = checks.filter((c) => wanted(c.id));
if (pick) console.log(`Tier ${pick.tier}: ${pick.why.join('; ')}`);
if (args.includes('--list')) { for (const c of todo) console.log(`${c.id.padEnd(28)} ${c.what}`); process.exit(0); }

const botFile = join(gameDir, 'qa', 'bots.js');
const bots = existsSync(botFile) ? (await import(pathToFileURL(botFile).href)).default : {};
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const out = resolve(opt('--out') || join(gameDir, 'scripts/qa/reports', stamp));
const shots = join(out, 'shots');
mkdirSync(shots, { recursive: true });

const srv = await serve(gameDir);
const base = srv.url.replace(/index\.html$/, '');
const browser = await launch();
const results = [], done = new Map();
const t0 = Date.now();
async function runCheck(c) {
  const contexts = [];
  // before: a script that runs first in the page. inside: the game is in a frame of another page (_headers forbids that for the real site)
  const open = async (path, ctxOpt = { viewport: { width: 1280, height: 800 } }, before = null, inside = false) => {
    const cx = await browser.newContext(ctxOpt); contexts.push(cx);
    await cx.addInitScript(blindfold, !SEES.test(c.id));
    if (before) await cx.addInitScript(before);
    const page = await cx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    if (inside) {
      await page.route(`${base}**`, async (q) => {
        const a = await q.fetch(), { 'x-frame-options': no, 'content-security-policy': csp = '', ...headers } = a.headers();
        await q.fulfill({ response: a, headers: { ...headers, 'content-security-policy': csp.replace(/frame-ancestors[^;]*;?/, '') } });
      });
      const frame = `<iframe src="${base}${path}" sandbox="allow-scripts allow-same-origin" style="display:block;width:1000px;height:640px;border:0"></iframe>`;
      await page.setContent(`<input id="chat">${frame}`, { waitUntil: 'load' });
      return { page, errs };
    }
    const resp = await page.goto(base + path, { waitUntil: 'load' });
    if (path.includes('test=1')) await ready(page);
    return { page, errs, resp };
  };
  const t = Date.now();
  let r;
  try { r = await c.run({ open, shots, bots }); } catch (e) { r = { ok: false, detail: 'crashed: ' + String(e.message).split('\n')[0] }; }
  for (const cx of contexts) await cx.close().catch(() => {}); // a busy browser may have closed it already: the other checks go on
  done.set(c, { id: c.id, what: c.what, ok: !!r.ok, detail: r.detail || '', ms: Date.now() - t });
  // print in the order of the list, as soon as the ones before are done
  while (results.length < todo.length && done.has(todo[results.length])) {
    const d = done.get(todo[results.length]);
    results.push(d);
    console.log(`${d.ok ? 'PASS' : 'FAIL'}  ${d.id.padEnd(28)} ${d.detail}`);
  }
}
const alone = todo.filter((c) => c.id.startsWith('perf.')), rest = todo.filter((c) => !alone.includes(c));
for (const c of alone) await runCheck(c);
await Promise.all(Array.from({ length: Number(opt('--jobs')) || Math.min(4, availableParallelism()) }, async () => { while (rest.length) await runCheck(rest.shift()); }));
await browser.close();
srv.close();

const fail = results.filter((r) => !r.ok).length;
const secs = Math.round((Date.now() - t0) / 1000);
const line = `QA ${pick ? pick.tier : 'only'}: ${results.length - fail} pass, ${fail} fail, ${secs} s`;
writeFileSync(join(out, 'report.json'), JSON.stringify({ tier: pick && pick.tier, why: pick && pick.why, secs, results }, null, 1));
const rows = results.map((r) => `| ${r.ok ? 'PASS' : '**FAIL**'} | ${r.id} | ${String(r.detail).replace(/\|/g, '/')} |`);
writeFileSync(join(out, 'report.md'), `# ${line}\n\n| Result | Check | Detail |\n|---|---|---|\n${rows.join('\n')}\n`);
console.log(`\n${line}\nReport: ${join(out, 'report.md')}`);
process.exit(fail ? 1 : 0);
