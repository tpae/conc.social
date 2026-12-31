// Walkability graph for bots, flood-filled from the spawns with real collision traces, so no hand-made waypoints are needed.
const G = 48, MAX = 16000;
export class Nav {
  constructor(world) {
    this.w = world; this.nodes = []; this.map = new Map(); this.edges = []; this.fields = new Map();
    for (const s of world.spawns.flat()) this.add(this.snap(s));
    for (let i = 0; i < this.nodes.length; i++) this.expand(i);
    this.back = this.nodes.map(() => []);
    this.edges.forEach((l, i) => l.forEach(e => this.back[e.to].push({ to: i, c: e.c })));
  }
  snap(p) {
    const a = [Math.round(p[0] / G) * G, Math.round(p[1] / G) * G, p[2] + 2];
    return this.w.trace([p[0], p[1], p[2] + 2], a, 1).f < 1 ? p.slice() : this.w.trace(a, [a[0], a[1], a[2] - 200], 1).end;
  }
  key(x, y, z) { return ((x + 512) * 1024 + y + 512) * 1024 + z + 512; }
  find(p) {
    const x = Math.round(p[0] / G), y = Math.round(p[1] / G), z = Math.round(p[2] / 16);
    for (const d of [0, 1, -1]) { const i = this.map.get(this.key(x, y, z + d)); if (i !== undefined && Math.abs(this.nodes[i][2] - p[2]) < 17) return i; }
    return -1;
  }
  add(p) {
    let i = this.find(p); if (i >= 0) return i; if (this.nodes.length >= MAX) return -1;
    i = this.nodes.length; this.nodes.push(p); this.edges.push([]);
    this.map.set(this.key(Math.round(p[0] / G), Math.round(p[1] / G), Math.round(p[2] / 16)), i); return i;
  }
  step(p, x, y, up) {
    const top = this.w.trace(p, [p[0], p[1], p[2] + up], 1).end, over = this.w.trace(top, [x, y, top[2]], 1); if (over.f < 1) return null;
    const deep = this.w.water(p) || this.w.water([x, y, top[2] - up - 320]) ? 1200 : 320; // sinking is safe
    const dn = this.w.trace(over.end, [x, y, top[2] - up - deep], 1);
    return dn.f < 1 && !dn.solid && dn.n[2] > .7 ? dn.end : null;
  }
  expand(i) {
    const p = this.nodes[i], bx = Math.round(p[0] / G), by = Math.round(p[1] / G);
    for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) {
      if (!dx && !dy) continue;
      const x = (bx + dx) * G, y = (by + dy) * G; let jump = false, q = this.step(p, x, y, 18);
      if (!q) { q = this.step(p, x, y, 43); jump = true; } if (!q) continue;
      this.link(i, q, jump);
    }
    // Swimming: rise through open water, then across onto a ledge or a higher bed.
    if (this.w.water(p)) for (let up = 72; up < 1400; up += 24) {
      if (this.w.trace(p, [p[0], p[1], p[2] + up], 1).f < 1) break;
      for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) { if (!dx && !dy) continue; const q = this.step(p, (bx + dx) * G, (by + dy) * G, up); if (q && q[2] > p[2] + 40) this.link(i, q, true, up); }
      if (!this.w.water([p[0], p[1], p[2] + up - 48])) break; // as high as a swimmer can climb out
    }
  }
  link(i, q, jump, swim = 0) {
      const p = this.nodes[i], to = this.add(q), drop = p[2] - q[2]; if (to < 0 || to === i) return;
      this.edges[i].push({ to, jump, c: Math.hypot(q[0] - p[0], q[1] - p[1]) + swim * 1.5 + (jump ? 60 : 0) + (drop > 60 ? 80 : 0) + (this.w.water(q) ? 60 : 0) });
  }
  near(p) {
    let best = -1, bd = 1e9; const x = Math.round(p[0] / G), y = Math.round(p[1] / G), z = Math.round(p[2] / 16);
    for (let r = 0; r < 4 && best < 0; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      for (let k = 3; k > -14; k--) { const n = this.map.get(this.key(x + i, y + j, z + k)); if (n === undefined) continue;
        const q = this.nodes[n], d = Math.hypot(q[0] - p[0], q[1] - p[1], (q[2] - p[2]) * 1.5); if (d < bd) { bd = d; best = n; } }
    }
    return best;
  }
  field(goal) { // walking distance from every node to the goal
    let f = this.fields.get(goal); if (f) return f;
    f = new Float32Array(this.nodes.length).fill(1e9); f[goal] = 0; const H = [[0, goal]];
    const push = e => { let i = H.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
    const pop = () => { const r = H[0], l = H.pop(); if (H.length) { H[0] = l; for (let i = 0; ;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[c], H[i]] = [H[i], H[c]]; i = c; } } return r; };
    while (H.length) { const [d, n] = pop(); if (d > f[n]) continue; for (const e of this.back[n]) if (d + e.c < f[e.to]) { f[e.to] = d + e.c; push([f[e.to], e.to]); } }
    if (this.fields.size > 40) this.fields.delete(this.fields.keys().next().value);
    this.fields.set(goal, f); return f;
  }
  dist(p, goal) { const a = this.near(p), g = this.near(goal); return a < 0 || g < 0 ? 1e9 : this.field(g)[a]; }
  // The furthest node down the route that can be reached in a straight line. `salt` varies the path between bots.
  route(p, goal, salt = 0) {
    const g = this.near(goal), s = this.near(p); if (g < 0 || s < 0) return null;
    const f = this.field(g); if (f[s] > 1e8) return null;
    let n = s, out = { p: this.nodes[s], jump: false }, jump = false;
    for (let i = 0; i < 5 && n !== g; i++) {
      let b = null, bc = 1e9; for (const e of this.edges[n]) { if (f[e.to] >= f[n]) continue; const c = f[e.to] + e.c + 30 * Math.abs(Math.sin(e.to * 12.9 + salt * 78.2)); if (c < bc) { bc = c; b = e; } }
      if (!b) break; const q = this.nodes[b.to]; if (!i) jump = b.jump;
      if (i && (b.jump || Math.abs(q[2] - p[2]) > 40 || this.w.trace([p[0], p[1], p[2] + 20], [q[0], q[1], q[2] + 20], 1).f < 1)) break;
      out = { p: q, jump }; n = b.to;
    }
    return n === g ? { p: goal, jump } : out;
  }
}
