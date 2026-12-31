// The simulation: movement, weapons, grenades, beacons and bots. No rendering here; view and audio read `events`.
import { Nav } from './nav.js';
const { sin, cos, atan2, hypot, min, max, abs, PI, random } = Math;
export const clamp = (x, a, b) => min(b, max(a, x));
const rnd = (a = 1, b) => b === undefined ? random() * a : a + random() * (b - a);
export const wrap = a => { a = (a + PI) % (2 * PI); return a < 0 ? a + PI : a - PI; };
export const aim = (yaw, pitch) => [cos(yaw) * cos(pitch), sin(yaw) * cos(pitch), sin(pitch)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], along = (p, d, s) => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
export const gap = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const TEAMS = ['Azure', 'Coral'];
// The two conc classes carry what TFC's Scout and Medic do: speed, health, armour and spawn counts are from the game's
// SDK (cl_dll/tf_defs.h). `surge` is concs and `can` canisters, each [on spawn, most carried].
export const CLASSES = {
  skimmer: { name: 'Skimmer', role: 'Fast and light. Spawns with 3 concs', hp: 75, armor: [25, 50], speed: 400, weapon: 'rattler', surge: [3, 3], can: [0, 0], fall: .5 },
  rigger: { name: 'Rigger', role: 'Slower, tougher, heals. 2 concs, 2 canisters', hp: 90, armor: [50, 100], speed: 320, weapon: 'rivet', surge: [2, 3], can: [2, 4], regen: 2 / 3 },
  breaker: { name: 'Breaker', role: 'Slow and explosive', hp: 170, armor: [0, 0], speed: 255, weapon: 'lobber', surge: [0, 0], can: [3, 4] },
  lookout: { name: 'Lookout', role: 'Long-range charge shots', hp: 90, armor: [0, 50], speed: 300, weapon: 'coil', surge: [0, 0], can: [2, 4] },
};
export const CONCERS = Object.keys(CLASSES).filter(k => CLASSES[k].surge[1]);
export const WEAPONS = {
  rattler: { name: 'Rattler', rate: .08, dmg: 9, clip: 36, ammo: 180, reload: 1.7, spread: .008, bloom: .0035, kick: .0045, auto: true },
  rivet: { name: 'Rivet driver', rate: .11, dmg: 16, clip: 40, ammo: 160, reload: 2, spread: .012, bloom: .001, kick: .002, auto: true, shot: 1900 },
  lobber: { name: 'Lobber', rate: .75, dmg: 105, clip: 4, ammo: 24, reload: 2.4, spread: 0, bloom: 0, kick: .03, auto: true, shot: 1150, arc: .45, blast: 160 },
  coil: { name: 'Coil rifle', rate: 1, dmg: 45, clip: 5, ammo: 30, reload: 2.2, spread: .001, bloom: 0, kick: .025, charge: 1.3, zoom: 3 },
  scatter: { name: 'Scatter', rate: .7, dmg: 8, pellets: 9, clip: 8, ammo: 40, reload: 2.1, spread: .055, bloom: 0, kick: .025, auto: true },
};
// Movement feel, in units per second. Hopping above `hopCap` x class speed drops you to `hopKeep` of that cap.
export const MOVE = { jump: Math.sqrt(2 * 800 * 45), friction: 4, stop: 100, accel: 10, airAccel: 10, airWish: 30, crouch: 1 / 3, crouchTime: .4, hopCap: 1.7, hopKeep: .65, max: 2000 };
// Conc launch, as Fortress Forever's authors measured it in TFC (ff_grenade_concussion.cpp). Within `held` units it multiplies your current velocity (side, up). Further out it replaces your velocity
// with offset x (near - fade x distance), so where you stand relative to the charge decides where you go.
export const SURGE = { side: 2.74, up: 4.1, held: 16, radius: 280, sideNear: 8.4, sideFade: .015, upNear: 12.6, upFade: .0225, sway: 10, swayOwn: 5 };
// Water halves a thrown charge's speed every tenth of a second; with gravity that settles into a slow sink (about 115 a second).
export const drag = (world, o, dt) => { o.wet = world.water(o.p); if (o.wet) { const k = Math.exp(-dt * Math.LN2 / .1); o.v = o.v.map(x => x * k); } };
export const FUSE = 3.81; export const DT = 1 / 60; const GRAV = 800, NAMES = ['Barnacle', 'Gasket', 'Mudlark', 'Halyard', 'Sprocket', 'Kelpie', 'Ballast', 'Dredge', 'Tinker', 'Scupper', 'Pontoon', 'Winch'];
const fresh = () => ({ stage: 1, start: null, done: null });

