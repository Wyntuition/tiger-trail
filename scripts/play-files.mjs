#!/usr/bin/env node
// List the files that make up the playable game, for a private play link: the site's own files, without
// docs, tests and tools (.assetsignore). Usage: node scripts/play-files.mjs [--json]
//   --json  [{ as, path }], the form that an agent gives to its publish tool (Claude: publish_files)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skip = new Set([...readFileSync(join(root, '.assetsignore'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean), '_headers', 'studio', 'VERSION']);
const files = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f), as = relative(root, p);
    if (skip.has(f) || skip.has(as)) continue;
    if (statSync(p).isDirectory()) walk(p); else files.push({ as, path: p });
  }
})(root);
if (process.argv.includes('--json')) console.log(JSON.stringify(files, null, 1));
else for (const f of files) console.log(`${String(Math.ceil(statSync(f.path).size / 1024)).padStart(6)} KB  ${f.as}`);
