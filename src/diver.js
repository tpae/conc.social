// The divers: how one is built, dressed and animated. Every part is a simple shape, baked into a few meshes so a crowd stays cheap.
import * as T from 'three'; import { DYES, METALS, HATS, EYES } from './dress.js'; import { toon } from './ink.js'; import { finish } from './pbr.js';
const mats = {}, PAINT = toon({ vertexColors: true });
export function mesh(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0) { const m = new T.Mesh(geo, mats[color] ||= toon({ color })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); return m; }
// Joins a group of coloured shapes into one mesh.
export function bake(...parts) {
  const g = new T.Group(); g.add(...parts); g.updateMatrixWorld(true); const pos = [], nor = [], col = [], mr = [], n = new T.Matrix3(), v = new T.Vector3();
  g.traverse(o => { if (!o.isMesh) return; const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = q.attributes.position, N = q.attributes.normal, c = o.material.color, f = finish(c); n.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(n).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); mr.push(...f); } if (q !== o.geometry) q.dispose(); o.geometry.dispose(); });
  const geo = new T.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) geo.setAttribute(k, new T.Float32BufferAttribute(a, 3)); geo.setAttribute('mr', new T.Float32BufferAttribute(mr, 2)); return new T.Mesh(geo, PAINT);
}
const ball = (r, c, x, y, z, sx = 1, sy = 1, sz = 1, n = 14) => { const m = mesh(new T.SphereGeometry(r, n, Math.ceil(n * .7)), c, x, y, z); m.scale.set(sx, sy, sz); return m; };
const limb = (a, b, r, c, r2 = r) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), m = mesh(new T.CylinderGeometry(r2, r, A.distanceTo(B), 10), c); m.position.copy(A).lerp(B, .5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return m; };
const hoop = (r, t, c, x, y, z, rx = 0, ry = 0, n = 18) => mesh(new T.TorusGeometry(r, t, 7, n), c, x, y, z, rx, ry), up = g => g.rotateX(Math.PI / 2);
const DARK = 0x2b2f36, PALE = 0xfff6e6;

