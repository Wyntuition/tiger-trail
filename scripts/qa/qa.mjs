#!/usr/bin/env node
// QA run for a game made with the platform: boot, menus, CSP, rendering in every art style,
// speed, phone layout, the player guide, specs, and a bot for every scene.
// Generalised from crab-adventures-site scripts/qa/qa.mjs. Checks are in README.md beside it.
//
// Usage: node scripts/qa/qa.mjs [game-folder] [--tier smoke|changed|full] [--base ref] [--list] [--only a,b] [--out dir]
//   game-folder  default: this repo (the game is the repo root)
//   --tier       smoke (fast), changed (smoke + scenes your files reach), full (default)
//   --base       for --tier changed: compare with this ref (default origin/main)
//   --list       print the checks the tier picks, run nothing
//   --only       some checks: a group (render), an id (gameplay.play) or a prefix (gameplay.*)
//   --out        report folder (default scripts/qa/reports/<date-time>)
// Exit code: 0 when no check fails, 1 when one or more fail.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { serve } from './lib/server.mjs';
import { selectChecks, changedFiles, sceneFiles } from './select.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const VALUED = ['--only', '--out', '--tier', '--base'];
const gameDir = resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && VALUED.includes(args[i - 1]))) || join(HERE, '..', '..'));

const SCENES = Object.keys(sceneFiles(gameDir));
const TIER = opt('--tier') || (opt('--only') ? null : 'full');
const pick = TIER ? selectChecks(gameDir, TIER, TIER === 'changed' ? changedFiles(gameDir, opt('--base') || 'origin/main') : []) : null;
const only = opt('--only') ? opt('--only').split(',') : pick ? pick.only : null;
const wanted = (id) => !only || only.some((o) => o === id || o === id.split('.')[0] || (o.endsWith('*') && id.startsWith(o.slice(0, -1))));

/* ---------- checks ---------- */
const checks = [];
const check = (id, what, run) => checks.push({ id, what, run });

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
check('boot.keys', 'T changes the art style; each scene has a menu button', async ({ open }) => {
  const { page } = await open('?test=1');
  const before = await page.evaluate(() => window.game.style);
  await page.keyboard.press('t');
  const after = await page.evaluate(() => window.game.style);
  const n = await page.locator('nav#scenes button').count();
  return { ok: before !== after && n === SCENES.length, detail: `style ${before} -> ${after}, ${n} scene buttons` };
});
check('boot.restart', 'Restart puts the scene back to its start state', async ({ open }) => {
  const { page } = await open('?test=1');
  const r = await page.evaluate(() => {
    const g = window.game, snap = () => { try { return JSON.stringify(g.state); } catch (_) { return 'x'; } };
    g.reset(); const a = snap(); g.press('Space'); g.tap(); g.step(90); g.release('Space'); const mid = snap();
    document.getElementById('bRestart').click(); return { same: snap() === a, moved: mid !== a };
  });
  return { ok: r.same, detail: r.moved ? 'state moved, then came back' : 'state did not move in 90 steps (still checked)' };
});
for (const id of SCENES) {
  check(`render.${id}`, `${id}: draws a real picture in every art style and pack`, async ({ open, shots }) => {
    const { page, errs } = await open(`?test=1&mode=${id}`);
    const res = await page.evaluate(() => {
      const g = window.game, out = [];
      for (const p of g.packs) for (const s of g.styles) {
        g.setPack(p); g.setStyle(s); g.step(30); g.render();
        const c = g.core.cv, d = g.core.ctx.getImageData(0, 0, c.width, c.height).data, seen = new Set();
        for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3);
        out.push(`${p}/${s}:${seen.size}`);
      }
      g.setPack(g.packs[0]); g.setStyle('cartoon'); g.render();
      return out;
    });
    await page.locator('canvas').screenshot({ path: join(shots, `${id}.png`) });
    const flat = res.filter((r) => +r.split(':')[1] < 6);
    return { ok: !flat.length && !errs.length, detail: flat.length ? 'blank: ' + flat.join(', ') : errs.join(' | ') || `${res.length} looks drawn` };
  });
  check(`perf.${id}`, `${id}: a step takes under 2 ms and a frame under 12 ms`, async ({ open }) => {
    const { page } = await open(`?test=1&mode=${id}`);
    const r = await page.evaluate(() => {
      const g = window.game; g.step(60);
      let t = performance.now(); g.step(600); const step = (performance.now() - t) / 600;
      t = performance.now(); for (let i = 0; i < 60; i++) g.render(); const frame = (performance.now() - t) / 60;
      return { step, frame };
    });
    return { ok: r.step < 2 && r.frame < 12, detail: `step ${r.step.toFixed(3)} ms, frame ${r.frame.toFixed(2)} ms` };
  });
  check(`gameplay.${id}`, `${id}: the bot in qa/bots.js wins`, async ({ open, bots }) => {
    const bot = bots[id];
    if (!bot || !bot.win) return { ok: false, detail: `no bot: add ${id}: { win(g) {...} } to qa/bots.js` };
    const { page, errs } = await open(`?test=1&mode=${id}`);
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
}
check('phone.layout', 'Landscape phone (844x390): no sideways scroll, canvas at least 60% wide', async ({ open }) => {
  const { page } = await open('?test=1', { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, cw: document.getElementById('c').getBoundingClientRect().width }));
  return { ok: r.sw <= r.w && r.cw >= r.w * 0.6, detail: `page ${r.sw}/${r.w} px, canvas ${Math.round(r.cw)} px` };
});
check('guides.load', 'The player guide loads and shows every game in guides.json', async ({ open }) => {
  const { page, errs } = await open('guides/');
  await page.waitForSelector('section.mode', { timeout: 5000 }).catch(() => {});
  const n = await page.locator('section.mode').count();
  const want = JSON.parse(readFileSync(join(gameDir, 'guides/guides.json'), 'utf8')).modes.length;
  return { ok: n === want && !errs.length, detail: `${n} of ${want} guide pages` + (errs.length ? ' | ' + errs.join(' | ') : '') };
});
check('sync.guides', 'Every scene has an entry in guides/guides.json', async () => {
  const g = JSON.parse(readFileSync(join(gameDir, 'guides/guides.json'), 'utf8'));
  const miss = SCENES.filter((s) => !g.modes.some((m) => m.id === s));
  return { ok: !miss.length, detail: miss.length ? 'no guide entry: ' + miss.join(', ') : 'all scenes have one' };
});
check('sync.specs', 'Every scene has docs/specs/<id>.md with a Status line', async () => {
  const miss = SCENES.filter((s) => { const f = join(gameDir, 'docs/specs', s + '.md'); return !existsSync(f) || !/\*\*Status:\*\*/.test(readFileSync(f, 'utf8')); });
  return { ok: !miss.length, detail: miss.length ? 'no spec: ' + miss.join(', ') : 'all scenes have one' };
});

