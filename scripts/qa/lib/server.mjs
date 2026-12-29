// Small static web server for a game folder (from crab-adventures-site). It sends the headers from the game's
// _headers file (Cloudflare Pages format, '/*' block), so the strict CSP is the real one.
import { createServer } from 'node:http';
import { resolve, join, normalize, extname } from 'node:path';
import { readFile, readFileSync, existsSync } from 'node:fs';

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg',
};

export function readHeaders(root) {
  const out = {};
  const f = join(root, '_headers');
  if (!existsSync(f)) return out;
  let on = false;
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { on = line.trim() === '/*'; continue; }
    const i = line.indexOf(':');
    if (on && i > 0) {
      const name = line.slice(0, i).trim();
      if (/^strict-transport-security$/i.test(name)) continue; // not for plain http
      out[name] = line.slice(i + 1).trim().replace(/;\s*upgrade-insecure-requests/i, '');
    }
  }
  return out;
}

export async function serve(dir, port = 0, host = '127.0.0.1') {
  const root = resolve(dir);
  const headers = readHeaders(root);
  const server = createServer((req, res) => {
    const path = normalize(join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!path.startsWith(root)) { res.writeHead(403); return res.end(); }
    const file = path.endsWith('/') || path === root ? join(path, 'index.html') : path;
    readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  await new Promise((ok) => server.listen(port, host, ok));
  return { url: `http://${host === '0.0.0.0' ? 'localhost' : host}:${server.address().port}/index.html`, headers, close: () => server.close() };
}
