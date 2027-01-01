// The divers: how one is built, dressed and animated. Every part is a simple shape, baked into a few meshes so a crowd stays cheap.
import * as T from 'three'; import { DYES, METALS, HATS, EYES } from './dress.js'; import { toon } from './ink.js'; import { finish } from './pbr.js';
const mats = {}, PAINT = toon({ vertexColors: true });
export function mesh(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0) { const m = new T.Mesh(geo, mats[color] ||= toon({ color })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); return m; }
// Joins a group of coloured shapes into one mesh.
export function bake(...parts) {
  const g = new T.Group(); g.add(...parts); g.updateMatrixWorld(true); const pos = [], nor = [], col = [], mr = [], idx = [], n = new T.Matrix3(), v = new T.Vector3();
  g.traverse(o => { if (!o.isMesh) return; const q = o.geometry, P = q.attributes.position, N = q.attributes.normal, c = o.material.color, f = o.gloss || finish(c), from = pos.length / 3; n.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(n).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); mr.push(f[0], f[1], 1); } if (q.index) for (const i of q.index.array) idx.push(from + i); else for (let i = 0; i < P.count; i++) idx.push(from + i); q.dispose(); });
  const geo = new T.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col], ['mr', mr]]) geo.setAttribute(k, new T.Float32BufferAttribute(a, 3)); geo.setIndex(idx); return new T.Mesh(geo, PAINT);
}
const gloss = m => (m.gloss = [0, .24], m); // painted steel, not cloth
let fine = 1; const seg = (n, least = 5) => Math.max(least, Math.round(n * fine)); // how finely round things are cut: less for far divers and phones
const ball = (r, c, x, y, z, sx = 1, sy = 1, sz = 1, n = 14) => { const m = mesh(new T.SphereGeometry(r, seg(n, 6), seg(n * .6, 4)), c, x, y, z); m.scale.set(sx, sy, sz); return m; };
const limb = (a, b, r, c, r2 = r) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), m = mesh(new T.CylinderGeometry(r2, r, A.distanceTo(B), seg(r < 1.3 ? 7 : 12)), c); m.position.copy(A).lerp(B, .5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return m; };
const hoop = (r, t, c, x, y, z, rx = 0, ry = 0, n = 18) => mesh(new T.TorusGeometry(r, t, seg(t < .7 ? 5 : 7, 4), seg(n, 8)), c, x, y, z, rx, ry), up = g => g.rotateX(Math.PI / 2);
const DARK = 0x2b2f36, PALE = 0xfff6e6, HIDE = 0x6e4a30, BOOT = 0x4a3a30;
// Turned shapes from a list of [radius, height].
const lathe = (pts, c, n = 20) => mesh(up(new T.LatheGeometry(new T.SplineCurve(pts.map(([r, z]) => new T.Vector2(r, z))).getPoints(seg(pts.length * 1.6)), seg(n, 10))), c);
// A baggy sleeve or trouser leg between two points, with the cloth bunched up towards the ends.
const sleeve = (a, b, r, r2, c, fold) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), L = A.distanceTo(B), n = seg(12, 7), p = []; for (let i = 0; i <= n; i++) { const t = i / n, e = Math.abs(t - .5) * 2; p.push(new T.Vector2(r + (r2 - r) * t + Math.sin(t * Math.PI) * .25 + Math.cos(t * Math.PI * 7) * fold * (.45 + e * .55) * (e > .95 ? 0 : 1), (t - .5) * L)); } const m = mesh(new T.LatheGeometry(p, seg(14, 7)), c); m.position.copy(A).lerp(B, .5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return m; };
const hoopAt = (at, from, r, t, c) => { const m = mesh(new T.TorusGeometry(r, t, seg(5, 4), seg(16, 8)), c, ...at); m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...at).sub(new T.Vector3(...from)).normalize()); return m; };
// A flat leather strap along some points, lying on a body around the middle (or around a given point).
function strap(pts, w, c, mid) {
  const P = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))).getPoints(12), rows = P.map((p, i) => { const t = P[Math.min(i + 1, 12)].clone().sub(P[Math.max(i - 1, 0)]).normalize(), o = mid ? p.clone().sub(new T.Vector3(...mid)) : new T.Vector3(p.x, p.y, 0), side = o.cross(t).normalize(), n = t.clone().cross(side).normalize(); return [[-.5, -.35], [-.5, .55], [.5, .55], [.5, -.35]].map(([a, b]) => p.clone().addScaledVector(side, a * w).addScaledVector(n, b)); });
  const v = [], quad = (a, b, c, d) => v.push(...[a, c, b, a, d, c].flatMap(p => p.toArray())); for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return mesh(g, c);
}
// How closed-in each point of a body is, from a few balls standing in for the big shapes: dark armpits, under the belt, between the legs.
const BALLS = [[0, 0, 7, 11], [0, 0, -5, 9.5], [0, 0, 28, 10], [-14, 0, 10, 5.5], [0, 5.4, -14, 5], [0, -5.4, -14, 5], [3, 5.4, -31, 6], [3, -5.4, -31, 6]];
function shade(all) {
  all.updateMatrixWorld(true); const p = new T.Vector3(), n = new T.Vector3(); all.traverse(o => { const M = o.geometry?.attributes.mr; if (!M) return; const P = o.geometry.attributes.position, N = o.geometry.attributes.normal;
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(N, i).transformDirection(o.matrixWorld); let a = 1; for (const [x, y, z, r] of BALLS) { const X = x - p.x, Y = y - p.y, Z = z - p.z, d = Math.max(Math.hypot(X, Y, Z), r); const c = (X * n.x + Y * n.y + Z * n.z) / d; if (c > 0) a *= 1 - c * Math.min(1, (r / d) ** 2) * .8; } M.setZ(i, Math.max(.18, a * (.86 + .14 * n.z))); } });
}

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

