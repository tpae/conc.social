// One shared world, as the server sees it: it passes on who is here and where they are, and checks runs for the finishers board.
// Runs the same under Node (serve.mjs) and as a Cloudflare Durable Object (worker.mjs).
import { POSE, readWho } from './wire.js'; import { Run } from './board.js';
export const FULL = 150, NEAR = 36, FAR = 6; // people per world, and poses per message: the closest ones every time, the rest in turn
export class Sea {
  constructor(board = null) { this.divers = new Map(); this.ids = 0; this.board = board; this.left = new Map(); } // board: { add, find }, may answer later
  get size() { return this.divers.size; }
  join(conn, who, key) {
    do this.ids = this.ids % 65535 + 1; while ([...this.divers.values()].some(d => d.id === this.ids));
    const d = { id: this.ids, who: readWho(who), pose: null, at: null, turn: 0, count: 0, since: Date.now(), told: 0, fresh: false, key: /^[0-9a-f]{32}$/.test(key) ? key : null, run: new Run() };
    const now = Date.now(); for (const [k, x] of this.left) if (now - x.when > 300000) this.left.delete(k); if (d.key && this.left.has(d.key)) { d.run = this.left.get(d.key).run; this.left.delete(d.key); } // a dropped connection does not end a run
    conn.send(JSON.stringify({ you: d.id, all: [...this.divers.values()].map(o => [o.id, ...o.who]) })); this.tell({ in: [d.id, ...d.who] }); this.divers.set(conn, d);
    if (d.key && this.board) this.ask(() => this.board.find(d.key), mine => mine && this.post(conn, JSON.stringify({ mine })));
  }
  leave(conn) { const d = this.divers.get(conn); if (d && this.divers.delete(conn)) { if (d.key && d.run.from !== null) this.left.set(d.key, { run: d.run, when: Date.now() }); this.tell({ out: d.id }); } }
  async ask(f, then) { try { then(await f()); } catch (e) { console.error('finishers board:', e); then(null); } }
  ran(conn, d, said, now, help) { // 0: off the start. A number of seconds: through the exit
    if (said === 0) return d.run.go(now); const time = d.run.done(said, now), no = why => this.post(conn, JSON.stringify({ ran: { why } })); if (!this.board || !d.key || time === null) return no('unchecked');
    this.ask(() => this.board.add({ key: d.key, name: d.who[0], cls: d.who[1], look: d.who[5], time, help }), r => { if (!r) return no('error'); this.post(conn, JSON.stringify({ ran: r })); this.tell({ made: [d.id, d.who[0], time, r.rank, r.record] }); });
  }
  tell(m) { const s = JSON.stringify(m); for (const c of this.divers.keys()) this.post(c, s); }
  post(conn, m) { try { conn.send(m); } catch {} }
  message(conn, m) { // returns false when this connection should be dropped
    const d = this.divers.get(conn), now = Date.now(); if (!d) return true; if (now - d.since > 1000) { d.since = now; d.count = 0; } if (++d.count > 80) return false;
    if (typeof m !== 'string') { const b = new Uint8Array(m); if (b.byteLength !== POSE) return true; d.pose = b; /* a real copy: Node's Buffer.slice shares memory with other messages */ const v = new DataView(d.pose.buffer); d.at = [v.getInt16(2), v.getInt16(4), v.getInt16(6)]; d.fresh = true; d.run.pose(d.at.map(x => x / 4), now); return true; }
    if (m.length > 400) return true; try { const j = JSON.parse(m), w = j?.who; if (typeof j?.run === 'number') this.ran(conn, d, j.run, now, j.help === 1); if (!w || now - d.told < 100) return true; d.told = now; d.who = readWho(w); this.tell({ in: [d.id, ...d.who] }); } catch {} return true;
  }
  tick() {
    const live = []; for (const d of this.divers.values()) if (d.pose && (d.fresh || d.turn % 15 === 0)) live.push(d); const gap = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    for (const [conn, me] of this.divers) {
      me.turn++; let list = live.filter(d => d !== me); if (!list.length || conn.bufferedAmount > 2e5) continue;
      if (list.length > NEAR + FAR && me.at) { const by = list.map(d => [gap(d.at, me.at), d]).sort((a, b) => a[0] - b[0]).map(x => x[1]), rest = by.slice(NEAR), k = me.turn * FAR % rest.length; list = [...by.slice(0, NEAR), ...rest.concat(rest).slice(k, k + FAR)]; }
      const out = new Uint8Array(list.length * (POSE + 2)); list.forEach((d, i) => { const o = i * (POSE + 2); out[o] = d.id >> 8; out[o + 1] = d.id & 255; out.set(d.pose, o + 2); }); this.post(conn, out);
    }
    for (const d of this.divers.values()) d.fresh = false;
  }
}
