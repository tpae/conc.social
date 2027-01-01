// Reads GoldSrc-format maps (BSP version 30) and optional WAD3 textures from .bsp, .wad or .zip files.
// Everything is parsed in the page; nothing is uploaded. Units are roughly inches, Z is up.
const str = (dv, o, n) => { let s = ''; for (let i = 0; i < n; i++) { const c = dv.getUint8(o + i); if (!c) break; s += String.fromCharCode(c); } return s; };
const EPS = 0.03125, SOLID = -2, RAD = Math.PI / 180;
const vec = s => (s || '0 0 0').trim().split(/\s+/).map(Number);

export async function unzip(buf) {
  const dv = new DataView(buf), out = {};
  let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('That file is not a complete zip archive.');
  let o = dv.getUint32(e + 16, true);
  for (let i = 0, n = dv.getUint16(e + 10, true); i < n; i++) {
    const method = dv.getUint16(o + 10, true), size = dv.getUint32(o + 20, true), nl = dv.getUint16(o + 28, true);
    const name = str(dv, o + 46, nl), at = dv.getUint32(o + 42, true);
    if (/\.(bsp|wad)$/i.test(name)) {
      const start = at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true), raw = buf.slice(start, start + size);
      if (method === 0) out[name] = raw;
      else if (method === 8) out[name] = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      else throw new Error(`${name} uses zip compression method ${method}, which this loader can't read.`);
    }
    o += 46 + nl + dv.getUint16(o + 30, true) + dv.getUint16(o + 32, true);
  }
  return out;
}
// files: { name: ArrayBuffer }. Returns the map plus any texture packs, unpacked.
export async function openFiles(files) {
  const all = {};
  for (const [name, buf] of Object.entries(files)) Object.assign(all, buf.byteLength > 4 && new DataView(buf).getUint32(0, true) === 0x04034b50 ? await unzip(buf) : { [name]: buf });
  const key = Object.keys(all).find(k => /\.bsp$/i.test(k));
  return { name: key?.split('/').pop().replace(/\.bsp$/i, ''), bsp: all[key], wads: Object.keys(all).filter(k => /\.wad$/i.test(k)).map(k => all[k]) };
}

function miptex(dv, o) {
  const t = { name: str(dv, o, 16), w: dv.getUint32(o + 16, true), h: dv.getUint32(o + 20, true), data: null }, at = dv.getUint32(o + 24, true), { w, h } = t;
  if (!at || !w || !h || w * h > 4194304) return t;
  const pal = o + dv.getUint32(o + 36, true) + (w >> 3) * (h >> 3) + 2, cut = t.name[0] === '{';
  if (pal + 768 > dv.byteLength) return t;
  const data = t.data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const c = dv.getUint8(o + at + i), clear = cut && c === 255;
    for (let k = 0; k < 3; k++) data[i * 4 + k] = clear ? 0 : dv.getUint8(pal + c * 3 + k);
    data[i * 4 + 3] = clear ? 0 : 255;
  }
  return t;
}
function readWad(buf, want) {
  const dv = new DataView(buf); if (str(dv, 0, 4) !== 'WAD3') return;
  for (let i = 0, n = dv.getUint32(4, true), dir = dv.getUint32(8, true); i < n; i++) {
    const o = dir + i * 32, t = want[str(dv, o + 16, 16).toLowerCase()];
    if (t && !t.data && dv.getUint8(o + 12) === 0x43 && !dv.getUint8(o + 13)) t.data = miptex(dv, dv.getUint32(o, true)).data;
  }
}

