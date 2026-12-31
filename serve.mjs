// Serves the game and its shared world from one Node process. PORT and HOST can be set in the environment.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { WebSocketServer } from 'ws';
import { DatabaseSync } from 'node:sqlite'; import { Sea, FULL } from './src/sea.js'; import { Board } from './src/board.js'; import { RATE } from './src/wire.js';
const root = import.meta.dirname, port = +(process.env.PORT || 8000), host = process.env.HOST || '127.0.0.1', seas = [], type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' }, packed = new Map();

const file = process.env.BOARD || path.join(root, 'data/board.db'); if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true }); const db = new DatabaseSync(file), board = new Board((q, ...v) => db.prepare(q).all(...v)); // who made it to the end
function load(f) { const at = fs.statSync(f).mtimeMs, old = packed.get(f); if (old?.at === at) return old; const raw = fs.readFileSync(f), e = { at, raw, gz: zlib.gzipSync(raw), tag: `"${crypto.createHash('sha1').update(raw).digest('hex')}"` }; packed.set(f, e); return e; }
const server = http.createServer((q, r) => {
  let p; try { p = path.posix.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { r.writeHead(400); return r.end(); }
  if (p === '/api') { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return r.end(JSON.stringify({ online: true, divers: seas.reduce((n, s) => n + s.size, 0) })); }
  if (p === '/api/board') { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return r.end(JSON.stringify(board.top())); }
  if (p === '/') p = '/index.html'; const f = path.join(root, p); // only the game's own files are public
  if (!/^\/(index\.html$|(src|vendor|art)\/[\w.-]+$)/.test(p) || !fs.existsSync(f)) { r.writeHead(404); return r.end('Not found'); }
  const e = load(f), h = { 'content-type': type[path.extname(f)] || 'text/plain; charset=utf-8', 'cache-control': 'no-cache', etag: e.tag, vary: 'accept-encoding' }; if (q.headers['if-none-match'] === e.tag) { r.writeHead(304, h); return r.end(); }
  const gz = /\bgzip\b/.test(q.headers['accept-encoding'] || ''); r.writeHead(200, gz ? { ...h, 'content-encoding': 'gzip' } : h); r.end(gz ? e.gz : e.raw);
});
const wss = new WebSocketServer({ server, path: '/play', maxPayload: 512, verifyClient: ({ origin, req }) => { try { return !origin || new URL(origin).host === req.headers.host; } catch { return false; } } });
wss.on('error', () => {}); // reported by the http server below
wss.on('connection', ws => {
  let sea = null; ws.alive = true; ws.on('pong', () => ws.alive = true); ws.on('error', () => {}); const late = setTimeout(() => sea || ws.close(1008, 'No join request.'), 8000);
  ws.on('message', (data, binary) => {
    if (sea) { if (!sea.message(ws, binary ? data : String(data))) ws.close(1008, 'Too many messages.'); return; } let m; try { m = JSON.parse(data); } catch { return; } if (!m?.join) return;
    sea = seas.find(s => s.size < FULL); if (!sea) seas.push(sea = new Sea(board)); sea.join(ws, m.join, m.key); // a full world opens another one
  });
  ws.on('close', () => { clearTimeout(late); sea?.leave(ws); });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);
setInterval(() => { for (const s of seas) s.tick(); }, 1000 / RATE);
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Set PORT to another number.` : e.message); process.exit(1); });
server.listen(port, host, () => { console.log(`conc.social is running at http://localhost:${port}`); if (host !== '127.0.0.1') for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`On your network: http://${a.address}:${port}`); });
