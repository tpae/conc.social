// The realistic look: physically based materials. Every surface gets colour, relief, roughness and metal, made on the graphics chip when the look is chosen,
// so there is nothing to download. Light is the map's own baked light plus the sun; reflections are captured from the map itself, once by every stage and pool.
import * as T from 'three'; import { paint } from './paint.js'; import { SEA, MURK } from './water.js'; import { METALS } from './dress.js';
const rgb = h => [h >> 16, h >> 8 & 255, h & 255].map(x => x / 255);

// ---- which recipe a texture uses: same names as in paint.js, so the looks agree on what is what ----
const [STONE, SNOW, CONCRETE, PLATE, TILE, PLAIN, GRIT, ROCK, WOOD, PANEL, PICTURE] = Array(11).keys();
function recipe(t) {
  const n = t.name.toLowerCase(), q = (k, c, x = 0) => ({ k, c: rgb(c), x });
  if (/^snow/.test(n)) return q(SNOW, 0xe8eff5); if (t.data) return q(PICTURE, 0, .6);
  if (/^sign|exit|light|lgt|ladder|telepad|glass|grate|tension|fence|stripe|bumper|pinup|poster|crate|ammo|comp|vend|cab|popdog|butt|clock|gear|scrn|silo/.test(n)) return q(PICTURE, 0, /ladder|grate|tension|fence|telepad|silo|gear/.test(n) ? 1 : 0);
  if (/^(white|yellow|black|fade)/.test(n)) return q(PLAIN, { w: 0xe9e6dc, y: 0xe8c84a, b: 0x1b2023, f: 0x6d8790 }[n[0]]);
  if (/grvl|sand|dirt/.test(n)) return q(GRIT, 0x8a7c64); if (/rk\d|rock/.test(n)) return q(ROCK, 0x80766a); if (/wall6|wall0\d|brick/.test(n)) return q(STONE, /crete/.test(n) ? 0x8f8b82 : 0x94856f);
  if (/wood|brd/.test(n)) return q(WOOD, 0x84603c); if (/flr|flatbed|tile/.test(n)) return q(TILE, /lab|cch/.test(n) ? 0x9aa39e : 0x7f7d75); if (/ceil/.test(n)) return q(PANEL, 0xa8a595);
  if (/dr\d|_dr|door|steel|metal|generic|c2a4|c1a4|bab|drkmt|elev|pan|tnnl_sw/.test(n)) return q(PLATE, /drkmt/.test(n) ? 0x50585a : 0x7d8582, /^-|tnnl/.test(n) ? .5 : .28);
  return q(CONCRETE, /fifties|eastpl/.test(n) ? 0xa09a7e : 0x98938a, /crete/.test(n) ? 1 : 0);
}
// uv runs 0..1 over one repeat and everything wraps. Heights are in texels, about one map unit each, so slopes come out true.
const MAKE = `precision highp float; uniform sampler2D src; uniform int kind; uniform int part; uniform vec2 sz; uniform vec3 base; uniform float x; uniform float seed; varying vec2 v;
float hs(vec2 i, vec2 n, float s){ i = mod(i, n); vec3 p = fract(vec3(i.xyx) * .1031 + (s + seed) * .0173); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec2 p, vec2 n, float s){ vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hs(i, n, s), hs(i + vec2(1, 0), n, s), f.x), mix(hs(i + vec2(0, 1), n, s), hs(i + 1., n, s), f.x), f.y); }
float fbm(vec2 u, vec2 n, float s, int o){ float a = .5, t = 0., k = 0.; for (int i = 0; i < 7; i++) { if (i >= o) break; t += a * vn(u * n, n, s + float(i) * 7.); k += a; a *= .5; n *= 2.; } return t / k; }
vec3 pits(vec2 u, vec2 n, float s){ vec2 p = u * n, c = floor(p), f = p - c; float d = 9., id = 0.; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { vec2 g = vec2(i, j), o = vec2(hs(c + g, n, s), hs(c + g, n, s + 3.)) * .7 + .15; float e = length(g + o - f); if (e < d) { d = e; id = hs(c + g, n, s + 5.); } } return vec3(d, id, 0.); }
struct M { vec3 c; float h, r, m, o, a; };
M make(vec2 u){
  M q = M(base, 0., .8, 0., 1., 1.); vec2 n = max(vec2(1.), floor(sz / 32. + .5)); float wide = fbm(u, n, 1., 4), mid = fbm(u, n * 4., 2., 4), fine = fbm(u, n * 16., 3., 2);
  if (kind == 0) { // cut stone blocks in courses, chipped edges, deep sandy joints
    float rows = max(2., floor(sz.y / 32. + .5)), cols = max(2., floor(sz.x / 42. + .5)); vec2 w = u + (vec2(fbm(u, n * 3., 11., 3), fbm(u, n * 3., 12., 3)) - .5) * 3. / sz; float y = w.y * rows, j = floor(y), px = w.x * cols + hs(vec2(j, 0.), vec2(rows, 1.), 4.), i = floor(px);
    vec2 N = vec2(cols, rows); float e0 = i + (hs(vec2(i, j), N, 5.) - .5) * .6; if (px < e0) { i -= 1.; e0 = i + (hs(vec2(i, j), N, 5.) - .5) * .6; } float e1 = i + 1. + (hs(vec2(i + 1., j), N, 5.) - .5) * .6; if (px > e1) { i += 1.; e0 = e1; e1 = i + 1. + (hs(vec2(i + 1., j), N, 5.) - .5) * .6; }
    vec2 d = vec2(min(px - e0, e1 - px) * sz.x / cols, min(y - j, j + 1. - y) * sz.y / rows), z = max(3.6 - d, 0.); float edge = 3.6 - length(z) + (mid - .5) * 2.4, in_ = smoothstep(.2, 2.4, edge), id = hs(vec2(i, j), N, 6.), id2 = hs(vec2(i, j), N, 7.);
    float face = (wide - .5) * 2.8 + (mid - .5) * 1.9 + (fine - .5) * .7 - smoothstep(.62, .8, fbm(u, n * 5., 13., 3)) * 1.1; vec2 lean = (vec2(id, id2) - .5) * .05 * sz / N * (fract(vec2(px, y)) - .5);
    q.h = mix(-1.4 + (fine - .5) * .8, 1.6 + id * 1. + face + lean.x + lean.y, in_); vec3 st = base * (.74 + id * .42) * mix(vec3(1.06, .99, .88), vec3(.93, .99, 1.05), id2); st *= .72 + wide * .34 + mid * .28; st = mix(st, st * vec3(.62, .68, .55), smoothstep(.56, .78, fbm(u, n, 17., 5)) * .55);
    q.c = mix(base * vec3(.66, .63, .58) * (.75 + fine * .5), st, in_); q.r = mix(.96, .66 + mid * .3 - id * .1, in_); q.o = mix(.5, 1., smoothstep(-.5, 3.6, edge)) * (.8 + .2 * smoothstep(.25, .6, mid));
  } else if (kind == 1) { // packed snow with a few glassy, wind-polished patches
    vec2 k = max(vec2(2.), sz / 64.); float a = fbm(u, k, 1., 5), b = fbm(u + .31, k, 9., 4), ice = smoothstep(.56, .68, b); q.h = (a - .5) * 20. * (1. - ice * .5) + (mid - .5) * 1.9 * (1. - ice) + (fine - .5) * .7 * (1. - ice); q.c = mix(base * (.84 + a * .14), vec3(.6, .74, .83), ice * .6); q.r = mix(.72 + fine * .2, .16 + mid * .16, ice); q.o = .86 + .14 * smoothstep(.3, .55, a);
  } else if (kind == 2) { // poured concrete: form seams and tie holes on walls, cracks on floors
    vec3 p = pits(u, sz / 5., 21.); float hole = smoothstep(.2, .1, p.x) * step(.72, p.y); q.h = (wide - .5) * 1.1 + (mid - .5) * .6 + (fine - .5) * .3 - hole * 1.1; q.c = base * (.74 + wide * .36 + mid * .16) * (1. - hole * .35); q.r = .62 + mid * .28; q.o = 1. - hole * .4;
    if (x < .5) { vec2 g = max(vec2(1.), floor(sz / vec2(96., 80.) + .5)), c = u * g, f = fract(c), d = min(f, 1. - f) * sz / g; float s = min(d.x, d.y), seam = smoothstep(1.6, .5, s); vec2 t = abs(abs(f - .5) - vec2(.33, .28)) * sz / g; float tie = length(t); q.h -= seam * 1.5 + smoothstep(2.4, 1.6, tie) * 2.; q.c *= 1. - seam * .4 - smoothstep(2.6, 1.6, tie) * .45; q.o *= 1. - seam * .4 - smoothstep(3.4, 1.6, tie) * .4; float run = smoothstep(.56, .8, fbm(u * vec2(1., 1.), vec2(n.x * 6., 1.), 23., 3)); q.c *= 1. - run * .28; q.r -= run * .2; }
    else { float k = abs(fbm(u, n, 27., 6) - .5), crack = smoothstep(.012, .002, k) * smoothstep(.45, .6, fbm(u, n, 28., 2)); q.h -= crack * 1.6; q.c *= 1. - crack * .6; vec2 d = min(u, 1. - u) * sz; float seam = smoothstep(1.8, .6, min(d.x, d.y)); q.h -= seam * 1.4; q.c *= 1. - seam * .45; q.r -= .12; }
  } else if (kind == 3) { // steel plates: bevelled joints, domed rivets, rust creeping out of the seams
    vec2 g = max(vec2(1.), floor(sz / 64. + .5)), f = fract(u * g), s = sz / g, d = min(f, 1. - f) * s; float e = min(d.x, d.y), joint = smoothstep(1.5, .6, e), id = hs(floor(u * g), g, 31.); vec2 c = mod(f * s, 16.) - 8.; float rv = 0.; if (min(s.x, s.y) > 30.) rv = min(length(vec2(c.x, d.y - 5.)), length(vec2(d.x - 5., c.y)));
    float dome = min(s.x, s.y) > 30. ? sqrt(max(0., 1. - rv * rv / 3.6)) : 0., near = smoothstep(9., 0., e) * .2 + smoothstep(4., 1.5, rv) * .1 * step(30., min(s.x, s.y)), rust = smoothstep(.6, .84, fbm(u, n * 2., 33., 6) + near + x * .09), line = fbm(u, vec2(n.x * 2., sz.y * .5), 34., 2);
    q.h = (wide - .5) * .8 - joint * 1.8 + dome * 1.3 + rust * (mid - .35) * 1.3; q.c = mix(base * 1.12 * (.86 + id * .16 + (line - .5) * .12), mix(vec3(.31, .2, .14), vec3(.5, .31, .19), mid), rust) * (1. - joint * .5); q.m = (1. - rust) * (1. - joint * .5); q.r = mix(.3 + (line - .5) * .24 + wide * .22, .88, rust); q.o = 1. - joint * .5;
  } else if (kind == 4) { // floor tiles, worn to a dull shine
    vec2 g = max(vec2(1.), floor(sz / 32. + .5)), f = fract(u * g), s = sz / g, d = min(f, 1. - f) * s; float e = min(d.x, d.y), gap = smoothstep(1.3, .5, e), id = hs(floor(u * g), g, 41.); q.h = -gap * 1.5 - smoothstep(3., 1.2, e) * .35 + (wide - .5) * .5 + (id - .5) * .5 + (fine - .5) * .12; q.c = base * (.82 + id * .24 + (mid - .5) * .3) * (1. - gap * .6); q.r = mix(.26 + wide * .4 + (mid - .5) * .2, .95, gap); q.o = 1. - gap * .5;
  } else if (kind == 5) { q.h = (mid - .5) * .5 + (fine - .5) * .25; q.c = base * (.9 + wide * .2); q.r = .42 + mid * .3; }
  else if (kind == 6) { vec3 p = pits(u, sz / 4., 51.), b = pits(u, sz / 9., 52.); float s = max(smoothstep(.5, .0, p.x) * .8, smoothstep(.45, 0., b.x) * 1.5 * step(.5, b.y)); q.h = s * 1.6 + (wide - .5) * 3. + fine * .5; q.c = base * (.55 + s * .3 + p.y * .25 + wide * .2); q.r = .9; q.o = .6 + .4 * min(1., s); }
  else if (kind == 7) { float a = fbm(u, n, 61., 6), b = 1. - abs(fbm(u + a * .12, n * 2., 62., 5) * 2. - 1.); q.h = a * 9. + b * 3. + fine * .6; q.c = base * (.5 + a * .5 + b * .25); q.r = .82 + mid * .14; q.o = .55 + .45 * smoothstep(.3, .6, a); }
  else if (kind == 8) { bool side = sz.x > sz.y; vec2 t = side ? u.yx : u, s = side ? sz.yx : sz; float k = max(1., floor(s.x / 24. + .5)), i = floor(t.x * k), f = fract(t.x * k), e = min(f, 1. - f) * s.x / k, id = hs(vec2(i, 0.), vec2(k, 1.), 71.), g = fbm(vec2(t.x, t.y + id), vec2(k * 12., 2.), 72., 4), gap = smoothstep(1.2, .4, e); q.h = -gap * 1.6 + (g - .5) * .9; q.c = base * (.72 + id * .3 + (g - .5) * .6) * (1. - gap * .6); q.r = .58 + g * .25; q.o = 1. - gap * .5; }
  else if (kind == 9) { vec3 p = pits(u, sz / 4., 81.); float hole = smoothstep(.28, .18, p.x) * step(.4, p.y); vec2 d = min(u, 1. - u) * sz; float seam = smoothstep(1.6, .5, min(d.x, d.y)); q.h = -hole * 1.2 - seam * 1.6 + (fine - .5) * .3; q.c = base * (.9 + wide * .16) * (1. - hole * .5 - seam * .4); q.r = .9; q.o = 1. - hole * .4; }
  else if (kind == 11) { // canvas: a fine weave over soft creases, faded and a little dirty
    vec2 w = u * 44., f = fract(w) - .5; float over = mod(floor(w.x) + floor(w.y), 2.), thread = over > .5 ? sqrt(max(0., 1. - f.x * f.x * 3.6)) : sqrt(max(0., 1. - f.y * f.y * 3.6)), a = fbm(u, vec2(3., 2.), 91., 4), crease = 1. - abs(a * 2. - 1.); q.h = thread * .1 + pow(crease, 5.) * .85 + (wide - .5) * .8; q.r = .7 + (mid - .5) * .35 - pow(crease, 8.) * .12; q.m = clamp(.45 + wide * .8 - smoothstep(.55, .75, fbm(u, n * 2., 92., 4)) * .28, 0., 1.); }
  else if (kind == 12) { // worn metal: dents, hairline scratches, tarnish
    float sc = 0.; for (int i = 0; i < 3; i++) { float k = float(i), l = abs(fbm(u + vec2(k * .3, 0.), vec2(2. + k, 3. - k * .5 + .5), 101. + k * 5., 2) - .5); sc = max(sc, smoothstep(.006, .001, l) * smoothstep(.5, .62, fbm(u, vec2(5.), 111. + k, 2))); } vec3 p = pits(u, vec2(7.), 121.); float dent = smoothstep(.34, 0., p.x) * step(.72, p.y); q.h = (wide - .5) * .6 - dent * .35 - sc * .07 + (fine - .5) * .03; q.r = .5 + (mid - .5) * .9 + sc * .2; q.m = smoothstep(.5, .74, fbm(u, n * 3., 131., 5)); }
  else { vec4 t = texture2D(src, u); vec2 e = .6 / sz; vec3 s = (texture2D(src, u + e).rgb + texture2D(src, u - e).rgb + texture2D(src, u + vec2(e.x, -e.y)).rgb + texture2D(src, u + vec2(-e.x, e.y)).rgb) * .25; float l = dot(s, vec3(.35, .5, .15)); q.c = s * (.94 + mid * .12); q.a = t.a; q.h = l * 1.8 + (fine - .5) * .15; q.r = mix(.42, .5, x) + (mid - .5) * .3; q.m = step(.9, x) * .85; }
  return q; }
void main(){ M q = make(v); if (part == 0) { gl_FragColor = vec4(clamp(q.c, 0., 1.), kind == 10 ? q.a : q.o); return; }
  vec2 e = .5 / sz; float hx = make(v + vec2(e.x, 0.)).h - make(v - vec2(e.x, 0.)).h, hy = make(v + vec2(0., e.y)).h - make(v - vec2(0., e.y)).h; vec3 n = normalize(vec3(-hx, -hy, 1.)); gl_FragColor = vec4(n.xy * .5 + .5, clamp(q.r, .05, 1.), q.m); }`;