export class Game {
  constructor(world, { course = false, bots = 7, skill = 1, name = 'You', team = 0, cls = 'skimmer', capsToWin = 5, minutes = 10, player = true, nav = null, social = false } = {}) {
    Object.assign(this, { world, course, skill, capsToWin, minutes, social, ids: 0, time: 0, left: minutes * 60, score: [0, 0], over: null, events: [], players: [], shots: [], nades: [] });
    this.cores = world.cores.map((p, t) => ({ team: t, home: p.slice(), p: p.slice(), state: 'home', by: null, until: 0 }));
    this.supplies = world.supplies.map(s => ({ ...s, p: this.floor(s.p), ready: 0 }));
    this.nav = nav || (bots ? new Nav(world) : null);
    if (player) this.me = this.join(name, team, cls, false);
    for (let i = 0; i < bots; i++) { const n = [0, 1].map(t => this.players.filter(p => p.team === t).length), t = n[0] === n[1] ? 1 - team : n[0] < n[1] ? 0 : 1; this.join(NAMES[i % NAMES.length], t, Object.keys(CLASSES)[(i * 3 + 1) % 4], true); }
  }
  get run() { return this.me?.run; } // each player has their own run at the course
  floor(p) { const t = this.world.trace([p[0], p[1], p[2] + 8], [p[0], p[1], p[2] - 128]); return t.solid ? p : [p[0], p[1], t.end[2]]; }
  emit(type, d) { this.events.push({ type, ...d }); }
  join(name, team, cls, bot) {
    const p = { id: this.ids++, now: 0, name, team, cls, bot, kills: 0, deaths: 0, caps: 0, p: [0, 0, 0], v: [0, 0, 0], yaw: 0, pitch: 0, cmd: {}, alive: false, ai: { role: this.players.filter(q => q.team === team && q.bot).length % 3, salt: random(), think: 0 } };
    p.run = fresh(); p.best = null; this.players.push(p); this.spawn(p); return p;
  }
  leave(p) {
    const c = this.cores.find(c => c.by === p); if (c) this.drop(c);
    p.alive = false; this.players = this.players.filter(q => q !== p); for (const q of this.players) if (q.ai.foe === p) q.ai.foe = null;
  }
  restart() {
    Object.assign(this, { left: this.minutes * 60, score: [0, 0], over: null, shots: [], nades: [] }); this.cores.forEach(c => this.home(c)); this.supplies.forEach(s => s.ready = 0);
    for (const p of this.players) { p.kills = p.deaths = p.caps = 0; this.spawn(p); } this.emit('restart', {});
  }
  spawn(p) {
    const c = CLASSES[p.next || p.cls]; if (p.next) { p.cls = p.next; p.next = null; }
    const list = this.world.spawns[p.team]; let at = list[random() * list.length | 0], yaw = this.world.spawnYaw[p.team];
    for (const s of [...list].sort(() => random() - .5)) if (this.players.every(q => q === p || !q.alive || gap(q.p, s) > 60)) { at = s; break; }
    yaw = at.yaw ?? yaw;
    if (this.crowd?.length && (!this.course || p.run.stage === 1)) { // other people never get in the way, but standing inside someone looks wrong
      const room = s => min(...this.crowd.map(q => q.alive ? gap(q.p, s) : 1e9)); let far = room(at);
      for (let i = 0; i < 40 && far < 90; i++) { const s = list[random() * list.length | 0], a = random() * PI * 2, r = random() * 150, q = [s[0] + cos(a) * r, s[1] + sin(a) * r, s[2]]; if (this.world.trace(q, q, 1).solid || this.world.trace(s, q, 1).f < 1) continue; const k = room(q); if (k > far) { far = k; at = q; yaw = s.yaw ?? yaw; } }
    }
    if (this.course && p.run.stage > 1) { const s = this.world.stages[p.run.stage]; if (s) { at = s.p; yaw = s.yaw; } }
    Object.assign(p, { p: [at[0], at[1], at[2] + 1], v: [0, 0, 0], yaw, pitch: 0, alive: true, hp: c.hp, maxhp: c.hp, guns: [c.weapon, 'scatter'], slot: 0, duck: false, ducking: 0, armor: c.armor[0], ground: false, water: false, held: {}, nextFire: 0, reloading: 0, bloom: 0, punch: 0, charge: 0, prime: null, daze: 0, surge: c.surge[0], can: c.can[0], safe: this.time + 2, warp: this.time, zoom: false, hurt: 0 });
    p.mag = p.guns.map(g => WEAPONS[g].clip); p.ammo = p.guns.map(g => WEAPONS[g].ammo); this.emit('spawn', { p });
  }
  eye(p) { const k = p.duck ? 0 : min(1, (p.ducking || 0) / MOVE.crouchTime); return [p.p[0], p.p[1], p.p[2] + (p.duck ? 12 : 28 - 34 * k * k * (3 - 2 * k))]; }
  gun(p) { return WEAPONS[p.guns[p.slot]]; }