/* ---------- run ---------- */
const todo = checks.filter((c) => wanted(c.id));
if (pick) console.log(`Tier ${pick.tier}: ${pick.why.join('; ')}`);
if (args.includes('--list')) { for (const c of todo) console.log(`${c.id.padEnd(28)} ${c.what}`); process.exit(0); }

async function playwright() {
  try { return await import('playwright'); } catch (_) { /* try the others */ }
  for (const p of [HERE, process.cwd(), '/usr/lib/node_modules', '/usr/local/lib/node_modules']) { try { return createRequire(join(p, 'x.js'))('playwright'); } catch (_) { /* next */ } }
  throw new Error('Playwright not found. Run: cd scripts/qa && npm i && npx playwright install chromium');
}
const { chromium } = await playwright();
const botFile = join(gameDir, 'qa', 'bots.js');
const bots = existsSync(botFile) ? (await import(pathToFileURL(botFile).href)).default : {};
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const out = resolve(opt('--out') || join(gameDir, 'scripts/qa/reports', stamp));
const shots = join(out, 'shots');
mkdirSync(shots, { recursive: true });

const srv = await serve(gameDir);
const base = srv.url.replace(/index\.html$/, '');
const browser = await chromium.launch();
const results = [];
const t0 = Date.now();
for (const c of todo) {
  const contexts = [];
  const open = async (path, ctxOpt = { viewport: { width: 1280, height: 800 } }) => {
    const cx = await browser.newContext(ctxOpt); contexts.push(cx);
    const page = await cx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    const resp = await page.goto(base + path, { waitUntil: 'load' });
    if (path.includes('test=1')) await page.waitForFunction(() => window.game && window.game.ready, null, { timeout: 5000 }).catch(() => {});
    return { page, errs, resp };
  };
  const t = Date.now();
  let r;
  try { r = await c.run({ open, shots, bots }); } catch (e) { r = { ok: false, detail: 'crashed: ' + String(e.message).split('\n')[0] }; }
  for (const cx of contexts) await cx.close();
  results.push({ id: c.id, what: c.what, ok: !!r.ok, detail: r.detail || '', ms: Date.now() - t });
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${c.id.padEnd(28)} ${r.detail || ''}`);
}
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