export function build(look, cls, gun, detail = 1) {
  fine = detail;
  const [si, ti, mi, hi, ei, pi] = look, suit = DYES[si][1], trim = DYES[ti][1], metal = METALS[mi][1], deep = new T.Color(metal).multiplyScalar(.62).getHex(), big = cls === 'rigger' || cls === 'breaker', k = big ? 1.14 : 1, band = pi === 1 ? trim : suit, low = pi === 2 ? trim : suit, mark = si === ti ? PALE : trim;
  const all = new T.Group(), grp = (z, ...m) => { const g = new T.Group(); g.position.z = z; g.add(...m); all.add(g); return g; };
  // suit top, hips, belt with lead weights, harness, collar plate with bolts, air tanks with a hose to the helmet
  const wide = (m, x = .92) => { m.scale.x *= x; return m; }, chest = z => (z > 15 ? 10.4 : z > 11 ? 11.7 : 11.9) * k, shell = [[9.9, -1], [10.9, .8], [10.6, 2], [11.7, 4], [11.5, 5.4], [12, 7.5], [12, 10.5], [11.3, 13.5], [9.6, 16], [6.5, 18.2]], tx = -14 * k;
  const tanks = (big ? [-5.2, 5.2] : [0]).flatMap(y => { const r = big ? 4.4 : 5.4; return [gloss(mesh(up(new T.CapsuleGeometry(r, 11, seg(5), seg(18, 10))), trim, tx, y, 9)), hoop(r + .2, .8, metal, tx, y, 13.5), hoop(r + .2, .8, metal, tx, y, 4.5), gloss(mesh(up(new T.CylinderGeometry(r + .4, r + .4, 2.2, seg(18, 10))), PALE, tx, y, 9)), mesh(up(new T.CylinderGeometry(1.5, 1.9, 2.6, 10)), deep, tx, y, 20.4), hoop(1.9, .55, metal, tx, y, 22.3, 0, 0, 12), limb([tx, y - 2.4, 20.8], [tx, y + 2.4, 20.8], .6, metal)]; });
  const hose = mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[tx, big ? 5.2 : 0, 21], [tx - 1, 5, 24.5], [tx + 1, 9.5, 27.5], [-7, 9, 28.5]].map(p => new T.Vector3(...p))), 22, 1.25, 8), DARK);
  const torso = grp(0, bake(wide(lathe(shell.map(([r, z]) => [r * k, z]), suit, 24)), wide(lathe([[1, -10.2], [6, -9.6], [9.4, -7], [10.4, -4], [10.2, -1.5], [9.6, 0]].map(([r, z]) => [r * k, z]), low, 22)),
    ...(pi === 1 ? [10.2, 5].map(z => wide(hoop(chest(z), 1.35, band, 0, 0, z, 0, 0, 24))) : []), ...(pi === 3 ? [[35, 11.5], [-25, 5], [95, 6], [-100, 10], [-62, 12.5], [62, 4.5], [-140, 5]].map(([q, z]) => { const t = q * Math.PI / 180; return ball(2.6, trim, Math.cos(t) * 11.1 * .92 * k, Math.sin(t) * 11.1 * k, z, 1, 1, 1, 10); }) : []),
    wide(lathe([[10.3, -3.6], [11.3, -3.3], [11.4, .5], [10.6, .9]].map(([r, z]) => [r * k, z]), pi === 2 ? DARK : mark, 24)), mesh(new T.BoxGeometry(1.6, 6.4, 5.2), metal, 10.8 * k, 0, -1.4), mesh(new T.BoxGeometry(1.2, 3.6, 2.6), deep, 11.5 * k, 0, -1.4), ...[-118, -52, 52, 118].map(q => { const t = q * Math.PI / 180, m = mesh(new T.BoxGeometry(2.6, 4.6, 5), 0x59636b, Math.cos(t) * 11 * .92 * k, Math.sin(t) * 11 * k, -1.6); m.rotation.z = t; return m; }),
    ...[-1, 1].flatMap(s => [strap([[8.4, 6.5, 15.2], [9.7, 6.4, 13.4], [10.6, 6, 9], [10.3, 5.7, 4], [9.9, 5.6, -.5]].map(([x, y, z]) => [x * k, s * y * k, z]), 2.6, HIDE), mesh(new T.BoxGeometry(1, 3.4, 2.4), metal, 11 * k, s * 6 * k, 8.4), strap([[-8.6, 6.5, 15.2], [-10.3, 6.3, 13], [-11.2, 6, 7], [-10.4, 5.6, -.5]].map(([x, y, z]) => [x * k, s * y * k, z]), 2.6, HIDE)]),
    ball(3.5, 0x59636b, 11 * k, 0, 7.6, .42, 1, 1.12, 14), hoop(1.5, .5, metal, 11.6 * k, 0, 12, 0, Math.PI / 2, 12),
    lathe([[12.4 * k, 14.2], [12.6 * k, 15], [11.6 * k, 16.4], [9, 18], [7.9, 20], [7.9, 21]], metal, 26), hoop(12.2 * k, .95, deep, 0, 0, 14.7, 0, 0, 26), ...Array.from({ length: 10 }, (_, i) => mesh(up(new T.CylinderGeometry(.95, 1.1, 1.5, 6)), deep, Math.cos(i * .628 + .3) * 10.5 * k, Math.sin(i * .628 + .3) * 10.5 * k, 17.6)), ...tanks, hose));
  // helmet: round dome, porthole in front, little windows at the sides
  const head = grp(28, bake(ball(10, metal, 0, 0, 0, 1, 1, 1, 22), hoop(7.6, 1.5, deep, 0, 0, -8), hoop(6.3, 1.5, deep, 10, 0, 0, 0, Math.PI / 2, 22), mesh(new T.CylinderGeometry(6.6, 7, 4, 20, 1, true).rotateZ(-Math.PI / 2), metal, 8, 0, 0), ...Array.from({ length: 6 }, (_, i) => ball(.95, metal, 11.2, Math.cos(i * 1.047) * 6.3, Math.sin(i * 1.047) * 6.3, 1, 1, 1, 6)), mesh(new T.CylinderGeometry(5.9, 5.9, 1, 20).rotateZ(Math.PI / 2), 0x10262e, 9.8, 0, 0), ...[-1, 1].flatMap(s => [hoop(3, 1, deep, -.5, s * 9.2, 1, Math.PI / 2), mesh(new T.CylinderGeometry(3, 3, .8, 12), 0x173b46, -.5, s * 9.3, 1)]), ...[-1, 1].flatMap(s => [-1.1, 1.1].map(x => limb([x - .5, s * 10.3, -1.6], [x - .5, s * 10.3, 3.6], .36, deep))), hoop(10, .32, deep, -1.4, 0, 0, 0, Math.PI / 2, 28), mesh(up(new T.CylinderGeometry(7.4, 7.9, 2.4, 22)), metal, 0, 0, -9), ...hat(HATS[hi], trim === metal ? suit : trim, suit === trim ? PALE : suit, metal)));
  const face = new T.Group(), lost = new T.Group(), one = EYES[ei] === 'Cyclops'; face.position.x = lost.position.x = 10.6; for (const s of one ? [0] : [-1, 1]) { const e = new T.Mesh(flat(EYE[EYES[ei]](s)), GLOW), d = new T.Mesh(DIZZY(), GLOW); e.scale.setScalar(1.15); e.position.y = d.position.y = s * 2.7; face.add(e); lost.add(d); } lost.visible = false;
  const shine = new T.Mesh(flat(new T.RingGeometry(4.1, 4.9, 10, 1, .5, .9)), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .45, side: T.DoubleSide })); shine.position.x = 10.8; head.add(face, lost, shine);
  let blades = null; if (HATS[hi] === 'Propeller') { blades = bake(mesh(new T.BoxGeometry(19, 3, .7), PALE), ball(1.6, 0xff6a4d, 0, 0, 0, 1, 1, 1, 8)); blades.position.z = 17; head.add(blades); }
  // arms: the right one holds the tool, the left one is free to wave
  const arm = s => { const g = new T.Group(), h = s < 0 ? [15, 7, -1] : [13, -6, -2], e = [5.5, s * 4.4, -4.4], at = q => h.map((x, i) => e[i] + (x - e[i]) * q); g.position.y = 10.5 * k * s;
    const grip = s < 0 ? 1 : -1, H = (x, y, z) => [h[0] + x, h[1] + y * grip, h[2] + z]; // the palm lies under what it holds, fingers up one side, thumb up the other
    g.add(bake(ball(5 * k, pi === 2 ? trim : suit, 0, 0, 0, 1, 1, .96, 16), sleeve([0, 0, 0], e, 4.5 * k, 4 * k, suit, .32), ball(4.75 * k, band, ...e, 1, 1, .96, 14), sleeve(e, at(.8), 3.9 * k, 3.3 * k, suit, .34), limb(at(.66), at(.9), 3.7 * k, mark, 4.5), hoopAt(at(.67), e, 3.7 * k, .55, metal),
      ball(3.1, DARK, ...H(0, 0, -.6), 1.25, 1, .8, 14), ...[-2.5, -.85, .8, 2.4].flatMap((x, i) => { const l = i === 3 ? .8 : 1; return [limb(H(x, 1.4, -.6), H(x + .1, 3.3 * l, 1.1), 1.02, DARK, .98), ball(.98, DARK, ...H(x + .1, 3.3 * l, 1.1), 1, 1, 1, 8), limb(H(x + .1, 3.3 * l, 1.1), H(x + .1, 2.5 * l, 3.1), .98, DARK, .8), ball(.8, DARK, ...H(x + .1, 2.5 * l, 3.1), 1, 1, 1, 8)]; }), limb(H(-1.6, -1.6, -.4), H(0, -2.9, 1.6), 1.15, DARK, 1), ball(1, DARK, ...H(0, -2.9, 1.6), 1, 1, 1, 8))); return g; };
  const right = arm(-1), left = arm(1), conc = new T.Mesh(new T.IcosahedronGeometry(5), new T.MeshBasicMaterial({ color: 0x45d8bd })), arms = grp(13, right, left, conc); conc.position.set(17, 4, 4); const held = weapon(gun); held.scale.setScalar(1.35); held.position.set(16, -3.5, 2); arms.add(held);
  // legs end in big lead boots
  const legs = [-1, 1].map(s => { const g = new T.Group(); g.position.set(0, s * 5.2 * k, -4); g.add(bake(ball(5.3 * k, low, 0, 0, -2.5, 1, .95, 1, 16), sleeve([0, 0, -2], [.5, 0, -13], 5.3 * k, 4.9 * k, low, .28), ball(5.75 * k, band === suit ? low : band, .7, 0, -13, 1, 1, .72, 16), sleeve([.5, 0, -13], [0, 0, -23.5], 5 * k, 5.2 * k, low, .5), lathe([[4.8, -25.5], [6.3, -24.6], [6.6, -23], [6.3, -21.3], [5, -20.4]].map(([r, z]) => [r * k, z]), mark, 18),
    ball(6, BOOT, 2, 0, -27.2, 1.45, .98, .78, 18), ball(5.1, metal, 6.6, 0, -28, .98, 1, .68, 16), mesh(up(new T.CylinderGeometry(6.3, 6.6, 1.3, 22)).scale(1.5, 1, 1), DARK, 2.6, 0, -29.4), mesh(up(new T.CylinderGeometry(6.6, 6.7, 1.9, 22)).scale(1.5, 1, 1), deep, 2.6, 0, -31), strap([[3.4, -6.1, -27], [4, -4.4, -23.6], [4.2, 0, -22.6], [4, 4.4, -23.6], [3.4, 6.1, -27]], 2, HIDE, [0, 0, -28]))); all.add(g); return g; });
  shade(all); fine = 1;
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