export class BspWorld {
  // course: keep the brush entities that a training edit has placed over the map (walls, reset teleporters).
  // Edited-in brushes are the ones that carry their own "origin"; without `course` they are left out.
  constructor({ name, bsp, wads = [] }, { course = false } = {}) {
    if (!bsp) throw new Error('No .bsp map was found in that file.');
    const dv = this.dv = new DataView(bsp);
    if (dv.getInt32(0, true) !== 30) throw new Error(`Expected a version 30 map, but this one is version ${dv.getInt32(0, true)}.`);
    this.name = name; this.course = course;
    const L = this.L = i => ({ o: dv.getInt32(4 + i * 8, true), n: dv.getInt32(8 + i * 8, true) });
    const pl = L(1), nd = L(5), lf = L(10), cn = L(9), md = L(14);
    this.planes = new Float32Array(pl.n / 20 * 4);
    for (let i = 0; i < pl.n / 20; i++) for (let k = 0; k < 4; k++) this.planes[i * 4 + k] = dv.getFloat32(pl.o + i * 20 + k * 4, true);
    // Both trees are stored as [plane, front, back]; a negative child is that region's contents.
    const nn = nd.n / 24, nc = cn.n / 8, leaf = i => dv.getInt32(lf.o + i * 28, true);
    this.nodes = new Int32Array(nn * 3); this.clip = new Int32Array(nc * 3);
    for (let i = 0; i < nn; i++) {
      this.nodes[i * 3] = dv.getInt32(nd.o + i * 24, true);
      for (let k = 0; k < 2; k++) { const c = dv.getInt16(nd.o + i * 24 + 4 + k * 2, true); this.nodes[i * 3 + 1 + k] = c >= 0 ? c : leaf(-c - 1); }
    }
    for (let i = 0; i < nc; i++) {
      this.clip[i * 3] = dv.getInt32(cn.o + i * 8, true);
      for (let k = 0; k < 2; k++) { const c = dv.getUint16(cn.o + i * 8 + 4 + k * 2, true); this.clip[i * 3 + 1 + k] = c < nc ? c : c - 65536; }
    }
    this.models = [];
    for (let i = 0; i < md.n / 64; i++) {
      const o = md.o + i * 64, v = k => dv.getFloat32(o + k * 4, true), h = k => dv.getInt32(o + 36 + k * 4, true);
      this.models.push({ lo: [v(0), v(1), v(2)], hi: [v(3), v(4), v(5)], heads: [h(0), h(1), h(3)], face: dv.getInt32(o + 56, true), faces: dv.getInt32(o + 60, true), at: [0, 0, 0] });
    }
    this.readEntities(str(dv, L(0).o, L(0).n));
    this.readTextures(wads);
  }