const QUAD = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// ---- soft shadows ----
// Everything that moves is drawn from the sun's side into a small picture: how far along the light it is, and how far its shadow may reach (the floor below it, so nobody
// on a bridge darkens the room underneath). Looking up, each point first finds what blocks it, then blurs by the distance to it: crisp at the feet, soft from up high.
export const SHADE = `uniform sampler2D sMap; uniform mat4 sMat; uniform float sWide; uniform float sOn;
float shadow(vec3 w, vec3 n, float off){ if (sOn < .5) return 0.; vec3 p = (sMat * vec4(w + n * off, 1.)).xyz; if (min(p.x, p.y) < .03 || max(p.x, p.y) > .97) return 0.; float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, s = 0., k = 0., z = p.z * 600.;
  for (int i = 0; i < NEAR; i++) { float f = float(i), a = f * 2.39996 + turn; vec2 t = textureLod(sMap, p.xy + vec2(cos(a), sin(a)) * sqrt((f + .5) / float(NEAR)) * 15. / sWide, 0.).rg * 600.; if (t.x < z - .9 && t.y > z) { s += t.x; k += 1.; } } if (k < .5) return 0.;
  float gap = z - s / k, r = clamp(gap * .05 + .7, .7, 13.) / sWide, c = 0.;
#ifdef CRISP
  r = clamp(gap * .03 + 1.4, 1.4, 7.) / sWide; turn = 0.;
#endif
  for (int i = 0; i < TAPS; i++) { float f = float(i), a = f * 2.39996 + turn; vec2 t = textureLod(sMap, p.xy + vec2(cos(a), sin(a)) * sqrt((f + .5) / float(TAPS)) * r, 0.).rg * 600.; c += step(t.x, z - .9) * step(z, t.y); }
#ifdef CRISP
  c = smoothstep(.34, .66, c / float(TAPS)) * float(TAPS);
#endif
  return c / float(TAPS) * mix(1., .45, smoothstep(60., 420., gap)) * smoothstep(.97, .88, max(abs(p.x - .5), abs(p.y - .5)) * 2.); }
`, DEPTH = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { floor: { value: 9 }, sMat: { value: null } }, vertexShader: 'uniform mat4 sMat; varying float z; void main(){ vec4 w = modelMatrix * vec4(position, 1.); z = (sMat * w).z; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'uniform float floor; varying float z; void main(){ gl_FragColor = vec4(z, floor, 0., 1.); }' });
const CAST = 3, cast = (o, to) => { o.layers.enable(CAST); o.onBeforeRender = (r, s, c, g, m) => { if (m === DEPTH) { m.uniforms.floor.value = to.reach; m.uniformsNeedUpdate = true; } }; };