  now() { return this.time; }
  begin(p) { if (this.course && p.run && p.run.start === null && hypot(p.v[0], p.v[1]) > 50) p.run.start = this.now(p); }
  step(dt) {
    if (this.over) return; dt = min(dt, .1);
    for (let n = max(1, Math.ceil(dt / .011)), i = 0; i < n && !this.over; i++) this.tick(dt / n);
  }
  tick(dt) {
    this.time += dt;
    if (!this.course) { this.left -= dt; if (this.left <= 0) this.finish(this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1); }
    for (const p of this.players) {
      if (!p.alive) { if (this.time > p.back) this.spawn(p); continue; }
      if (p.bot) this.think(p, dt);
      this.move(p, dt); this.touch(p); if (p.alive) this.arms(p, dt);
      this.begin(p);
    }
    this.fly(dt); this.beacons();
  }

  // ---- movement: ground friction, air strafing, stepping, swimming, ladders ----
  move(p, dt) {
    const c = p.cmd, W = this.world, spd = CLASSES[p.cls].speed; let { v } = p;
    // Crouching takes a moment on the ground and is instant in the air.
    if (c.duck && !p.duck) { p.ducking = (p.ducking || 0) + dt; if (!p.ground || p.ducking >= MOVE.crouchTime) { p.duck = true; p.ducking = 0; if (p.ground) p.p[2] -= 18; } }
    else if (!c.duck) p.ducking = 0;
    if (!c.duck && p.duck) { const up = [p.p[0], p.p[1], p.p[2] + (p.ground ? 18.1 : 0)]; if (!W.trace(up, up, 1).solid) { p.duck = false; p.p = up; } }
    const hull = p.duck ? 2 : 1, f = c.f || 0, s = c.s || 0, wish = [cos(p.yaw) * f + sin(p.yaw) * s, sin(p.yaw) * f - cos(p.yaw) * s, 0], wl = hypot(...wish) || 1;
    wish[0] /= wl; wish[1] /= wl; const top = (f || s ? spd : 0) * (p.duck ? MOVE.crouch : 1) * (p.zoom ? .5 : 1);
    p.water = W.water(p.p); const on = W.ladders.find(l => inside(p, l, 3));
    const g = W.trace(p.p, [p.p[0], p.p[1], p.p[2] - 2], hull), was = p.ground; p.ground = v[2] < 180 && g.f < 1 && g.n[2] > .7;
    if (p.ground && !was) { const fall = -v[2]; if (fall > 580 && !p.water) { const k = CLASSES[p.cls], base = 6 + (1 - clamp((k.speed - 230) / 170, 0, 1)) * 6; this.hurt(p, base * (1 + clamp((fall - 580) / 444, 0, 1)) * (k.fall || 1), null, 'a long fall'); } if (fall > 250) this.emit('land', { p, hard: fall > 600 }); if (!p.alive) return; }
    if (p.water || on) {
      const d = aim(p.yaw, p.pitch), up = c.jump ? 1 : c.duck ? -1 : 0, w = [d[0] * f + sin(p.yaw) * s, d[1] * f - cos(p.yaw) * s, d[2] * f + up], k = on ? 220 : spd * .7;
      for (let i = 0; i < 3; i++) v[i] += (w[i] * k - (on || !p.water ? 0 : i === 2 && !up && !f ? 40 : 0) - v[i]) * min(1, dt * (on ? 12 : 4));
      if (p.water && c.jump) { const a = [p.p[0] + wish[0] * 24, p.p[1] + wish[1] * 24, p.p[2] + 40]; if (!W.water(a) && W.trace(p.p, [a[0], a[1], p.p[2]], hull).f < 1) v[2] = 340; } // climb out
    } else if (p.ground) {
      p.p = g.end;
      if (c.jump && (!p.held.jump || p.bot || c.hop)) { // hop: jump again on landing while held
        const h = hypot(...v), lim = spd * MOVE.hopCap; if (h > lim) for (let i = 0; i < 3; i++) v[i] *= lim / h * MOVE.hopKeep; v[2] = MOVE.jump; p.ground = false;
        this.emit('jump', { p });
      } else {
        v[2] = 0; const h = hypot(v[0], v[1]), k = h ? max(0, h - max(h, MOVE.stop) * MOVE.friction * dt) / h : 0; v[0] *= k; v[1] *= k;
        accel(v, wish, top, top * MOVE.accel * dt);
        p.stride = (p.stride || 0) + h * dt; if (p.stride > 105) { p.stride = 0; if (h > 150) this.emit('step', { p }); }
      }
    }
    const fall = !p.ground && !p.water && !on ? GRAV * dt / 2 : 0; // half before the move and half after, so arcs are exact at any frame rate
    if (fall) { accel(v, wish, min(MOVE.airWish, top), top * MOVE.airAccel * dt); v[2] -= fall; }
    for (let i = 0; i < 3; i++) v[i] = clamp(v[i], -MOVE.max, MOVE.max);
    p.held.jump = c.jump;
    for (const b of W.pushes) if (inside(p, b)) for (let i = 0; i < 3; i++) if (b.v[i]) v[i] = b.v[i] > 0 ? max(v[i], b.v[i]) : min(v[i], b.v[i]);
    // slide, retrying from one step up when a low ledge blocks the way
    const from = p.p, a = this.slide(from, v, dt, hull);
    if (a.hit && p.ground) {
      const up = W.trace(from, [from[0], from[1], from[2] + 18], hull).end, b = this.slide(up, v, dt, hull), dn = W.trace(b.p, [b.p[0], b.p[1], b.p[2] - 18 - (from[2] < up[2] ? 0 : 0)], hull);
      if (dn.f < 1 && dn.n[2] > .7 && !dn.solid && hypot(dn.end[0] - from[0], dn.end[1] - from[1]) > hypot(a.p[0] - from[0], a.p[1] - from[1]) + .01) { p.p = dn.end; p.v = [b.v[0], b.v[1], v[2]]; return; }
    }
    p.p = a.p; p.v = a.v; p.v[2] -= fall;
    if (p.p[2] < W.models[0].lo[2] - 500) this.hurt(p, 1e4, null, 'the void');
  }
  slide(p, v, dt, hull) {
    v = v.slice(); let left = dt, hit = false; const seen = [], v0 = v.slice();
    for (let i = 0; i < 4 && left > 1e-5; i++) {
      const t = this.world.trace(p, along(p, v, left), hull); if (t.solid) return { p, v: [0, 0, 0], hit: true };
      p = t.end; if (t.f === 1) break; left -= left * t.f; if (t.n[2] < .7) hit = true; seen.push(t.n);
      for (const n of seen) { const d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; if (d < 0) for (let k = 0; k < 3; k++) v[k] -= n[k] * d * 1.001; }
      if (v[0] * v0[0] + v[1] * v0[1] + v[2] * v0[2] <= 0) { if (seen.length > 1) v = [0, 0, min(0, v[2])]; }
    }
    return { p, v, hit };
  }

