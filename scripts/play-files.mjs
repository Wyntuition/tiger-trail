#!/usr/bin/env node
// List the files that make up the playable game, for a private play link: the site's own files, without
// docs, tests and tools (.assetsignore). Usage: node scripts/play-files.mjs [--copy <new folder>] [--json]
//   --copy   makes a copy of the game in a new or empty folder, and lists the files there. The copy has no guide, because the
//            address of a folder, such as guides/, does not open on every host. It never changes a folder with something in it
//   --about  "two to four sentences on what the game is": for the copy, so that a search finds the page
//   --json   [{ as, path }], the form that an agent gives to its publish tool (Claude: publish_files)
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), option = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : ''; };
const skip = new Set([...readFileSync(join(root, '.assetsignore'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean), '_headers', 'studio', 'VERSION']);
let files = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f), as = relative(root, p);
    if (skip.has(f) || skip.has(as)) continue;
    if (statSync(p).isDirectory()) walk(p); else files.push({ as, path: p });
  }
})(root);

function copy(to) {
  if (existsSync(to) && readdirSync(to).length) throw new Error(`${to} has files in it. Choose a new folder`);
  mkdirSync(to, { recursive: true });
  files = files.filter(({ as }) => !/^(guides|js\/platform\/guide)\//.test(as) && !as.endsWith('.md'))
    .map(({ as, path }) => { cpSync(path, join(to, as)); return { as, path: join(to, as) }; });
  const change = (name, from, into) => {
    const p = join(to, name), was = readFileSync(p, 'utf8'), now = was.replace(from, into);
    if (now === was) throw new Error(`${name}: cannot find ${from}`);
    writeFileSync(p, now);
  };
  if (!/^\s*guides: false/m.test(readFileSync(join(to, 'js/game.js'), 'utf8'))) change('js/game.js', /^export default \{\n/m, 'export default {\n  guides: false,\n');
  const about = option('--about').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  if (about) change('index.html', /(<title>.*?<\/title>\n)/, (line) => `${line}<meta name="claude:search" content="${about}">\n`);
}
if (option('--copy')) copy(resolve(option('--copy')));
if (process.argv.includes('--json')) console.log(JSON.stringify(files, null, 1));
else for (const f of files) console.log(`${String(Math.ceil(statSync(f.path).size / 1024)).padStart(6)} KB  ${f.as}`);
