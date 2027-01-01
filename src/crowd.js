// Everyone else in the world. They are pictures of divers, not players in your game: your simulation never sees them.
import { CLASSES } from './game.js'; import { RATE, POSE, packPose, readPose, readWho, text, bytes } from './wire.js';
const now = () => performance.now(), gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), BUSY = 900; // messages a second that everyone in one world may send together
export class Crowd {
  constructor() { this.all = new Map(); this.list = []; this.state = 'looking'; this.events = []; this.link = null; this.last = 0; this.count = 0; this.spot = [0, 0, 0]; this.quiet = false; this.delay = 140; this.key = null; this.board = null; this.mineBest = null; }
  get rate() { return Math.min(RATE, BUSY / this.size); } // how often a diver in view reports: less often in a big crowd, so a world can hold it
  get size() { return this.all.size + 1; }
  // ---- what the connection tells us ----
  who(id, a, quiet) {
    const [name, cls, stage, best, caps, look] = readWho(a); let d = this.all.get(id);
    if (!d) this.all.set(id, d = { id, team: 0, ghost: true, alive: false, back: 0, p: [0, 0, 0], v: [0, 0, 0], yaw: 0, pitch: 0, slot: 0, buf: [], off: null, wrap: 0, seen: now(), caps });
    if (d.cls !== cls) d.guns = [CLASSES[cls].weapon, 'scatter']; if (!quiet && caps > d.caps && best) this.events.push({ type: 'finished', p: d, best }); Object.assign(d, { name, cls, stage, best, caps, look });
  }
  gone(id) { this.all.delete(id); }
  clear() { this.all.clear(); }
  pose(id, s) {
    const d = this.all.get(id); if (!d || !s) return; const t = now(); // the sender's 16-bit clock, unrolled
    if (d.raw !== undefined) { const step = (s.t - d.raw + 65536) % 65536; if (step > 32768 || step === 0) return; if (t - d.seen > 30000) { d.off = null; d.buf = []; } d.wrap += step; } d.raw = s.t; d.seen = t; s.t = d.wrap;
    const o = t - s.t; d.off = d.off === null || o < d.off ? o : d.off + (o - d.off) * .02; const was = d.buf.at(-1); if (was && s.n !== was.n) s.burst = s.at; d.buf.push(s); if (d.buf.length > 24) d.buf.shift();
  }
  // ---- once a frame ----
  update() {
    const t = now(); this.list = []; this.delay += (Math.max(140, 2100 / this.rate) - this.delay) * .02; // others are shown this many ms in the past, so movement stays smooth
    for (const d of this.all.values()) {
      const B = d.buf; if (!B.length || t - d.seen > 12000) { d.alive = false; continue; } const at = t - d.off - this.delay; let i = B.length - 1; while (i > 0 && B[i].t > at) i--; const a = B[i], b = B[i + 1] || a;
      const jump = gap(a.p, b.p) > 60 + (b.t - a.t) * 3, k = a === b || jump ? 0 : Math.min(1, Math.max(0, (at - a.t) / (b.t - a.t))), late = a === b ? Math.min(.12, Math.max(0, (at - a.t) / 1000)) : 0, mix = (x, y) => x.map((q, j) => q + (y[j] - q) * k), turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      d.p = mix(a.p, b.p).map((x, j) => x + a.v[j] * late * (a.ground && j === 2 ? 0 : 1)); d.v = mix(a.v, b.v); d.yaw = a.yaw + turn * k; d.pitch = a.pitch + (b.pitch - a.pitch) * k; d.alive = a.up; Object.assign(d, { duck: a.duck, ground: a.ground, away: a.away, prime: a.prime ? { kind: 'surge' } : null });
      for (const s of B) if (s.burst && s.t <= at) { if (at - s.t < 1000) this.events.push({ type: 'surge', at: s.burst, ghost: true, who: d }); s.burst = null; }
      this.list.push(d);
    }
  }
  // ---- telling others about me ----
  share(me, away, force) { if (force) this.last = this.yaw = 0;
    const t = now(); if (!this.link || !me || t - this.last < 1000 / (this.quiet ? Math.min(2, this.rate) : this.rate) - 4) return; const still = !me.v.some(x => Math.abs(x) > 1) && !me.prime && me.yaw === this.yaw && me.pitch === this.tilt && away === this.idle && this.count === this.told; if (still && t - this.last < 1000) return;
    this.last = t; this.yaw = me.yaw; this.tilt = me.pitch; this.idle = away; this.told = this.count; this.link.pose(packPose({ t, p: me.p, v: me.v, yaw: me.yaw, pitch: me.pitch, up: me.alive, duck: me.duck, ground: me.ground, away, prime: me.prime?.kind === 'surge', n: this.count, at: this.spot }));
  }
  run(t, help = false) { this.link?.run?.(t, help); } // 0 when my clock starts, my time when I reach the end: the server checks it for the finishers board
  async refresh() { if (this.key && this.link?.run) try { const r = await fetch('./api/board'); if (r.ok) this.board = await r.json(); } catch {} }
  burst(at) { this.count++; this.spot = at; }
  tell(me) { const w = [me.name, me.cls, me.run.stage, me.best || 0, me.caps, me.look], k = JSON.stringify(w); this.mine = w; if (this.link && k !== this.said) { this.said = k; this.link.who(w); } }
}

