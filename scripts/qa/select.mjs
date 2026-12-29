// Pick the QA checks for a tier (from crab-adventures-site scripts/qa/select.mjs, made general).
//
//   smoke    fast checks: boot, one render per scene, phone, computer, guide, sync
//   changed  smoke + speed and bot checks of each scene the changed files reach
//            (falls back to full when a shared file changes)
//   full     every check: before a release and after shared code changes
//
// A scene is js/scenes/<id>.js, and its id is the file name. "Reach" comes from the import
// graph: a scene owns its file and every file it imports. So a new scene needs no change here.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { execFileSync } from 'node:child_process';

// A change here can break any scene: run everything.
const SHARED = [/^js\/(main|game)\.js$/, /^js\/platform\//, /^index\.html$/, /^style\.css$/, /^_headers$/, /^wrangler\.jsonc$/, /^scripts\/qa\//, /^qa\//];
// A change here needs no game checks (smoke still runs).
const NO_GAME = [/\.md$/, /^docs\//, /^\.gitignore$/, /^\.assetsignore$/, /^scripts\/(deploy\.sh|serve\.mjs)$/];
export const SMOKE = ['boot*', 'screens*', 'render*', 'phone*', 'computer*', 'touch*', 'mouse*', 'keys*', 'kept*', 'end*', 'card*', 'guides*', 'sync*'];
const SCENE_CHECKS = (id) => [`perf.${id}`, `smooth.${id}`, `hitch.${id}`, `way.${id}`, `gameplay.${id}`, `gameplay.${id}.idle`, `players.${id}`];

// scene id -> its file
export function sceneFiles(repo) {
  const dir = join(repo, 'js/scenes');
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => [f.slice(0, -3), `js/scenes/${f}`]));
}
// Files a file reaches through static and dynamic imports (relative paths only)
function closure(repo, file, seen = new Set()) {
  if (seen.has(file) || !existsSync(join(repo, file))) return seen;
  seen.add(file);
  const src = readFileSync(join(repo, file), 'utf8');
  for (const m of src.matchAll(/(?:import|export)[^'"]*?from\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g)) closure(repo, normalize(join(dirname(file), m[1] || m[2])), seen);
  return seen;
}
export function changedFiles(repo, base = 'origin/main') {
  const run = (a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const mergeBase = run(['merge-base', base, 'HEAD'])[0];
  return [...new Set([...run(['diff', '--name-only', mergeBase]), ...run(['ls-files', '--others', '--exclude-standard'])])].sort();
}
// -> { tier, only (null = everything), scenes, why }
export function selectChecks(repo, tier, files = []) {
  const all = Object.keys(sceneFiles(repo));
  const full = (why) => ({ tier: 'full', only: null, scenes: all, why: [why] });
  if (tier === 'full') return full('full run');
  if (tier === 'smoke') return { tier, only: SMOKE, scenes: [], why: ['smoke run'] };
  const owners = Object.entries(sceneFiles(repo)).map(([id, f]) => [id, closure(repo, f)]);
  const why = [], scenes = new Set();
  for (const f of files) {
    if (SHARED.some((r) => r.test(f))) return full(`${f} is shared: full run`);
    if (NO_GAME.some((r) => r.test(f)) || f.startsWith('guides/')) continue;
    const hit = owners.filter(([, set]) => set.has(f)).map(([id]) => id);
    if (!hit.length && f.startsWith('js/')) return full(`${f} has no known owner: full run`);
    hit.forEach((m) => scenes.add(m));
    if (hit.length) why.push(`${f} -> ${hit.join(', ')}`);
  }
  return { tier, only: [...SMOKE, ...[...scenes].flatMap(SCENE_CHECKS)], scenes: [...scenes], why: why.length ? why : ['no scene files changed: smoke only'] };
}