function hat(name, c, c2, metal) {
  const R = 10; // the dome's radius: everything sits on top of it
  if (name === 'Fin') { const s = new T.Shape(); s.moveTo(6, 0); s.quadraticCurveTo(-2, 5, -9, 13); s.quadraticCurveTo(-7, 4, -9, 0); return [mesh(new T.ExtrudeGeometry(s, { depth: 2, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -1).rotateX(Math.PI / 2), c, 0, 0, R - 2)]; }
  if (name === 'Mohawk') return Array.from({ length: 7 }, (_, i) => { const a = -.75 + i * .36, m = mesh(up(new T.ConeGeometry(2.4, 9 - Math.abs(i - 2.5), 6)), i % 2 ? c2 : c); m.position.set(-Math.sin(a) * (R + 2.5), 0, Math.cos(a) * (R + 2.5)); m.rotation.y = -a; return m; });
  if (name === 'Bobbles') return [-1, 1].flatMap(s => [limb([0, s * 3, R - 2], [2, s * 8, R + 11], .6, DARK), ball(2.8, c, 2, s * 8, R + 12)]);
  if (name === 'Crown') return [mesh(up(new T.CylinderGeometry(7, 6.2, 4, 12)), 0xffc93a, 0, 0, R + 1), ...Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3, x = Math.cos(a) * 6.3, y = Math.sin(a) * 6.3; return [mesh(up(new T.ConeGeometry(1.9, 5, 5)), 0xffc93a, x, y, R + 5), ball(1.2, c, x, y, R + 8, 1, 1, 1, 8)]; }).flat()];
  if (name === 'Duck') return [ball(5.6, 0xffd23f, -1, 0, R + 3, 1.25, 1, .8), ball(3.7, 0xffd23f, 3, 0, R + 9), mesh(new T.ConeGeometry(1.7, 4, 6).rotateZ(-Math.PI / 2).scale(1, 1.3, .6), 0xff8a2e, 7.8, 0, R + 8.6), mesh(up(new T.ConeGeometry(2, 4, 6)), 0xffd23f, -7.5, 0, R + 5), ball(.7, DARK, 5.9, 1.9, R + 10, 1, 1, 1, 6), ball(.7, DARK, 5.9, -1.9, R + 10, 1, 1, 1, 6)];
  if (name === 'Horns') return [-1, 1].flatMap(s => [limb([0, s * 8, 4], [0, s * 13.5, 8], 2.9, PALE, 2.2), limb([0, s * 13.3, 7.4], [2, s * 14.5, 16], 2.2, PALE, .2)]);
  if (name === 'Party hat') return [mesh(up(new T.ConeGeometry(6, 15, 14)), c, 0, 0, R + 5.5), hoop(4.6, .9, c2, 0, 0, R + 2.5), hoop(2.8, .8, c2, 0, 0, R + 7), ball(2.3, PALE, 0, 0, R + 13)];
  if (name === 'Snorkel') return [limb([1, 9, -4], [0, 11, 5], 1.7, c), limb([0, 11, 4.5], [-2, 11, 18], 1.7, c), hoop(1.9, .8, c2, -1.6, 11, 15), limb([-2, 11, 17], [-2.6, 11, 21], 2, 0xff6a4d)];
  if (name === 'Propeller') return [mesh(new T.SphereGeometry(7.4, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), c, 0, 0, R - 3.4), hoop(7.2, .9, c2, 0, 0, R - 3), limb([0, 0, R], [0, 0, R + 6.5], .8, metal)];
  return [];
}
const EYE = {
  Round: () => new T.CircleGeometry(1.75, 16), Sleepy: () => new T.CircleGeometry(2, 14, Math.PI, Math.PI), Happy: () => new T.RingGeometry(1.3, 2.1, 14, 1, .15, Math.PI - .3), Fierce: s => { const h = new T.Shape(); h.moveTo(-2, -1.4); h.lineTo(2, -1.4); h.lineTo(s * 2, 2); return new T.ShapeGeometry(h); },
  Stars: () => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 1 : 2.4; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return new T.ShapeGeometry(s); },
  Hearts: () => { const s = new T.Shape(); s.moveTo(0, -2.2); s.bezierCurveTo(-3.6, .2, -2, 3, 0, 1); s.bezierCurveTo(2, 3, 3.6, .2, 0, -2.2); return new T.ShapeGeometry(s, 6); }, Cyclops: () => new T.RingGeometry(1.2, 3, 20),
};
const flat = g => g.rotateY(Math.PI / 2).rotateX(Math.PI / 2), GLOW = Object.assign(new T.MeshBasicMaterial({ color: 0xfff7d6, side: T.DoubleSide, fog: false }), { shared: true }), DIZZY = () => { const p = []; for (let i = 0; i <= 26; i++) { const a = i * .5, r = .25 + i * .085; p.push(new T.Vector3(0, Math.cos(a) * r, Math.sin(a) * r)); } return new T.TubeGeometry(new T.CatmullRomCurve3(p), 40, .3, 4); };