// ---- light ----
const LIT = `uniform samplerCube env0; uniform samplerCube env1; uniform float envMix; uniform vec3 sun; uniform float raw;
vec3 sky(vec3 d, float rough){ float l = rough * 6.;
#ifdef LITE
return textureLod(env1, d, l).rgb;
#endif
return mix(textureLod(env0, d, l).rgb, textureLod(env1, d, l).rgb, envMix); }
vec2 split(float r, float nv){ vec4 k = r * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y; return vec2(-1.04, 1.04) * a + k.zw; }
float ggx(float nh, float nl, float nv, float r){ nh = min(nh, 1.); float a = r * r, a2 = a * a, d = nh * nh * (a2 - 1.) + 1., k = a * .5; return a2 / (d * d + 1e-5) * .25 / ((nl * (1. - k) + k) * (nv * (1. - k) + k)) * nl; }
float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float blotch(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec2 o = vec2(0., 1.); return mix(mix(mix(h3(i), h3(i + o.yxx), f.x), mix(h3(i + o.xyx), h3(i + o.yyx), f.x), f.y), mix(mix(h3(i + o.xxy), h3(i + o.yxy), f.x), mix(h3(i + o.xyy), h3(i + o.yyy), f.x), f.y), f.z); }
`, OUT = '\n#include <tonemapping_fragment>\nif (raw > .5) { vec3 c = gl_FragColor.rgb; gl_FragColor = vec4(c.r >= 0. && c.g >= 0. && c.b >= 0. ? min(c, 24.) : vec3(0.), 1.); } else { vec3 c = pow(max(gl_FragColor.rgb, 0.), vec3(1. / 2.2)); c = mix(c, haze, smoothstep(1800., 7500., z) * .28 * (1. - deep)); gl_FragColor.rgb = sink(c, z); } }';
const WALL = MURK + LIT + SHADE + `uniform sampler2D map; uniform sampler2D nrm; uniform sampler2D light; uniform float alpha; uniform float glow; uniform float cut; uniform vec3 haze; varying vec2 a; varying vec2 b; varying vec3 w; varying float z;
void main(){ vec4 t = texture2D(map, a), s = texture2D(nrm, a); if (cut > .5 && t.a < .5) discard; float ao = cut > .5 ? 1. : t.a;
  vec3 p1 = dFdx(w), p2 = dFdy(w), G = normalize(cross(p1, p2)), V = normalize(cameraPosition - w); vec2 u1 = dFdx(a), u2 = dFdy(a); vec3 q1 = cross(p2, G), q2 = cross(G, p1), X = q1 * u1.x + q2 * u2.x, Y = q1 * u1.y + q2 * u2.y; float k = inversesqrt(max(max(dot(X, X), dot(Y, Y)), 1e-20));
  vec2 n = s.xy * 2. - 1.; vec3 N = normalize(X * k * n.x + Y * k * n.y + G * sqrt(max(.04, 1. - dot(n, n)))); float nv = clamp(dot(N, V), .03, 1.);
  float big = blotch(w * .0065), old = .5;
#ifndef LITE
old = blotch(w * .021 + 7.);
#endif
float rough = clamp(s.z + (old - .5) * .16 - smoothstep(.62, .85, big) * .1, .06, 1.), metal = s.w; rough = sqrt(rough * rough + min(.12, dot(fwidth(N), fwidth(N)) * .25)); vec3 alb = pow(t.rgb, vec3(2.2)) * (.72 + big * .38 + old * .18);
  vec3 l = texture2D(light, b).rgb; l = mix(l, vec3(dot(l, vec3(.35, .5, .15))), .3); float lum = dot(l, vec3(.35, .5, .15)), day = smoothstep(.5, .85, lum) * smoothstep(.0, .2, dot(G, sun)); l = pow(l, vec3(.75)) * 1.9 + .06;
  if (deep > .5) { l = l * .8 + .12; if (w.z < level) l += web(w.xy * .034) * smoothstep(.3, .9, abs(G.z)) * .75 * exp(-z * .0012); }
  vec3 E = pow(l, vec3(2.2)); E *= 1.12 / (1. + E * .3); E *= mix(vec3(.9, .98, 1.1), vec3(1.04, 1., .93), day); vec3 L = normalize(G * .45 + mix(vec3(.3, .2, .65), sun + vec3(.45, -.4, -.25), day)); float turn = clamp(max(dot(N, L), 0.) / max(dot(G, L), .25), .12, 1.9);
  float sh = shadow(w, G, 1.2) * smoothstep(.02, .3, dot(G, sun)); E *= 1. - sh * mix(.55, .8, day); day *= 1. - sh;
  vec3 f0 = mix(vec3(.04), alb, metal), c = alb * (1. - metal * .6) * E * turn * ao; vec2 e = split(rough, nv); vec3 R = reflect(-V, N); R = normalize(mix(R, N, rough * rough * .5)); float seen = (1. - sh * .5) * ao * clamp(lum * 2.4 + .12, 0., 1.) * clamp(1. + dot(R, G) * 1.5, 0., 1.);
  c += sky(R, rough) * (f0 * e.x + e.y) * seen; vec3 H = normalize(V + sun); float hv = clamp(dot(H, V), 0., 1.); c += day * 2.6 * ggx(max(dot(N, H), 0.), max(dot(N, sun), 0.), nv, max(rough, .12)) * (f0 + (1. - f0) * pow(1. - hv, 5.)) * vec3(1., .95, .86);
  float lamp = (1. - raw) * .34 / (1. + z * z / 52000.) * (1. - day * .8); c += lamp * ao * nv * (alb * (1. - metal) + f0 * min(ggx(nv, nv, nv, max(rough, .22)), 6.) * .6) * vec3(1., .93, .8);
  c = mix(c, alb * 2.6, glow); float o = alpha < 1. ? clamp(alpha + dot(sky(R, rough) * (f0 * e.x + e.y), vec3(.33)), 0., 1.) : 1.; gl_FragColor = vec4(c, o);` + OUT;