  readEntities(text) {
    const ents = this.ents = [...text.matchAll(/\{([^}]*)\}/g)].map(m => Object.fromEntries([...m[1].matchAll(/"([^"]*)"\s*"([^"]*)"/g)].map(x => [x[1], x[2]])));
    this.solid = [this.models[0]]; this.draw = [{ m: this.models[0], alpha: 1 }];
    this.ladders = []; this.pushes = []; this.teleports = []; this.stages = {}; this.glows = []; this.waters = []; this.finish = []; this.numbered = false;
    const sp = [[], []], yaw = [0, 0], starts = [[], []], flags = [], caps = [null, null], supplies = [], dest = {}, seen = new Set();
    for (const e of ents) {
      const c = e.classname || '', M = e.model?.[0] === '*' ? this.models[+e.model.slice(1)] : null, at = vec(e.origin);
      if (c === 'light_environment' && !this.sun) this.sun = (e._light || '').split(/\s+/).slice(0, 3).map(Number);
      if (M) {
        const added = !!e.origin; if (added && !this.course) continue;
        const key = c + e.model + e.origin; if (seen.has(key)) continue; seen.add(key);
        const m = { ...M, at, lo: M.lo.map((x, i) => x + at[i]), hi: M.hi.map((x, i) => x + at[i]) }, mode = +(e.rendermode || 0), amt = +(e.renderamt || 0);
        if (/^func_(wall|breakable|button|rot_button|conveyor|pushable|train|plat|tracktrain)$/.test(c)) this.solid.push(m);
        if (c === 'func_wall_toggle') { if (+(e.spawnflags || 0) & 1) continue; this.solid.push(m); }
        if (c === 'func_ladder') this.ladders.push(m);
        if (c === 'func_water') this.waters.push(m);
        if (/^trigger_(multiple|once)$/.test(c) && +e.increase_team1 > 0) this.finish.push(m); // a solo map scores you for getting here
        if (c === 'trigger_teleport') this.teleports.push({ lo: m.lo, hi: m.hi, target: e.target });
        if (c === 'trigger_push') { const a = vec(e.angles || `0 ${e.angle || 0} 0`), s = +(e.speed || 100);
          this.pushes.push({ lo: m.lo, hi: m.hi, v: +e.angle === -1 ? [0, 0, s] : [Math.cos(a[1] * RAD) * Math.cos(a[0] * RAD) * s, Math.sin(a[1] * RAD) * Math.cos(a[0] * RAD) * s, -Math.sin(a[0] * RAD) * s] }); }
        // Doors stand open: neither solid nor drawn.
        if (/^func_/.test(c) && !/ladder|door|buyzone|bomb|nobuild|nogrenades/.test(c) && (!mode || amt > 1)) this.draw.push({ m, alpha: mode && mode !== 4 ? amt / 255 : 1 });
        const t = +e.team_no - 1;
        if (/^(i_t_g|info_tfgoal)$/.test(c) && e.items_allowed && (t === 0 || t === 1)) caps[t] = [(m.lo[0] + m.hi[0]) / 2, (m.lo[1] + m.hi[1]) / 2, m.hi[2] + 38];
        continue;
      }
      const facing = vec(e.angles || `0 ${e.angle || 0} 0`)[1] * RAD, team = +e.team_no - 1;
      if ((c === 'info_player_teamspawn' || c === 'i_p_t') && (team === 0 || team === 1)) { if (!sp[team].length) yaw[team] = facing; at.yaw = facing; sp[team].push(at); }
      if (c === 'info_player_start') starts[0].push(at); if (c === 'info_player_deathmatch') starts[1].push(at);
      if (c === 'info_teleport_destination') dest[e.targetname] = { p: at, yaw: facing };
      if (c === 'item_tfgoal' && /^[12]$/.test(e.goal_no) && !e.hasnt_item_from_group) flags.push(at);
      if (c === 'env_glow') this.glows.push(at);
      const pack = /^(info_tfgoal|i_t_g)$/.test(c) && /pack/i.test(e.mdl || '');
      if (pack || /^(item_(health|battery|armor)|ammo_)/.test(c)) {
        const own = ['no_grenades_1', 'no_grenades_2', 'health', 'armorvalue'].some(k => +e[k] > 0), n = k => Math.max(0, +(e[k] || 0)); // what the bag hands out is up to the map
        const s = { p: at, wait: own ? +(e.wait || 0) : Math.max(3, +(e.wait || 15)), stage: 0, text: '', give: own ? { can: n('no_grenades_1'), surge: n('no_grenades_2'), hp: n('health'), armor: n('armorvalue') } : { can: 4, surge: 4, hp: 60, armor: 50 } }, m = /^\[(\d+)\]\s*(.*)/.exec(e.message || '');
        if (m) { this.numbered = true; s.stage = +m[1]; s.text = m[2]; const g = this.stages[s.stage] ||= { text: m[2], p: at, yaw: facing }; g.text = m[2]; }
        if (this.course || !s.stage) supplies.push(s);
      }
    }
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), fit = l => l.map(p => { const q = this.settle(p); if (q) q.yaw = p.yaw; return q; }).filter(Boolean);
    for (const t of [0, 1]) { sp[t] = fit(sp[t]); if (!sp[t].length) sp[t] = fit(starts[t]); }
    if (!sp[0].length && !sp[1].length) throw new Error('This map has no player spawn points.');
    this.versus = !!(sp[0].length && sp[1].length); // two crews can play here
    // Drop-off points say which side is whose. Discard spawns that an edit has moved into the other team's side.
    if (caps[0] && caps[1]) for (const t of [0, 1]) { const own = sp[t].filter(p => d(p, caps[t]) < d(p, caps[1 - t])); if (own.length || sp[1 - t].length) sp[t] = own; }
    // Edited maps often drop one team's spawns. Try the point-symmetric spots, then fall back to splitting the list.
    if (this.course && !this.versus) { const all = sp[0].length ? sp[0] : sp[1]; sp[0] = all; sp[1] = all.slice(); }
    for (const t of [0, 1]) if (sp[t].length < 2) {
      const o = sp[1 - t], turned = fit(o.map(p => Object.assign([-p[0], -p[1], p[2]], { yaw: p.yaw === undefined ? undefined : p.yaw + Math.PI })));
      if (turned.length) { sp[t] = turned; yaw[t] = yaw[1 - t] + Math.PI; } else if (!sp[t].length) { sp[t] = o.length > 1 ? o.splice(o.length >> 1) : o.slice(); yaw[t] = yaw[1 - t]; }
    }
    const mid = sp.map(a => a.reduce((s, p) => s.map((x, i) => x + p[i] / a.length), [0, 0, 0])), cores = [null, null];
    for (const f of flags) { const ref = caps[0] && caps[1] ? caps : mid, t = d(f, ref[0]) < d(f, ref[1]) ? 0 : 1, p = this.settle(f); if (p && !cores[t]) cores[t] = p; }
    // Stage starts are the numbered teleport targets (jump2, jump3... or tm1, tm2...): the prefix used most often wins.
    const sets = {}; for (const k in dest) { const m = /^(.*?)(\d+)$/.exec(k); if (m) (sets[m[1]] ||= []).push(k); }
    const prefix = Object.keys(sets).filter(k => sets[k].length > 2).sort((a, b) => sets[b].length - sets[a].length)[0];
    this.stageOf = k => prefix !== undefined && dest[k] && k.startsWith(prefix) && /^\d+$/.test(k.slice(prefix.length)) ? +k.slice(prefix.length) : 0;
    for (const k in dest) { const p = this.settle([dest[k].p[0], dest[k].p[1], dest[k].p[2] + 36], false) || dest[k].p; dest[k].p = p; const n = this.stageOf(k); if (n) this.stages[n] = { text: this.stages[n]?.text || '', ...dest[k], p: this.trace(p, [p[0], p[1], p[2] - 512], 1).end }; } // some targets float: a stage starts on the floor below, or walking in would not count
    for (const t of this.teleports) t.to = dest[t.target]; this.teleports = this.teleports.filter(t => t.to);
    // Where to head for the finish: the trigger itself, or the highest portal that leads to it.
    if (this.finish.length) { const m = this.finish[0], mid = [0, 1, 2].map(i => (m.lo[i] + m.hi[i]) / 2), via = this.teleports.filter(t => Math.hypot(t.to.p[0] - mid[0], t.to.p[1] - mid[1]) < 120).sort((a, b) => b.lo[2] - a.lo[2])[0]; this.exit = via ? [0, 1, 2].map(i => (via.lo[i] + via.hi[i]) / 2) : mid;
      // No shortcuts: only the exit portal leads to the finish, and only portals close to a stage lead to it. This map hides a way from stage 2 straight to the end.
      if (this.course && via) this.teleports = this.teleports.filter(t => t === via || (Math.hypot(t.to.p[0] - mid[0], t.to.p[1] - mid[1]) >= 120 && (!this.stageOf(t.target) || Math.hypot(t.to.p[0] - (t.lo[0] + t.hi[0]) / 2, t.to.p[1] - (t.lo[1] + t.hi[1]) / 2) < 2000))); }
    this.spawns = sp; this.spawnYaw = yaw; this.supplies = supplies;
    this.cores = [0, 1].map(t => cores[t] || sp[t][0].slice()); this.caps = [0, 1].map(t => caps[t] || this.cores[t].slice());
  }
  // A clear standing position at or just above a point, dropped to the floor.
  settle(p, drop = true) {
    for (const up of [0, 18, 37, 60]) { const a = [p[0], p[1], p[2] + up]; if (!this.trace(a, a, 1).solid) return !drop ? a : this.trace(a, [a[0], a[1], a[2] - 512], 1).end; }
    return null;
  }

  // hull: 0 = point, 1 = standing player, 2 = crouched player. Returns { f, n, end, solid }.
  trace(a, b, hull = 0) {
    let f = 1, n = null, solid = false; const list = this.solid, px = hull ? 17 : 1, pz = hull === 1 ? 37 : hull ? 19 : 1;
    const x0 = Math.min(a[0], b[0]) - px, x1 = Math.max(a[0], b[0]) + px, y0 = Math.min(a[1], b[1]) - px, y1 = Math.max(a[1], b[1]) + px, z0 = Math.min(a[2], b[2]) - pz, z1 = Math.max(a[2], b[2]) + pz;
    for (let i = 0; i < list.length; i++) {
      const m = list[i]; if (i && (m.lo[0] > x1 || m.hi[0] < x0 || m.lo[1] > y1 || m.hi[1] < y0 || m.lo[2] > z1 || m.hi[2] < z0)) continue;
      const o = m.at, A = i ? [a[0] - o[0], a[1] - o[1], a[2] - o[2]] : a, B = i ? [b[0] - o[0], b[1] - o[1], b[2] - o[2]] : b;
      const t = { f: 1, n: null, solid: false, all: true, tree: hull ? this.clip : this.nodes, head: m.heads[hull] };
      this.sweep(t, t.head, 0, 1, A, B);
      if (t.solid || t.all) { solid = true; f = 0; }
      if (t.f < f) { f = t.f; n = t.n; }
    }
    return { f, n: n || [0, 0, 1], solid, end: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f] };
  }
  contents(tree, num, p) {
    const P = this.planes;
    while (num >= 0) { const q = tree[num * 3] * 4; num = tree[num * 3 + (P[q] * p[0] + P[q + 1] * p[1] + P[q + 2] * p[2] - P[q + 3] < 0 ? 2 : 1)]; }
    return num;
  }
  sweep(t, num, f1, f2, a, b) {
    if (num < 0) { if (num === SOLID) t.solid = true; else t.all = false; return true; }
    const P = this.planes, q = t.tree[num * 3] * 4;
    const d1 = P[q] * a[0] + P[q + 1] * a[1] + P[q + 2] * a[2] - P[q + 3], d2 = P[q] * b[0] + P[q + 1] * b[1] + P[q + 2] * b[2] - P[q + 3];
    if (d1 >= 0 && d2 >= 0) return this.sweep(t, t.tree[num * 3 + 1], f1, f2, a, b);
    if (d1 < 0 && d2 < 0) return this.sweep(t, t.tree[num * 3 + 2], f1, f2, a, b);
    let k = Math.min(1, Math.max(0, (d1 < 0 ? d1 + EPS : d1 - EPS) / (d1 - d2)));
    const side = d1 < 0 ? 1 : 0, at = k => [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1]), a[2] + k * (b[2] - a[2])];
    let mf = f1 + (f2 - f1) * k, mid = at(k);
    if (!this.sweep(t, t.tree[num * 3 + 1 + side], f1, mf, a, mid)) return false;
    const other = t.tree[num * 3 + 2 - side];
    if (this.contents(t.tree, other, mid) !== SOLID) return this.sweep(t, other, mf, f2, mid, b);
    if (t.all) return false;
    const s = side ? -1 : 1; t.n = [P[q] * s, P[q + 1] * s, P[q + 2] * s];
    while (this.contents(t.tree, t.head, mid) === SOLID) { k -= .1; if (k < 0) break; mf = f1 + (f2 - f1) * k; mid = at(k); }
    t.f = Math.max(0, mf); return false;
  }
  water(p) { for (const m of this.waters) if (p[0] > m.lo[0] && p[0] < m.hi[0] && p[1] > m.lo[1] && p[1] < m.hi[1] && p[2] > m.lo[2] && p[2] < m.hi[2]) return true; return this.contents(this.nodes, this.models[0].heads[0], p) === -3; }

  readTextures(wads) {
    const { dv } = this, { o, n } = this.L(2); this.textures = []; const want = {};
    for (let i = 0; n && i < dv.getInt32(o, true); i++) { const at = dv.getInt32(o + 4 + i * 4, true); this.textures.push(at < 0 ? { name: '', w: 64, h: 64, data: null } : miptex(dv, o + at)); }
    for (const t of this.textures) if (!t.data) want[t.name.toLowerCase()] = t;
    for (const w of wads) readWad(w, want);
  }

  // Render data: triangles grouped by texture, plus one lightmap atlas.
  mesh() {
    const { dv } = this, V = this.L(3).o, E = this.L(12).o, S = this.L(13).o, T = this.L(6).o, F = this.L(7).o, LT = this.L(8);
    const A = 2048, atlas = new Uint8Array(A * A * 4).fill(128), groups = new Map(); let ax = 2, ay = 0, row = 2;
    for (const { m, alpha } of this.draw) for (let i = m.face; i < m.face + m.faces; i++) {
      const o = F + i * 20, ti = T + dv.getUint16(o + 10, true) * 40, mt = dv.getInt32(ti + 32, true), tex = this.textures[mt] || { name: '', w: 64, h: 64 };
      if (/^(sky|aaatrigger|clip|null|origin|hint|skip)/i.test(tex.name)) continue;
      const wide = m.at.some(x => x) || m !== this.models[0] ? m.hi[2] - m.lo[2] <= Math.max(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1]) : false;
      const pts = [], st = [], tv = k => dv.getFloat32(ti + k * 4, true);
      for (let e = 0, first = dv.getInt32(o + 4, true), c = dv.getUint16(o + 8, true); e < c; e++) {
        const se = dv.getInt32(S + (first + e) * 4, true), v = V + 12 * dv.getUint16(E + Math.abs(se) * 4 + (se < 0 ? 2 : 0), true);
        const p = [0, 4, 8].map(k => dv.getFloat32(v + k, true)); pts.push(p.map((x, k) => x + m.at[k]));
        st.push([0, 4].map(r => p[0] * tv(r) + p[1] * tv(r + 1) + p[2] * tv(r + 2) + tv(r + 3)));
      }
      if (tex.name[0] === '!' && wide && Math.max(...pts.map(p => p[2])) - Math.min(...pts.map(p => p[2])) > 1) continue; // sides of a pool sit inside its walls
      if (tex.name[0] === '!' && wide && m.hi[2] - m.lo[2] > 4 && Math.abs(pts[0][2] - m.lo[2]) < 2) continue; // and its underside lies exactly on the floor, where the two would flicker
      const lo = [0, 1].map(k => Math.floor(Math.min(...st.map(s => s[k])) / 16)), hi = [0, 1].map(k => Math.ceil(Math.max(...st.map(s => s[k])) / 16));
      const w = hi[0] - lo[0] + 1, h = hi[1] - lo[1] + 1, lit = dv.getInt32(o + 16, true); let lx = -1, ly = 0;
      if (LT.n && lit >= 0 && lit + w * h * 3 <= LT.n && w < 256 && h < 256) {
        if (ax + w > A) { ax = 0; ay += row; row = 0; }
        if (ay + h <= A) {
          lx = ax; ly = ay; ax += w; row = Math.max(row, h);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) atlas[((ly + y) * A + lx + x) * 4 + c] = dv.getUint8(LT.o + lit + (y * w + x) * 3 + c);
        }
      }
      const key = mt + ':' + alpha; if (!groups.has(key)) groups.set(key, { tex, alpha: tex.name[0] === '!' ? Math.min(alpha, .7) : alpha, pos: [], uv: [], lm: [] });
      const g = groups.get(key);
      for (let k = 1; k < pts.length - 1; k++) for (const j of [0, k + 1, k]) {
        g.pos.push(...pts[j]); g.uv.push(st[j][0] / tex.w, st[j][1] / tex.h);
        if (lx < 0) g.lm.push(.5 / A, .5 / A); else g.lm.push((lx + st[j][0] / 16 - lo[0] + .5) / A, (ly + st[j][1] / 16 - lo[1] + .5) / A);
      }
    }
    return { groups: [...groups.values()], atlas, size: A };
  }
}