  // ---- things you walk into ----
  touch(p) {
    // Reset pads catch falls. They ignore a rising player, because some cover the only way up.
    for (const t of this.world.teleports) if (inside(p, t)) {
      const n = this.world.stageOf(t.target); if (n && p.v[2] >= 60 && n <= p.run.stage) continue;
      p.p = t.to.p.slice(); p.p[2] += 1; p.v = [0, 0, 0]; p.yaw = t.to.yaw; p.duck = false; p.warp = this.time; this.emit('warp', { p });
      if (n) this.reach(p, n); return;
    }
    if (this.course) {
      const n = this.nextStage(p), s = this.world.stages[n], d = s && gap(s.p, p.p); if (s && (d < 90 || (!this.world.numbered && p.ground && d < 420 && abs(s.p[2] - p.p[2]) < 90 && this.world.trace(p.p, s.p).f === 1))) this.reach(p, n);
      if (this.world.finish.some(b => inside(p, b))) { const t = this.now(p), run = p.run; run.done = t - (run.start ?? t); if (!this.social) { this.emit('capture', { p }); return this.finish(p.team); }
        if (!run.skipped) { p.caps++; p.best = min(p.best ?? 1e9, run.done); } this.emit('done', { p, time: run.done, skipped: !!run.skipped }); p.run = fresh(); return this.spawn(p); }
    }
    const c = CLASSES[p.cls];
    for (const s of this.supplies) if (this.time > s.ready && hypot(s.p[0] - p.p[0], s.p[1] - p.p[1]) < 36 && abs(s.p[2] + 30 - p.p[2]) < 60) {
      if (s.stage) this.reach(p, s.stage);
      const need = p.hp < p.maxhp || p.armor < c.armor[1] || p.surge < c.surge[1] || p.can < c.can[1] || p.guns.some((g, i) => p.ammo[i] < WEAPONS[g].ammo); if (!need) continue;
      const e = s.give; p.hp = min(p.maxhp, p.hp + e.hp); p.armor = min(c.armor[1], p.armor + e.armor); p.surge = min(c.surge[1], p.surge + e.surge); p.can = min(c.can[1], p.can + e.can); p.guns.forEach((g, i) => p.ammo[i] = min(WEAPONS[g].ammo, p.ammo[i] + WEAPONS[g].clip * 2)); s.ready = this.time + s.wait; this.emit('supply', { p, at: s.p });
    }
  }
  reach(p, n) { if (!this.course || n <= p.run.stage) return; p.run.stage = n; this.emit('stage', { p, n, text: this.world.stages[n]?.text || '' }); }
  nextStage(p = this.me) { return Object.keys(this.world.stages).map(Number).filter(n => n > p.run.stage).sort((a, b) => a - b)[0]; }
  skip(p = this.me) { const n = p && this.nextStage(p); if (p?.alive && this.course && n) { p.run.skipped = true; this.reach(p, n); this.spawn(p); } }
  retry(p = this.me) { if (p?.alive && this.course) this.spawn(p); }