const WATER = MURK + LIT + `uniform float alpha; uniform vec3 haze; varying vec3 w; varying float z;
vec2 swell(vec2 p){ vec2 g = vec2(0.); float a = 1., f = .021; for (int i = 0; i < 6; i++) { float r = float(i) * 2.4 + .6; vec2 d = vec2(cos(r), sin(r)); g += d * cos(dot(p, d) * f + time * (.7 + float(i) * .33) + sin(dot(p, d.yx) * f * .6)) * a; a *= .74; f *= 1.72; } return g * .055; }
void main(){ vec3 G = normalize(cross(dFdx(w), dFdy(w))), V = normalize(cameraPosition - w); float flatness = abs(G.z), calm = 1. / (1. + z * .0009); vec2 s = flatness > .5 ? swell(w.xy) : swell(vec2(w.x + w.y, w.z + time * 40.)); vec3 N = normalize(G + (flatness > .5 ? vec3(-s, 0.) : vec3(s.x, s.x, s.y) * .6) * calm);
  float nv = clamp(dot(N, V), .02, 1.), f = .02 + .98 * pow(1. - nv, 5.); vec3 R = reflect(-V, N), c; float o;
  if (deep > .5) { float out_ = smoothstep(.62, .72, nv); vec3 T_ = refract(-V, N, 1.33); c = mix(vec3(.02, .13, .15), sky(length(T_) > .1 ? T_ : R, .05) * vec3(.7, 1., .98) * 1.3, out_); o = mix(.95, .55, out_); }
  else { vec3 H = normalize(V + sun); float gl = ggx(max(dot(N, H), 0.), max(dot(N, sun), 0.), nv, .14); vec3 body = mix(vec3(.012, .095, .115), vec3(.03, .2, .2), smoothstep(-.06, .1, s.x + s.y)); c = body * (1. - f) + sky(R, .04) * f + min(gl, 30.) * .05; o = mix(alpha * .95, 1., f); }
  gl_FragColor = vec4(c, clamp(o, 0., 1.));` + OUT;