export function build(look, cls, gun) {
  const [si, ti, mi, hi, ei, pi] = look, suit = DYES[si][1], trim = DYES[ti][1], metal = METALS[mi][1], deep = new T.Color(metal).multiplyScalar(.62).getHex(), big = cls === 'rigger' || cls === 'breaker', k = big ? 1.14 : 1, band = pi === 1 ? trim : suit, low = pi === 2 ? trim : suit, mark = si === ti ? PALE : trim;
  const all = new T.Group(), grp = (z, ...m) => { const g = new T.Group(); g.position.z = z; g.add(...m); all.add(g); return g; };
  // barrel body, belt, collar plate with bolts, air tanks
  const tanks = (big ? [-5, 5] : [0]).flatMap(y => [mesh(up(new T.CapsuleGeometry(big ? 4.4 : 5.4, 12, 4, 12)), trim, -13 * k, y, 9), hoop(big ? 4.6 : 5.6, .9, metal, -13 * k, y, 13), hoop(big ? 4.6 : 5.6, .9, metal, -13 * k, y, 5), ball(1.8, metal, -13 * k, y, 20, 1, 1, 1, 8)]);
  const torso = grp(0, bake(ball(11.5 * k, suit, 0, 0, 7, 1, 1.02, 1.08, 18), ...(pi === 1 ? [hoop(11.4 * k, 1.5, band, 0, 0, 10.5), hoop(11 * k, 1.5, band, 0, 0, 4)] : []), ...(pi === 3 ? [[8, 6, 11], [10.5, -2, 5], [-2, 11, 5], [-3, -10.5, 9], [6, -8, 12]].map(p => ball(2.7, trim, p[0] * k, p[1] * k, p[2], 1, 1, 1, 8)) : []),
    mesh(up(new T.CylinderGeometry(10.6 * k, 10.2 * k, 4.4, 18)), pi === 2 ? DARK : mark, 0, 0, -2), mesh(new T.BoxGeometry(2, 6, 5), metal, 10.4 * k, 0, -2), mesh(up(new T.CylinderGeometry(7.6, 12 * k, 5, 18)), metal, 0, 0, 17), hoop(12 * k, 1, deep, 0, 0, 14.6), ...Array.from({ length: 8 }, (_, i) => ball(1.1, deep, Math.cos(i * .785 + .4) * 10 * k, Math.sin(i * .785 + .4) * 10 * k, 17.6, 1, 1, 1, 6)), ...tanks, limb([-12 * k, big ? 5 : 0, 20], [-9, 5, 25], 1.2, DARK)));
  // helmet: round dome, porthole in front, little windows at the sides
  const head = grp(28, bake(ball(10, metal, 0, 0, 0, 1, 1, 1, 22), hoop(7.6, 1.5, deep, 0, 0, -8), hoop(6.3, 1.5, deep, 10, 0, 0, 0, Math.PI / 2, 22), mesh(new T.CylinderGeometry(6.6, 7, 4, 20, 1, true).rotateZ(-Math.PI / 2), metal, 8, 0, 0), ...Array.from({ length: 6 }, (_, i) => ball(.95, metal, 11.2, Math.cos(i * 1.047) * 6.3, Math.sin(i * 1.047) * 6.3, 1, 1, 1, 6)), mesh(new T.CylinderGeometry(5.9, 5.9, 1, 20).rotateZ(Math.PI / 2), 0x10262e, 9.8, 0, 0), ...[-1, 1].flatMap(s => [hoop(3, 1, deep, -.5, s * 9.2, 1, Math.PI / 2), mesh(new T.CylinderGeometry(3, 3, .8, 12), 0x173b46, -.5, s * 9.3, 1)]), ...hat(HATS[hi], trim === metal ? suit : trim, suit === trim ? PALE : suit, metal)));
  const face = new T.Group(), lost = new T.Group(), one = EYES[ei] === 'Cyclops'; face.position.x = lost.position.x = 10.6; for (const s of one ? [0] : [-1, 1]) { const e = new T.Mesh(flat(EYE[EYES[ei]](s)), GLOW), d = new T.Mesh(DIZZY(), GLOW); e.scale.setScalar(1.15); e.position.y = d.position.y = s * 2.7; face.add(e); lost.add(d); } lost.visible = false;
  const shine = new T.Mesh(flat(new T.RingGeometry(4.1, 4.9, 10, 1, .5, .9)), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, side: T.DoubleSide })); shine.position.x = 10.8; head.add(face, lost, shine);
  let blades = null; if (HATS[hi] === 'Propeller') { blades = bake(mesh(new T.BoxGeometry(19, 3, .7), PALE), ball(1.6, 0xff6a4d, 0, 0, 0, 1, 1, 1, 8)); blades.position.z = 17; head.add(blades); }
  // arms: the right one holds the tool, the left one is free to wave
  const arm = s => { const g = new T.Group(), y = 10.5 * k * s, h = s < 0 ? [15, 7, -1] : [13, -6, -2], e = [6, s * 4, -4]; g.position.y = y; g.add(bake(ball(4.8 * k, pi === 2 ? trim : suit, 0, 0, 0), limb([0, 0, 0], e, 3.9 * k, suit, 3.5 * k), ball(4.1 * k, band, ...e, 1, 1, 1, 10), limb(e, h, 3.5 * k, suit, 3 * k), limb([h[0] * .78 + e[0] * .22, h[1] * .78 + e[1] * .22, h[2]], h, 4.5, mark, 4.5), ball(3.6, DARK, ...h, 1.1, 1, 1, 10))); return g; };
  const right = arm(-1), left = arm(1), conc = new T.Mesh(new T.IcosahedronGeometry(5), new T.MeshBasicMaterial({ color: 0x45d8bd })), arms = grp(13, right, left, conc); conc.position.set(17, 4, 4); const held = weapon(gun); held.scale.setScalar(1.35); held.position.set(16, -3.5, 2); arms.add(held);
  // legs end in big lead boots
  const legs = [-1, 1].map(s => { const g = new T.Group(); g.position.set(0, s * 5.4 * k, -4); g.add(bake(limb([0, 0, 2], [0, 0, -13], 5.2 * k, low, 4.6 * k), ball(5.6 * k, band === suit ? low : band, .4, 0, -13, 1, 1, .7, 12), limb([0, 0, -13], [0, 0, -23], 4.7 * k, low, 5 * k), hoop(5 * k, 1.5, mark, 0, 0, -22), ball(6.6, DARK, 3, 0, -27, 1.35, .95, .8), mesh(up(new T.CylinderGeometry(6.4, 6.8, 3.4, 18)).scale(1.4, 1, 1), metal, 3, 0, -30.3))); all.add(g); return g; });
  return { all, torso, head, face, lost, blades, arms, left, right, legs, conc, gunMesh: held, gunId: gun };
}