// ---- ways to reach other people ----
// The game's own server, when the page came from one.
function socket(crowd, url) {
  let ws, wait = 1000, hello; const open = () => {
    ws = new WebSocket(url); ws.binaryType = 'arraybuffer'; let mine = null; const later = setTimeout(() => ws.close(), 10000);
    ws.onopen = () => ws.send(JSON.stringify({ join: crowd.mine, key: crowd.key }));
    ws.onmessage = e => {
      if (typeof e.data !== 'string') { for (let o = 0; o + POSE + 2 <= e.data.byteLength; o += POSE + 2) { const b = new Uint8Array(e.data, o, POSE + 2); crowd.pose(b[0] << 8 | b[1], readPose(b.subarray(2))); } return; }
      const m = JSON.parse(e.data); if (m.you) { clearTimeout(later); mine = m.you; wait = 1000; crowd.clear(); for (const [id, ...w] of m.all) crowd.who(id, w, true); crowd.state = 'on'; crowd.said = null; crowd.link = { pose: b => ws.readyState === 1 && ws.bufferedAmount < 2e4 && ws.send(b), who: w => ws.readyState === 1 && ws.send(JSON.stringify({ who: w })), run: (t, help) => ws.readyState === 1 && ws.send(JSON.stringify(help ? { run: t, help: 1 } : { run: t })) }; crowd.refresh(); }
      else if (m.in && m.in[0] !== mine) crowd.who(m.in[0], m.in.slice(1), true); else if (m.mine) crowd.mineBest = m.mine; else if (m.ran) { if (m.ran.rank) crowd.mineBest = m.ran; crowd.events.push({ type: 'ran', ...m.ran }); } else if (m.made) { if (m.made[0] !== mine) crowd.events.push({ type: 'made', name: m.made[1], time: m.made[2], rank: m.made[3] }); setTimeout(() => crowd.refresh(), Math.random() * 1500); } else if (m.out) crowd.gone(m.out);
    };
    ws.onclose = () => { clearTimeout(later); crowd.link = null; crowd.clear(); crowd.state = 'lost'; setTimeout(open, wait * (.7 + Math.random() * .6)); wait = Math.min(15000, wait * 1.7); };
  }; open();
}
// On claude.ai, the page's own live room.
function room(crowd, r) {
  const off = () => { crowd.link = null; crowd.clear(); crowd.state = 'alone'; }, send = p => r.presence(p).catch(() => {});
  r.onPeers(({ peers, left }) => {
    for (const q of left) crowd.gone(q.peer);
    for (const q of peers) { if (q.sameTab || q.kind !== 'viewer' || !Array.isArray(q.presence.w)) continue; const w = JSON.stringify(q.presence.w), d = crowd.all.get(q.peer); if (!d || d.w !== w) { crowd.who(q.peer, q.presence.w, !d); crowd.all.get(q.peer).w = w; } crowd.pose(q.peer, readPose(bytes(q.presence.s))); }
  }, off);
  r.onConnection(on => { crowd.state = on ? 'on' : 'lost'; }, off); crowd.link = { pose: b => send({ s: text(b) }), who: w => send({ w }) }; crowd.said = null;
}
export async function meet(crowd) {
  try { const a = await fetch('./api'); if (a.ok && (a.headers.get('content-type') || '').includes('json') && (await a.json()).online) return socket(crowd, `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${location.pathname.replace(/[^/]*$/, '')}play`); } catch {}
  try { const r = await window.claude?.use?.('room'); if (r) return room(crowd, r); } catch {} crowd.state = 'alone';
}