// The comic look's water. From above: clear, with the world mirrored in flat bands and a few pen-white ripples. From below: a round window to the world above, and dark water around it.
export const DRAWN = WATER.slice(0, WATER.indexOf('void main()')) + `void main(){ vec3 G = normalize(cross(dFdx(w), dFdy(w))), V = normalize(cameraPosition - w); float flat_ = abs(G.z), calm = 1. / (1. + z * .0011); vec2 s = flat_ > .5 ? swell(w.xy) : swell(vec2(w.x + w.y, w.z + time * 40.)); vec3 N = normalize(G + (flat_ > .5 ? vec3(-s, 0.) : vec3(s.x, s.x, s.y) * .6) * calm);
  float nv = clamp(dot(N, V), .02, 1.), f = .03 + .97 * pow(1. - nv, 4.), o, l = web(w.xy * .033 + s * 1.2) * (.72 + .5 * sin(w.x * .011 + time * .2) * sin(w.y * .013 - time * .17)), aa = fwidth(l) + .03, pen = smoothstep(.56 - aa, .56 + aa, l) * smoothstep(1500., 250., z); vec3 c;
  if (deep > .5) { float e = fwidth(nv) + .004, in_ = smoothstep(.665 - e, .665 + e, nv), ring = smoothstep(.642 - e, .642 + e, nv) * (1. - in_); vec3 T_ = refract(-V, N, 1.33), up = length(T_) > .1 ? T_ : reflect(-V, N), dark = mix(murk * .8, murk * 1.25, smoothstep(-.01, .01, s.x + s.y * .6));
    c = mix(dark + pen * vec3(.1, .3, .28), sky(up, .03) * vec3(.82, 1.06, 1.02) + vec3(.02, .07, .07), in_); c = mix(c, vec3(.78, 1., .95), ring * .6); c += in_ * pen * .22; o = mix(.97, .86, in_); }
  else { float b = f * 5., q = (floor(b) + smoothstep(.5 - fwidth(b) - .08, .5 + fwidth(b) + .08, fract(b))) / 5.; f = mix(f, clamp(q, 0., 1.), .6); vec3 body = mix(vec3(.02, .36, .44), vec3(.05, .52, .57), smoothstep(-.012, .012, s.x + s.y));
    vec3 H = normalize(V + sun); float gl = smoothstep(.985, .99, dot(N, H)); c = mix(body, sky(reflect(-V, N), .03), min(f, .85)) + gl * .5; c = mix(c, vec3(.82, 1., .97), pen * .5); o = clamp(mix(alpha * .78, .98, f) + pen * .35 + gl, 0., 1.); }
  c = mix(c, haze, smoothstep(1800., 7500., z) * .28 * (1. - deep)); gl_FragColor = vec4(deep > .5 ? mix(c, murk, 1. - exp(-pow(z * .0007, 1.25))) : c, o); }`;
export const VERT = 'attribute vec2 lm; varying vec2 a; varying vec2 b; varying vec3 w; varying float z; void main(){ a = uv; b = lm; w = position; vec4 p = modelViewMatrix * vec4(position, 1.); z = -p.z; gl_Position = projectionMatrix * p; }';

