#!/usr/bin/env node
// Run the game on your computer, with the same security headers as the live site (_headers).
// Usage: node scripts/serve.mjs [port] [--lan]
//   port   default 8080
//   --lan  also listen on your network, so a phone on the same Wi-Fi can open it
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { serve } from './qa/lib/server.mjs';

const args = process.argv.slice(2);
const port = Number(args.find((a) => /^\d+$/.test(a)) || 8080);
const lan = args.includes('--lan');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srv = await serve(root, port, lan ? '0.0.0.0' : '127.0.0.1');
const base = srv.url.replace(/index\.html$/, '');
console.log(`The game is running from ${root}
  Play:        ${base}
  Test hook:   ${base}?test=1        (window.game in the console; time steps only when a test asks)
  One scene:   ${base}?mode=<id>     (a scene id from js/game.js)
  Look:        ${base}?style=pixel&pack=<name>   (style: cartoon, lowfi, pixel; pack: a pack name from js/game.js)
  Guides:      ${base}guides/`);
if (lan) for (const list of Object.values(networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`  Phone:       http://${a.address}:${port}/`);
console.log('Ctrl+C stops it. Edit a file, then reload the page (no build step).');