  // ---- weapons and grenades ----
  arms(p, dt) {
    const c = p.cmd, t = this.now(p); let g = this.gun(p), i = p.slot;
    const heal = CLASSES[p.cls].regen; if (heal && p.hp < p.maxhp) p.hp = min(p.maxhp, p.hp + heal * dt);
    p.bloom = max(0, p.bloom - dt * .05); p.punch *= Math.exp(-dt * 7); p.daze = max(0, p.daze - dt);
    if (c.slot !== undefined && c.slot !== p.slot && !p.prime) { p.slot = i = c.slot; p.reloading = 0; p.charge = 0; p.nextFire = t + .35; p.zoom = false; g = this.gun(p); this.emit('swap', { p }); }
    if (c.alt && !p.held.alt && g.zoom) p.zoom = !p.zoom; if (!g.zoom) p.zoom = false;
    if (p.reloading && t > p.reloading) { const n = min(g.clip - p.mag[i], p.ammo[i]); p.mag[i] += n; p.ammo[i] -= n; p.reloading = 0; }
    const load = () => { if (!p.reloading && p.mag[i] < g.clip && p.ammo[i]) { p.reloading = t + g.reload; p.charge = 0; p.zoom = false; this.emit('reload', { p }); } };
    if (c.reload) load();
    for (const kind of ['surge', 'can']) if (c[kind] && !p.held[kind] && !p.prime && p[kind] > 0) { p[kind]--; p.prime = { kind, at: t }; this.emit('prime', { p }); }
    if (p.prime) {
      const n = p.prime; if (t - n.at >= FUSE) { p.prime = null; this.burst(n.kind, p.p.slice(), p, true); if (!p.alive) return; }
      else if (!c[n.kind]) { p.prime = null; const w = this.sway(p), d = aim(p.yaw + w[0], clamp(p.pitch + w[1] + .15, -1.5, 1.5)), v = d.map((x, k) => x * 640 + p.v[k] * .5); this.nades.push({ kind: n.kind, p: this.eye(p), v, by: p, at: this.time + n.at + FUSE - t }); this.emit('throw', { p }); }
    }
    const ready = !p.reloading && t >= p.nextFire;
    if (g.charge) { // hold to charge, release to fire
      if (c.fire && ready && p.mag[i]) { if (!p.charge) this.emit('charge', { p }); p.charge = min(1, p.charge + dt / g.charge); } else if (p.charge) { if (ready) this.fire(p, g, p.charge); p.charge = 0; }
    } else if (c.fire && ready && p.mag[i]) this.fire(p, g, 1);
    if (!p.mag[i] && t >= p.nextFire && !p.charge) load();
    p.held.alt = c.alt; p.held.surge = c.surge; p.held.can = c.can;
  }
  fire(p, g, power) {
    p.mag[p.slot]--; p.nextFire = this.now(p) + g.rate; p.safe = 0;
    const w = this.sway(p), from = this.eye(p), moving = min(1, hypot(p.v[0], p.v[1]) / 320), sp = (g.spread + p.bloom) * (1 + moving * (g.pellets ? .2 : 1.6) + (p.ground ? 0 : 1)) * (p.duck ? .7 : 1), ends = [];
    const ray = () => { const r = sp * Math.sqrt(random()), a = random() * PI * 2; return aim(p.yaw + w[0] + cos(a) * r, p.pitch + w[1] + p.punch + sin(a) * r); };
    if (g.shot) this.shots.push({ gun: g, by: p, p: along(from, aim(p.yaw + w[0], p.pitch + w[1]), 12), v: ray().map(x => x * g.shot), die: this.time + 4 });
    else for (let i = 0; i < (g.pellets || 1); i++) {
      const d = ray(), h = this.ray(from, d, 6000, p); ends.push(h.at);
      if (h.who) this.hurt(h.who, g.dmg * (g.charge ? 1 + 2 * power : 1) * (h.head ? 2 : 1) * (g.pellets ? clamp(1.25 - h.d / 1100, .3, 1) : 1), p, g.name, d, h.head); else if (h.d < 6000) this.emit('impact', { at: h.at, n: h.n });
    }
    p.bloom = min(.045, p.bloom + g.bloom); p.punch += g.kick; this.emit('fire', { p, gun: p.guns[p.slot], ends, power });
  }
  // Surge dizziness: the view, and the aim with it, drifts in a slow figure of eight that fades out.
  sway(p) { if (!p.daze) return [0, 0]; const k = min(1, p.daze / 5) * .16, t = this.now(p) * 2.1; return [sin(t) * k, sin(t * 2) * k * .5]; }
  ray(a, d, len, skip) {
    const w = this.world.trace(a, along(a, d, len)); let best = len * w.f, who = null, box = null;
    for (const q of this.players) { if (q === skip || !q.alive) continue; const t = hitBox(a, d, q); if (t !== null && t < best) { best = t; who = box = q; } }
    const at = along(a, d, best); return { d: best, at, who, n: w.n, head: who ? at[2] > box.p[2] + (box.duck ? 4 : 20) : false };
  }
  fly(dt) {
    this.shots = this.shots.filter(s => {
      if (s.gun.arc) { s.v[2] -= GRAV * s.gun.arc * dt; drag(this.world, s, dt); } const l = hypot(...s.v), d = s.v.map(x => x / l), h = this.ray(s.p, d, l * dt, s.by); s.p = h.at;
      if (h.d < l * dt - 1e-6 || h.who) { if (s.gun.blast) this.blast(along(h.at, d, -4), s.by, s.gun.dmg, s.gun.blast, s.gun.name); else if (h.who) this.hurt(h.who, s.gun.dmg, s.by, s.gun.name, d); else this.emit('impact', { at: h.at, n: h.n }); return false; }
      return this.time < s.die;
    });
    this.nades = this.nades.filter(n => {
      n.v[2] -= GRAV * dt; drag(this.world, n, dt); const t = this.world.trace(n.p, along(n.p, n.v, dt)); n.p = t.f < 1 ? along(t.end, t.n, .5) : t.end;
      if (t.f < 1) { const d = n.v[0] * t.n[0] + n.v[1] * t.n[1] + n.v[2] * t.n[2]; if (d < -90) this.emit('bounce', { at: n.p }); for (let k = 0; k < 3; k++) n.v[k] = (n.v[k] - t.n[k] * d * 1.5) * .72; }
      if (this.time < n.at) return true; this.burst(n.kind, n.p, n.by, false); return false;
    });
  }
  burst(kind, at, by, held) {
    if (kind === 'can') return this.blast(at, by, 130, 210, 'Canister');
    this.emit('surge', { at, by, held });
    for (const q of this.players) {
      const own = q === by; if (!q.alive || (held && !own)) continue; // a held conc moves only its owner; a thrown one moves everybody
      const off = sub(q.p, at), d = hypot(...off); if (d > SURGE.radius) continue;
      if (d < SURGE.held) q.v = [q.v[0] * SURGE.side, q.v[1] * SURGE.side, q.v[2] * SURGE.up];
      else { const h = SURGE.sideNear - SURGE.sideFade * d, u = SURGE.upNear - SURGE.upFade * d; q.v = [off[0] * h, off[1] * h, off[2] * u]; }
      q.v = q.v.map(x => clamp(x, -MOVE.max, MOVE.max)); if (q.v[2] > 180) q.ground = false; if (own || q.team !== by.team) q.daze = max(q.daze, own ? SURGE.swayOwn : SURGE.sway);
    }
  }
  blast(at, by, dmg, r, name) {
    this.emit('blast', { at, r });
    for (const q of this.players) {
      if (!q.alive) continue; const d = max(0, gap(q.p, at) - 20); if (d > r || this.world.trace(at, q.p).f < .98) continue;
      const k = 1 - .65 * d / r, dir = sub(q.p, at), l = hypot(...dir) || 1, push = dmg * k * 5.2; for (let i = 0; i < 3; i++) q.v[i] += dir[i] / l * push; q.v[2] += push * .25; q.ground = false;
      this.hurt(q, dmg * k * (q === by ? .45 : 1), by, name, dir.map(x => x / l));
    }
  }
  hurt(p, dmg, by, name, dir, head) {
    if (!p.alive || this.time < p.safe && by) return; if (by && by !== p && by.team === p.team) return;
    const soak = min(p.armor, name === 'a long fall' ? 0 : dmg * .3); p.armor -= soak; p.hp -= dmg - soak; p.hurt = this.time; p.from = by?.p.slice(); if (by && by !== p) { this.emit('hit', { p, by, dmg, head, at: p.p.slice() }); p.ai.foe ||= by; }
    if (p.hp > 0) return;
    p.alive = false; p.deaths++; p.back = this.time + (this.course ? 1 : 4); p.zoom = false; if (by && by !== p) by.kills++; if (p.prime) p.prime = null;
    this.emit('kill', { p, by: by === p ? null : by, name, head }); const c = this.cores.find(c => c.by === p); if (c && !this.course) this.drop(c);
  }