// ---- divers, tools and crates: a real finish for each colour they are built from ----
const key = c => c.toString(16), FINISH = new Map(), dim = h => new T.Color(h).multiplyScalar(.62).getHex();
for (const [, m] of METALS) { FINISH.set(key(m), [1, .24]); FINISH.set(key(dim(m)), [1, .38]); } for (const m of [0x889090, 0xb98a3e, 0xc7703a, 0xffc93a, 0xc9a45a]) FINISH.set(key(m), [1, .28]); for (const m of [0x31383a, 0x33393a]) FINISH.set(key(m), [.8, .42]); for (const m of [0x10262e, 0x173b46]) FINISH.set(key(m), [0, .04]); for (const m of [0x45d8bd, 0x8ff5ff]) FINISH.set(key(m), [.1, .16]); for (const m of [0x2b2f36, 0x3a3631]) FINISH.set(key(m), [0, .7]);
export const finish = c => FINISH.get(key(c.getHex())) || [0, .5]; // everything else is rubber and waxed canvas
const twins = new Map(), GEAR = { cloth: { value: null }, worn: { value: null } }; let SHARED = null; // SHARED: the uniforms and defines of the look that is on
// The one material of every baked diver, tool and crate. `lit` is how much sky light and sun reach the spot it stands on.
function gear(lit) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1 }); m.defines = { ...m.defines, ...SHARED.defines }; m.onBeforeCompile = s => { Object.assign(s.uniforms, SHARED.u, GEAR, { lit });
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec3 mr; varying vec3 vMr; varying vec3 vO; varying vec3 vN; varying vec3 vW; void main() { vMr = mr; vO = position; vN = normal; vW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D cloth; uniform sampler2D worn; uniform vec2 lit; uniform vec3 sun; uniform mat3 normalMatrix; varying vec3 vMr; varying vec3 vO; varying vec3 vN; varying vec3 vW; ${SHADE}
      vec4 skin(vec2 p){ return vMr.x > .5 ? textureLod(worn, p * .05, max(0., log2(length(fwidth(vO)) * .05 * 512.))) : textureLod(cloth, p * .075, max(0., log2(length(fwidth(vO)) * .075 * 512.))); }
      void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 tw = pow(abs(normalize(vN)), vec3(5.)); 
#ifdef LITE
      tw = tw.x > max(tw.y, tw.z) ? vec3(1., 0., 0.) : tw.y > tw.z ? vec3(0., 1., 0.) : vec3(0., 0., 1.); vec4 tx = skin(tw.x > .5 ? vO.yz : tw.y > .5 ? vO.xz : vO.xy), ty = tx, tz = tx;
#else
      tw /= tw.x + tw.y + tw.z; vec4 tx = skin(vO.yz), ty = skin(vO.xz + 3.7), tz = skin(vO.xy + 7.3);
#endif
      vec2 nx = tx.xy * 2. - 1., ny = ty.xy * 2. - 1., nz = tz.xy * 2. - 1.; vec3 bump = vec3(0., nx) * tw.x + vec3(ny.x, 0., ny.y) * tw.y + vec3(nz, 0.) * tw.z; vec2 rm = tx.zw * tw.x + ty.zw * tw.y + tz.zw * tw.z; bool metal = vMr.x > .5, glass = vMr.y < .1, paint = !metal && vMr.y < .3;
      if (glass) bump = vec3(0.); else if (paint) { bump *= .1; rm.y = .7 + rm.y * .1; } float close_ = vMr.z, old = metal ? clamp(rm.y * .75 + (1. - close_) * .55 - .12, 0., 1.) : 0.; if (metal) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.34, .36, .3) + vec3(.01, .03, .022), old * .8); else if (!glass) diffuseColor.rgb *= (.74 + rm.y * .48) * mix(vec3(.8, .74, .68), vec3(1.), smoothstep(.2, .75, close_));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = glass ? vMr.y : paint ? vMr.y + (rm.x - .5) * .15 : metal ? clamp(vMr.y + (rm.x - .5) * .42 + old * .34, .12, 1.) : clamp(vMr.y * .55 + rm.x * .6, .3, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMr.x * (1. - old * .45);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + normalMatrix * bump * (metal ? 1.1 : .9));')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float sh = 1.;
#ifndef LITE
      sh -= shadow(vW, inverseTransformDirection(normalize(vNormal), viewMatrix), 1.6);
#endif
      reflectedLight.directDiffuse *= lit.y * sh; reflectedLight.directSpecular *= lit.y * sh; reflectedLight.indirectDiffuse *= lit.x * close_ * (.7 + .3 * sh); reflectedLight.indirectSpecular *= lit.x * mix(close_, 1., .25) * (.6 + .4 * sh);`); }; return m;
}
const BRIGHT = { value: new T.Vector2(1, 1), reach: 9 };
function twin(m, lit) {
  if (m.vertexColors) { if (lit.skin) return lit.skin; return lit.skin = gear(lit); }
  let r = twins.get(m); if (r) return r; const [metalness, roughness] = finish(m.color); twins.set(m, r = new T.MeshStandardMaterial({ color: m.color, metalness, roughness })); return r;
}
// The comic look's own diver material: flat bands, but lit by where they stand, with dark creases, a cool shade side, a glint on metal and a light edge.
function drawn(m, lit) {
  const all = lit.inks ||= new Map(); let r = all.get(m); if (r) return r; r = m.clone(); r.onBeforeCompile = s => { s.uniforms.lit = lit; const baked = m.vertexColors;
    s.vertexShader = s.vertexShader.replace('void main() {', `${baked ? 'attribute vec3 mr;' : ''} varying vec3 vMr; void main() { vMr = ${baked ? 'mr' : 'vec3(0., .5, 1.)'};`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec2 lit; varying vec3 vMr; void main() {').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float sunny = mix(.3, 1., lit.y), crease = mix(.72, 1., smoothstep(.42, .5, vMr.z)); reflectedLight.directDiffuse *= sunny * crease; reflectedLight.indirectDiffuse *= mix(.55, 1., lit.x) * crease * mix(vec3(.84, .93, 1.16), vec3(1.), lit.y * .6);
      vec3 E_ = normalize(vViewPosition), H_ = normalize(E_ + normalize((viewMatrix * vec4(.38, -.53, .76, 0.)).xyz)); float edge = 1. - max(dot(normal, E_), 0.), up = smoothstep(-.1, .1, dot(normal, normalize((viewMatrix * vec4(-.5, .5, .7, 0.)).xyz)));
      reflectedLight.directDiffuse += (smoothstep(.62, .68, edge) * up * .3 * diffuseColor.rgb + (vMr.x > .5 ? smoothstep(.955, .965, dot(normal, H_)) * .5 * vec3(1., .95, .8) : vec3(0.))) * mix(.35, 1., lit.y);`); }; r.customProgramCacheKey = () => 'drawn' + !!m.vertexColors; all.set(m, r); return r;
}
// Dress everything in a group for a look: 'real', 'ink', or nothing for the plain drawn materials.
// lit: the light where it stands ({ value, reach }), shared by all its parts.
export function fit(root, look, lit = BRIGHT) {
  const go = (o, l) => { l = o.lit || l; if (o.isMesh && (o.toon || o.material.isMeshToonMaterial)) { const t = o.toon ||= o.material; o.material = look === 'real' ? twin(t, l) : look === 'ink' ? drawn(t, l) : t; if (look) cast(o, l); } for (const c of o.children) go(c, l); }; go(root, lit); return root;
}
export function unfit(lit) { lit.skin?.dispose(); if (lit.inks) for (const m of lit.inks.values()) m.dispose(); }

