// The same shared world on Cloudflare: static files from ./dist, and one Durable Object per world.
import { DurableObject } from 'cloudflare:workers'; import { Sea, FULL } from './src/sea.js'; import { Board } from './src/board.js'; import { RATE } from './src/wire.js';
// The finishers board: one object for the whole site, with its own small database.
export class Finishers extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.board = new Board((q, ...v) => ctx.storage.sql.exec(q, ...v).toArray()); }
  add(e) { return this.board.add(e); } find(key) { return this.board.find(key); } top() { return this.board.top(); }
}
const finishers = env => env.BOARD.get(env.BOARD.idFromName('board'));
export class World extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sea = new Sea({ add: e => finishers(env).add(e), find: k => finishers(env).find(k) }); this.open = 0; this.timer = null; }
  async fetch() {
    if (this.open >= FULL) return new Response('full', { status: 503 }); this.open++;
    const [client, ws] = Object.values(new WebSocketPair()); ws.accept(); ws.binaryType = 'arraybuffer'; let joined = false, done = false; const late = setTimeout(() => joined || ws.close(1008, 'No join request.'), 8000);
    const end = () => { if (done) return; done = true; clearTimeout(late); this.open--; this.sea.leave(ws); if (!this.open) { clearInterval(this.timer); this.timer = null; } };
    ws.addEventListener('message', e => {
      if (joined) { if (!this.sea.message(ws, e.data)) { ws.close(1008, 'Too many messages.'); end(); } return; } if (typeof e.data !== 'string' || e.data.length > 400) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m?.join) { joined = true; this.sea.join(ws, m.join, m.key); }
    }); ws.addEventListener('close', () => { try { ws.close(); } catch {} end(); }); ws.addEventListener('error', end);
    this.timer ??= setInterval(() => this.sea.tick(), 1000 / RATE); return new Response(null, { status: 101, webSocket: client });
  }
}
export default {
  async fetch(q, env) {
    const u = new URL(q.url); if (u.pathname === '/api') return Response.json({ online: true }, { headers: { 'cache-control': 'no-store' } }); if (u.pathname === '/api/board') return Response.json(await finishers(env).top(), { headers: { 'cache-control': 'no-store' } }); if (u.pathname !== '/play') return env.ASSETS.fetch(q);
    if (q.headers.get('upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 }); const from = q.headers.get('origin'); try { if (from && new URL(from).host !== u.host) return new Response('Forbidden', { status: 403 }); } catch { return new Response('Forbidden', { status: 403 }); }
    for (let n = 1; n <= 20; n++) { const r = await env.WORLD.get(env.WORLD.idFromName('world-' + n)).fetch(q); if (r.status !== 503) return r; } return new Response('Every world is full', { status: 503 });
  },
};