// Movement: a bouncy run, limbs flung out in the air, a squash on landing, blinking eyes, and dizzy ones after a conc.
export function animate(b, p, dt, t, title) {
  const sp = Math.hypot(p.v[0], p.v[1]), way = Math.cos(Math.atan2(p.v[1], p.v[0]) - p.yaw) < -.3 ? -1 : 1, air = !p.ground, run = Math.min(1, sp / 260), to = (k, v, r = 12) => b[k] = (b[k] ?? v) + (v - (b[k] ?? v)) * Math.min(1, dt * r); b.walk += sp * dt * .034 * way;
  if (!air && b.flew < -260) b.squash = Math.min(1, -b.flew / 900); b.flew = air ? p.v[2] : 0; b.squash = (b.squash || 0) * Math.exp(-dt * 9); const sq = b.squash * .28, breathe = Math.sin(t * 2.2 + b.seed) * .012, fly = to('fly', air ? 1 : 0, 10), fast = to('fast', Math.min(1, Math.hypot(...p.v) / 1100), 6), flap = Math.sin(t * 17 + b.seed) * fly * fast, dk = to('dk', p.duck ? -10 : 0, 16);
  b.all.scale.set(1 + sq * .7, 1 + sq * .7, 1 - sq); b.all.position.z = -34 * sq + Math.abs(Math.sin(b.walk)) * run * 2.4 * (1 - fly); b.all.rotation.y = to('lean', way * run * .13 * (1 - fly) + fly * Math.max(-.35, Math.min(.5, sp / 1600 * way)), 8) - b.fall * 1.5; b.all.rotation.x = Math.sin(b.walk) * run * .05 * (1 - fly) + flap * .05;
  const am = run * .85; b.legs.forEach((l, i) => { const s = i ? 1 : -1; l.rotation.y = -s * Math.sin(b.walk) * am * (1 - fly) + fly * (s * .45 + flap * .5 * s); l.rotation.x = s * fly * .22; l.scale.z = 1 + dk * .05; });
  b.torso.scale.set(1 + breathe, 1 + breathe, 1); b.torso.position.z = dk * .6; b.torso.rotation.z = Math.sin(b.walk) * run * .1; b.arms.position.z = 13 + dk * .6; b.arms.rotation.y = -p.pitch; b.head.position.z = 28 + dk * .8 + breathe * 30; b.head.rotation.y = -p.pitch * .7 + (title ? Math.sin(t * .9) * .06 : 0); b.head.rotation.z = title ? Math.sin(t * .7) * .22 : flap * .12; b.head.rotation.x = title ? Math.sin(t * 1.3) * .07 : 0;
  const hi = title && b.hello > 0; if (b.hello > 0) b.hello -= dt; const w = to('wave', hi ? 1 : 0, 9); b.left.rotation.set(-w * .3 + (hi ? Math.sin(t * 13) * .3 : 0) - fly * .5 * (p.prime ? 0 : 1), -w * 1.75 - fly * fast * (p.prime ? 0 : 1.1) + flap * .3, w * .5); b.all.rotation.z = b.spin > 0 ? (b.spin = Math.max(0, b.spin - dt * 1.7), (1 - Math.cos(Math.PI * b.spin)) * Math.PI) : 0;
  if (b.blades) b.blades.rotation.z += dt * (3 + 45 * Math.max(fast, fly * .5));
  b.dizzy = Math.max(p.daze > 0 ? .1 : 0, (b.dizzy || 0) - dt); const out = b.dizzy > 0 && !title; b.lost.visible = out; b.face.visible = !out; if (out) b.lost.children.forEach((m, i) => { m.rotation.x = t * 6 * (i ? 1 : -1); });
  if ((b.blink = (b.blink ?? 2) - dt) < -.13) b.blink = 1.5 + Math.random() * 3.5; const wow = 1 + .45 * fly * fast; b.face.scale.set(1, wow, wow * (b.blink < 0 ? .12 : 1)); b.face.position.y = Math.sin(t * .8 + b.seed) * .7; b.conc.visible = p.prime?.kind === 'surge'; if (b.conc.visible) b.conc.scale.setScalar(1 + Math.sin(t * 14) * .12);
}