// Where the light comes from: the sun's shadow picture, how bright each floor is, and what can be seen from every stage and pool.
export const rays = () => ({ env0: { value: null }, env1: { value: null }, envMix: { value: 1 }, sMap: { value: null }, sMat: { value: new T.Matrix4() }, sWide: { value: 1 }, sOn: { value: 0 } });
export const small = view => view.touch ?? matchMedia('(hover: none) and (pointer: coarse)').matches, taps = lite => lite ? { LITE: 1, NEAR: 6, TAPS: 8 } : { NEAR: 12, TAPS: 20 };
export class Glow {
  constructor(view, u) {
    this.view = view; this.r = view.r; this.u = u; this.parts = view.parts; const w = view.game.world, env = w.ents.find(e => e.classname === 'light_environment'), pitch = (+env?.pitch || -50) * Math.PI / 180, yaw = (+(env?.angles || '').split(' ')[1] || 0) * Math.PI / 180; this.sun = new T.Vector3(-Math.cos(pitch) * Math.cos(yaw), -Math.cos(pitch) * Math.sin(yaw), -Math.sin(pitch));
    const lite = this.lite = small(view), size = lite ? 512 : 1024; this.half = lite ? 300 : 420; this.srt = new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.eye = new T.OrthographicCamera(-this.half, this.half, this.half, -this.half, 1, 2400); this.eye.layers.set(CAST); u.sMap.value = this.srt.texture; u.sWide.value = this.half * 2; this.floors();
    this.probes = [...Object.values(w.stages).map(s => new T.Vector3(s.p[0], s.p[1], s.p[2] + 70)), ...w.waters.filter(m => Math.min(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1]) > 200).map(m => new T.Vector3((m.lo[0] + m.hi[0]) / 2, (m.lo[1] + m.hi[1]) / 2, m.hi[2] + 50))].map(at => ({ at }));
  }
  // Draw what moves from the sun's side, around the camera. The picture moves in whole dots, so edges do not crawl.
  shadows(at) {
    const r = this.r, V = this.view, c = this.eye, s = this.sun, dot = this.half * 2 / this.srt.width; c.up.set(0, 1, 0); c.position.set(0, 0, 0); c.lookAt(-s.x, -s.y, -s.z); c.updateMatrixWorld(); const p = new T.Vector3(...at).applyMatrix4(c.matrixWorldInverse); p.x = Math.round(p.x / dot) * dot; p.y = Math.round(p.y / dot) * dot; const mid = p.clone().applyMatrix4(c.matrixWorld); c.position.copy(mid).addScaledVector(s, 1200); c.updateMatrixWorld(); c.updateProjectionMatrix();
    const h = this.half * 2, e = c.matrixWorldInverse.elements; this.u.sMat.value.set(e[0] / h, e[4] / h, e[8] / h, e[12] / h + .5, e[1] / h, e[5] / h, e[9] / h, e[13] / h + .5, -e[2] / 600, -e[6] / 600, -e[10] / 600, (-e[14] - 1200) / 600, 0, 0, 0, 1);
    this.u.sOn.value = 0; const S = V.scene, old = r.getClearColor(new T.Color()), al = r.getClearAlpha(), map = this.u.sMap.value; this.u.sMap.value = null; S.overrideMaterial = DEPTH; DEPTH.uniforms.sMat.value = this.u.sMat.value; r.setRenderTarget(this.srt); r.setClearColor(0xffffff, 1); r.clear(); r.render(S, c); r.setRenderTarget(null); S.overrideMaterial = null; r.setClearColor(old, al); this.u.sMap.value = map; this.u.sOn.value = 1;
  }
  // How far along the light a shadow cast from p may reach: to just below the floor at height z.
  reach(p, z) { const e = this.u.sMat.value.elements; return e[2] * p[0] + e[6] * p[1] + e[10] * (z - 45) + e[14]; }
  // The baked light on the floor under a point, so people stand in the same sun or shade as the ground they are on.
  floors() { const W = this.view.game.world, M = this.atlas = this.view.mesh; if (W.grid) { this.grid = W.grid; return; } const grid = this.grid = W.grid = new Map(); for (const g of M.groups) { if (g.tex.name[0] === '!' || g.alpha < 1) continue; const P = g.pos, L = g.lm; for (let i = 0; i < P.length / 3; i += 3) { const a = i * 3, ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], d = ux * vy - uy * vx; if (Math.abs(d) < 1) continue; const t = [P[a], P[a + 1], P[a + 2], ux, uy, P[a + 5] - P[a + 2], vx, vy, P[a + 8] - P[a + 2], d, L[i * 2], L[i * 2 + 1], L[i * 2 + 2] - L[i * 2], L[i * 2 + 3] - L[i * 2 + 1], L[i * 2 + 4] - L[i * 2], L[i * 2 + 5] - L[i * 2 + 1]];
    for (let x = Math.floor((P[a] + Math.min(0, ux, vx)) / 128); x <= (P[a] + Math.max(0, ux, vx)) / 128; x++) for (let y = Math.floor((P[a + 1] + Math.min(0, uy, vy)) / 128); y <= (P[a + 1] + Math.max(0, uy, vy)) / 128; y++) { const k = x * 4096 + y; (grid.get(k) || grid.set(k, []).get(k)).push(t); } } } }
  bright(p) { let best = -1e9, l = null; for (const t of this.grid.get(Math.floor(p[0] / 128) * 4096 + Math.floor(p[1] / 128)) || []) { const x = p[0] - t[0], y = p[1] - t[1], u = (x * t[7] - y * t[6]) / t[9], v = (t[3] * y - t[4] * x) / t[9]; if (u < -.001 || v < -.001 || u + v > 1.001) continue; const z = t[2] + t[5] * u + t[8] * v; if (z > best && z < p[2]) { best = z; l = [t[10] + t[12] * u + t[14] * v, t[11] + t[13] * u + t[15] * v]; } }
    if (!l) return [.8, .5]; const n = this.atlas.size, i = (Math.floor(l[1] * n) * n + Math.floor(l[0] * n)) * 4, a = this.atlas.atlas, lum = (a[i] * .35 + a[i + 1] * .5 + a[i + 2] * .15) / 255, q = Math.min(1, Math.max(0, (lum - .5) / .35)); return [.3 + Math.min(1, lum * 1.5) * .8, q * q * (3 - 2 * q)]; }
  light(lit, p, dt) { if (!((lit.wait = (lit.wait ?? 0) - dt) > 0)) { lit.wait = .1 + Math.random() * .08; lit.want = this.bright(p); } const k = lit.seen ? 1 - Math.exp(-dt * 7) : 1; lit.seen = true; lit.value.x += (lit.want[0] - lit.value.x) * k; lit.value.y += (lit.want[1] - lit.value.y) * k; }
  // Look around once from every stage and pool, and keep what was seen for the reflections.
  capture() {
    const V = this.view, hid = []; V.scene.traverse(o => { if (o.visible && (o.isPoints || o.isSprite || o.isMesh && !this.parts.some(p => p.mesh === o) && o !== V.dome)) { hid.push(o); o.visible = false; } }); const deep = SEA.deep.value; SEA.deep.value = 0; const real = !!this.pm, side = real ? 128 : 256; if (real) this.u.raw.value = 1;
    const none = new T.WebGLCubeRenderTarget(4, { type: T.HalfFloatType }); const r = this.r; for (let f = 0; f < 6; f++) { r.setRenderTarget(none, f); r.clear(); }
    for (const p of this.probes) { const rt = p.rt = new T.WebGLCubeRenderTarget(side, { type: real ? T.HalfFloatType : T.UnsignedByteType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), c = new T.CubeCamera(4, 20000, rt); c.position.copy(p.at); this.u.env0.value = this.u.env1.value = none.texture; c.updateMatrixWorld(true); const auto = r.autoClear; r.autoClear = true; c.update(r, V.scene); r.autoClear = auto; if (real) p.pm = this.pm.fromCubemap(rt.texture).texture; }
    r.setRenderTarget(null); if (real) this.u.raw.value = 0; SEA.deep.value = deep; for (const o of hid) o.visible = true; this.at = null; this.follow(V.game.me.p, 9); none.dispose();
  }
  // Reflections come from the nearest capture; they fade over as you move on.
  follow(p, dt) { const d = q => (q.at.x - p[0]) ** 2 + (q.at.y - p[1]) ** 2 + (q.at.z - p[2]) ** 2, best = this.probes.reduce((a, b) => d(b) < d(a) ? b : a), u = this.u; u.envMix.value = Math.min(1, u.envMix.value + dt * 1.6); if (best !== this.at && (!this.at || u.envMix.value === 1 && d(best) < d(this.at) * .8)) { u.env0.value = (this.at || best).rt.texture; u.env1.value = best.rt.texture; u.envMix.value = this.at ? 0 : 1; this.at = best; if (best.pm) for (const s of [this.view.scene, this.view.hands]) s.environment = best.pm; } }
}