  // ---- beacons ----
  drop(c) { const at = c.by.p; c.by = null; c.state = 'loose'; const f = this.world.trace(at, [at[0], at[1], at[2] - 2000], 1); c.p = f.end; c.until = this.time + 25; this.emit('drop', { c }); }
  home(c) { c.p = c.home.slice(); c.state = 'home'; c.by = null; }
  beacons() {
    if (this.course && this.world.finish.length) return; // this course ends at a place, not with a beacon
    for (const c of this.cores) {
      if (c.state === 'held') {
        c.p = c.by.p.slice(); const cap = this.world.caps[c.by.team];
        if (hypot(cap[0] - c.p[0], cap[1] - c.p[1]) < 64 && abs(cap[2] - c.p[2]) < 70) {
          const p = c.by; p.caps++; this.score[p.team]++; this.home(c); this.emit('capture', { p });
          if (this.course) { p.run.done = this.time - p.run.start; this.finish(p.team); } else if (this.score[p.team] >= this.capsToWin) this.finish(p.team);
        }
        continue;
      }
      if (c.state === 'loose' && this.time > c.until) { this.home(c); this.emit('return', { c }); }
      for (const p of this.players) if (p.alive && gap(p.p, c.p) < 60) {
        if (p.team !== c.team) { c.state = 'held'; c.by = p; this.emit('take', { p, c }); break; }
        if (c.state === 'loose') { this.home(c); this.emit('return', { c, p }); break; }
      }
    }
  }
  finish(team) { this.over = { team }; this.emit('over', { team }); }