const tube = (r, l, n = 12) => new T.CylinderGeometry(r, r, l, n).rotateZ(Math.PI / 2), bx = (x, y, z) => new T.BoxGeometry(x, y, z);
export function weapon(id) { // muzzle towards +x
  const g = new T.Group(), D = 0x31383a, B = 0xb98a3e, W = 0x7a5533; const a = (...m) => (g.add(bake(...m)), g);
  if (id === 'rattler') return a(mesh(bx(9, 1.8, 2.2), D, 1), mesh(tube(.5, 7), 0x889090, 8, 0, .3), mesh(new T.CylinderGeometry(2.4, 2.4, 1.6, 18), B, 2, 0, -1.6), mesh(bx(1.4, 1.2, 3), W, -2, 0, -2), mesh(bx(3, .5, .8), 0x45d8bd, 1, 0, 1.4));
  if (id === 'rivet') return a(mesh(tube(1.5, 8), 0xd6b23c, 1), mesh(tube(.8, 5), D, 7), mesh(tube(1.2, 1.2), B, 9.4), mesh(new T.CapsuleGeometry(1.2, 4, 3, 10), 0x5a7f88, -1, 2, 0), mesh(bx(1.4, 1.3, 3.4), D, -2, 0, -2.2));
  if (id === 'lobber') return a(mesh(tube(2.2, 11, 16), 0x5c6a4a, 3), mesh(tube(2.5, 1.2, 16), B, 8.6), mesh(tube(1.7, .3, 16), 0x101314, 9.3), mesh(tube(3, 3.4, 8), D, -1, 0, -.4), mesh(bx(1.6, 1.4, 3.4), W, -3, 0, -2.6));
  if (id === 'coil') return a(mesh(bx(8, 1.5, 2), W, -1), mesh(tube(.5, 14), 0x889090, 9, 0, .4), ...[5, 7.5, 10, 12.5].map(x => mesh(new T.TorusGeometry(1.2, .32, 6, 14).rotateY(Math.PI / 2), 0xc7703a, x, 0, .4)), mesh(tube(.8, 5), D, 0, 0, 2.2), mesh(bx(1, .6, .6), 0x8ff5ff, 3, 0, 1.6));
  return a(mesh(tube(.8, 10), D, 6, .8, .4), mesh(tube(.8, 10), D, 6, -.8, .4), mesh(bx(4, 3, 2.4), B, 0), mesh(bx(4, 1.8, 2), W, -3.4, 0, -.8), mesh(bx(4, 2.6, 1.4), W, 5, 0, -.8));
}