export class Real extends Glow {
  constructor(view) { // view.parts: [{ mesh, tex, alpha, wet }], view.light: the lightmap
    super(view, { ...rays(), raw: view.raw, haze: { value: view.haze }, ...SEA }); this.u.sun = { value: this.sun }; const r = this.r, lite = this.lite, defines = taps(lite); this.made = new Map(); const cap = lite ? 512 : 1024, dens = lite ? 4 : 8, aniso = Math.min(8, r.capabilities.getMaxAnisotropy()); SHARED = { u: this.u, defines };
    const cam = new T.Camera(), q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: QUAD, fragmentShader: MAKE, uniforms: { src: { value: null }, kind: { value: 0 }, part: { value: 0 }, sz: { value: new T.Vector2() }, base: { value: new T.Vector3() }, x: { value: 0 }, seed: { value: 0 } } })), S = new T.Scene(), U = q.material.uniforms; q.frustumCulled = false; S.add(q);
    for (const p of this.parts) {
      if (p.wet) { p.real = new T.ShaderMaterial({ defines, transparent: true, depthWrite: false, vertexShader: VERT, fragmentShader: WATER, uniforms: { ...this.u, alpha: { value: p.alpha } } }); continue; }
      const t = p.tex, main = this.area(t) > .01; let m = this.made.get(t); if (!m) {
        const c = recipe(t), pic = c.k === PICTURE, src = pic ? t.data ? new T.DataTexture(t.data, t.w, t.h) : new T.CanvasTexture(paint(t)) : null; if (src) { src.flipY = false; src.wrapS = src.wrapT = T.RepeatWrapping; src.minFilter = src.magFilter = T.LinearFilter; src.needsUpdate = true; }
        const small = Math.max(t.w, t.h) <= 32 && !pic, sz = small ? [64, 64] : [t.w, t.h], k = Math.min(pic ? lite && !main ? 2 : 4 : main ? dens : dens / 2, cap / Math.max(...sz)), W = Math.round(sz[0] * k), H = Math.round(sz[1] * k); U.src.value = src; U.kind.value = c.k; U.base.value.set(...c.c); U.x.value = c.x; U.sz.value.set(...sz); U.seed.value = [...t.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
        m = [0, 1].map(part => { const rt = new T.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: aniso }); U.part.value = part; r.setRenderTarget(rt); r.render(S, cam); return rt; }); m.cut = pic ? 1 : 0; src?.dispose(); this.made.set(t, m);
      }
      p.real = new T.ShaderMaterial({ defines, vertexShader: VERT, fragmentShader: WALL, side: p.alpha < 1 ? T.DoubleSide : T.FrontSide, transparent: p.alpha < 1, depthWrite: p.alpha === 1, uniforms: { ...this.u, map: { value: m[0].texture }, nrm: { value: m[1].texture }, light: { value: view.light }, alpha: { value: p.alpha }, glow: { value: /light|lgt/i.test(t.name) ? 1 : 0 }, cut: { value: m.cut } } });
    }
    for (const [k, kind, sz] of [['cloth', 11, 13], ['worn', 12, 20]]) { const rt = new T.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: aniso }); U.kind.value = kind; U.part.value = 1; U.sz.value.set(sz, sz); U.seed.value = 5; r.setRenderTarget(rt); r.render(S, cam); GEAR[k].value = rt.texture; }
    r.setRenderTarget(null); q.geometry.dispose(); q.material.dispose(); this.pm = new T.PMREMGenerator(r);
  }
  // How much of the map a texture covers, 0..1. What you hardly see gets a smaller picture.
  area(t) { if (!this.cover) { this.cover = new Map(); let all = 0; const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(); for (const p of this.parts) { const P = p.mesh.geometry.attributes.position; let s = 0; for (let i = 0; i < P.count; i += 3) { A.fromBufferAttribute(P, i); B.fromBufferAttribute(P, i + 1).sub(A); C.fromBufferAttribute(P, i + 2).sub(A); s += B.cross(C).length() / 2; } all += s; this.cover.set(p.tex, (this.cover.get(p.tex) || 0) + s); } for (const [k, v] of this.cover) this.cover.set(k, v / all); } return this.cover.get(t); }
  show(on) { for (const p of this.parts) p.mesh.material = on ? p.real : p.plain; }
}