  // ---- bots ----
  think(p, dt) {
    const a = p.ai, c = p.cmd, t = this.time, S = this.skill, mine = this.cores[p.team], theirs = this.cores[1 - p.team];
    if (t > a.think) {
      a.think = t + rnd(.12, .22); const e = this.eye(p); let foe = null, bd = 2600;
      for (const q of this.players) { if (!q.alive || q.team === p.team || t < q.safe) continue; const d = gap(q.p, p.p), off = abs(wrap(atan2(q.p[1] - p.p[1], q.p[0] - p.p[0]) - p.yaw)); if (d > bd || (off > 1.5 && q !== a.foe && d > 250)) continue; if (this.world.trace(e, this.eye(q)).f === 1) { foe = q; bd = d; } }
      if (foe && foe !== a.foe) a.react = t + [.7, .4, .2][S] * rnd(.7, 1.3); if (foe) a.seen = t; if (foe || t - (a.seen || 0) > 1.5) a.foe = foe; a.sees = !!foe;
      // pick a goal
      let goal = theirs.p; if (theirs.by === p) goal = this.world.caps[p.team];
      else if (mine.state !== 'home' && (a.role !== 0 || theirs.state === 'held')) goal = mine.p;
      else if (theirs.state === 'held') goal = a.role === 1 ? this.world.cores[p.team] : theirs.p;
      else if (a.role === 1) { if (!a.post || t > a.shift) { a.shift = t + rnd(8, 16); const n = this.nav.near(mine.home), f = this.nav.field(n); a.post = mine.home; for (let i = 0; i < 40; i++) { const k = random() * this.nav.nodes.length | 0; if (f[k] < 900) { a.post = this.nav.nodes[k]; break; } } } goal = a.post; }
      if (p.hp < p.maxhp * .4 && theirs.by !== p) { let b = 900; for (const s of this.supplies) if (t > s.ready) { const d = gap(s.p, p.p); if (d < b) { b = d; goal = [s.p[0], s.p[1], s.p[2] + 37]; } } }
      a.goal = goal; a.way = this.nav.route(p.p, goal, a.salt); a.hop = random() < .3 && p.cls === 'skimmer';
    }
    c.jump = false; c.fire = false; c.duck = false; c.reload = false; c.surge = c.surge && t < a.release; c.can = c.can && t < a.release;
    let look = a.wander ?? p.yaw, lookp = 0, to = a.way?.p;
    if (to) { const d = hypot(to[0] - p.p[0], to[1] - p.p[1]); a.heading = atan2(to[1] - p.p[1], to[0] - p.p[0]); look = a.heading; if (p.water) { c.jump = to[2] > p.p[2] - 6; c.duck = !c.jump && to[2] < p.p[2] - 30; } else if (a.way.jump && d < 70 && p.ground) c.jump = true; if (d < 14) to = null; }
    const foe = a.foe?.alive ? a.foe : null; let strafe = 0;
    if (foe) {
      const g = this.gun(p), d = gap(foe.p, p.p), lead = g.shot ? d / g.shot : 0, tp = along(foe.p, foe.v, lead), e = this.eye(p); tp[2] += g.blast ? -20 : 12; if (g.arc) tp[2] += .5 * GRAV * g.arc * lead * lead;
      look = atan2(tp[1] - e[1], tp[0] - e[0]); lookp = atan2(tp[2] - e[2], hypot(tp[0] - e[0], tp[1] - e[1]));
      if (t > (a.jit || 0)) { a.jit = t + rnd(.25, .6); const w = [.09, .05, .022][S]; a.ex = rnd(-w, w); a.ey = rnd(-w, w) * .6; a.dir = random() < .5 ? -1 : 1; } look += a.ex; lookp += a.ey;
      strafe = a.dir; const on = abs(wrap(look - p.yaw)) < .12 && t > a.react && a.sees;
      if (g.charge) c.fire = a.sees && t > a.react && p.charge < (d < 500 ? .35 : .95) || (p.charge && !on); else c.fire = on && d < (g.pellets ? 900 : 2400);
      c.slot = d < 330 && (p.cls === 'lookout' || p.cls === 'breaker') || !p.mag[0] && !p.ammo[0] ? 1 : 0;
      if (p.can && !p.prime && d > 350 && d < 900 && a.sees && random() < dt * .12) { c.can = true; a.release = t + FUSE - d / 640 - .4; }
    } else { c.slot = 0; if (p.mag[p.slot] < this.gun(p).clip * .5) c.reload = true; }
    if (p.surge && !p.prime && p.cls === 'skimmer' && !foe && random() < dt * .05) { c.surge = true; a.release = t + 9; }
    const turn = min(1, dt * [7, 10, 15][S]); p.yaw += wrap(look - p.yaw) * turn; p.pitch += (lookp - p.pitch) * turn;
    const h = (a.heading ?? p.yaw) - p.yaw, go = to ? 1 : 0, chase = theirs.by === p || a.role !== 1; c.f = go * cos(h); c.s = -go * sin(h); if (foe && (!chase || !go)) c.s += strafe * .9; else if (foe) c.s += strafe * .35;
    if (a.hop && go && !foe && p.ground && hypot(p.v[0], p.v[1]) > 300) c.jump = true;
    // unstick
    if (t > (a.check || 0)) { if (a.last && go && gap(a.last, p.p) < 24) a.stuck = t + .5, a.sd = random() < .5 ? -1 : 1; a.last = p.p.slice(); a.check = t + .8; }
    if (t < (a.stuck || 0)) { c.jump = p.ground || p.water; c.s = a.sd; c.f = go * cos(h) * .6; }
  }
}
function accel(v, d, top, add) { const k = top - (v[0] * d[0] + v[1] * d[1]); if (k <= 0) return; const a = min(add, k); v[0] += d[0] * a; v[1] += d[1] * a; }
function inside(p, b, m = 0) { const h = p.duck ? 18 : 36; return p.p[0] + 16 + m > b.lo[0] && p.p[0] - 16 - m < b.hi[0] && p.p[1] + 16 + m > b.lo[1] && p.p[1] - 16 - m < b.hi[1] && p.p[2] + h > b.lo[2] && p.p[2] - h < b.hi[2]; }
function hitBox(a, d, q) {
  const h = [15, 15, q.duck ? 18 : 36]; let t0 = 0, t1 = 1e9;
  for (let k = 0; k < 3; k++) { if (abs(d[k]) < 1e-9) { if (abs(a[k] - q.p[k]) > h[k]) return null; continue; } let x = (q.p[k] - h[k] - a[k]) / d[k], y = (q.p[k] + h[k] - a[k]) / d[k]; if (x > y) [x, y] = [y, x]; t0 = max(t0, x); t1 = min(t1, y); if (t0 > t1) return null; }
  return t0;
}
