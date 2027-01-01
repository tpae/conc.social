// The comic look: pen lines around everything, flat bands of light, and hatching in the shade.
import * as T from 'three'; import { SEA } from './water.js';
export const INK = { value: 1 }; // 1 when the inked look is on; shared by every shader that changes with it
// The world is drawn into a texture before the lines go on, so every material has to hand over finished screen colours itself.
T.ShaderChunk.colorspace_fragment = 'gl_FragColor = sRGBTransferOETF( gl_FragColor );';
const steps = new T.DataTexture(new Uint8Array([96, 96, 176, 255]), 4, 1, T.RedFormat); steps.minFilter = steps.magFilter = T.NearestFilter; steps.needsUpdate = true;
export const toon = o => new T.MeshToonMaterial({ gradientMap: steps, ...o });
export class Pen {
  constructor() {
    this.cam = new T.Camera(); this.u = { frame: { value: null }, depth: { value: null }, px: { value: new T.Vector2() }, dot1: { value: new T.Vector2() }, deep: { value: 0 }, back: { value: new T.Matrix4() }, eye: { value: new T.Vector3() }, e1: { value: new T.Vector3() }, e2: { value: new T.Vector3() }, sun: { value: new T.Vector3() }, time: SEA.time, level: SEA.level };
    // The stored depth runs in a straight line across any flat surface, so where it bends there is an edge: an outline or a corner.
    // Each reading takes the nearer of two pixels, which closes the hair-thin gaps between map faces. Whole pixels only: uneven steps would ink flat floors.
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D frame; uniform sampler2D depth; uniform vec2 px; uniform float deep; varying vec2 v; uniform vec2 dot1; uniform mat4 back; uniform vec3 eye; uniform vec3 e1; uniform vec3 e2; uniform vec3 sun; uniform float time; uniform float level; float at(vec2 o){ vec2 p = (floor(v / dot1) + .5 + sign(o) * floor(abs(o) * px / dot1 + .5)) * dot1; return 1. - min(texture2D(depth, p).r, texture2D(depth, p + dot1).r); }\n' +
        'float line(float r){ float c = at(vec2(0.)), l = at(vec2(-r, 0.)), k = at(vec2(r, 0.)), u = at(vec2(0., r)), d = at(vec2(0., -r)); return (abs(l + k - 2. * c) + abs(u + d - 2. * c)) / max(max(max(l, k), max(u, d)), max(c, 1e-6)); }\n' +
        'void main(){ vec3 c = texture2D(frame, v).rgb; float w = .8 + .35 * sin(v.x * 23. + sin(v.y * 17.) * 2.), z = 3. / max(at(vec2(0.)), 1e-5), near = exp(-z / 2600.); float e = max(smoothstep(.0055, .011, line(1.15 * w)) * mix(.3, .95, near), smoothstep(.05, .11, line(2.3 * w)) * mix(.5, 1., near));\n' +
        'float g = dot(c, vec3(.3, .55, .15)); c = mix(vec3(g), c, 1.16); c = mix(c, c * c * (3. - 2. * c), .35); c = mix(c, vec3(.075, .08, .105), e * mix(1., .6, deep));\n' +
        // light shafts: flat rays that fan out from the sun through the water, stronger the more water you look through
        'if (deep > .5 && dot(sun, sun) > .5) { vec4 p = back * vec4(v * 2. - 1., 1., 1.); vec3 d = normalize(p.xyz / p.w - eye); float u = dot(d, sun), a = atan(dot(d, e1), dot(d, e2)) + dot(eye, e1) * .0012, n = sin(a * 11. + sin(time * .23) * 2.) * .5 + sin(a * 23. - time * .31) * .3 + sin(a * 37. + time * .19) * .2; c += vec3(.3, .62, .56) * (smoothstep(.16, .24, n) * .5 + smoothstep(.42, .5, n) * .5) * .32 * smoothstep(-.25, .6, u) * smoothstep(.995, .9, u) * (1. - exp(-z / 420.)) * exp(-max(level - eye.z, 0.) / 700.); }\n' +
        'gl_FragColor = vec4(c, 1.); }' })); q.frustumCulled = false; this.scene = new T.Scene(); this.scene.add(q);
  }
  draw(r, scene, cam, deep, soft, sun) {
    if (sun && deep) { cam.updateMatrixWorld(); const U = this.u; U.sun.value.copy(sun); U.back.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U.eye.value.copy(cam.position); U.e1.value.set(0, 1, 0).cross(sun).normalize(); U.e2.value.crossVectors(sun, U.e1.value); } else this.u.sun.value.set(0, 0, 0);
    const s = r.getDrawingBufferSize(new T.Vector2()), n = soft ? 2 : 4; if (!this.rt || this.rt.width !== s.x || this.rt.height !== s.y || this.rt.samples !== n) { this.rt?.depthTexture.dispose(); this.rt?.dispose(); this.rt = new T.WebGLRenderTarget(s.x, s.y, { samples: n, depthTexture: new T.DepthTexture(s.x, s.y, T.UnsignedIntType) }); }
    const w = Math.max(1, s.y / 640) * .95; this.u.frame.value = this.rt.texture; this.u.depth.value = this.rt.depthTexture; this.u.px.value.set(w / s.x, w / s.y); this.u.dot1.value.set(1 / s.x, 1 / s.y); this.u.deep.value = deep; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); r.setRenderTarget(null); r.clear(); r.render(this.scene, this.cam);
  }
}
// What you hold is drawn on top afterwards, so it gets its outline from a slightly larger black copy behind it.
const BLACK = new T.ShaderMaterial({ side: T.BackSide, uniforms: { ink: INK }, vertexShader: 'uniform float ink; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * .2 * ink, 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(.075, .08, .105, 1.); }' });
export function outline(group) {
  const all = []; group.traverse(o => { if (o.isMesh) all.push(o); });
  for (const o of all) { const g = o.geometry.clone(), P = g.attributes.position, N = g.attributes.normal, sum = new Map(), key = i => `${P.getX(i).toFixed(2)},${P.getY(i).toFixed(2)},${P.getZ(i).toFixed(2)}`; for (let i = 0; i < P.count; i++) { const k = key(i), s = sum.get(k) || [0, 0, 0]; s[0] += N.getX(i); s[1] += N.getY(i); s[2] += N.getZ(i); sum.set(k, s); } for (let i = 0; i < P.count; i++) { const s = sum.get(key(i)), l = Math.hypot(...s) || 1; N.setXYZ(i, s[0] / l, s[1] / l, s[2] / l); } o.add(new T.Mesh(g, BLACK)); }
  return group;
}
// A shout drawn into the world where something bursts.
const shouts = new Map();
export function shout(text, color) {
  let t = shouts.get(text); if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); g.rotate(-.12); g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < 26; i++) { const a = i * Math.PI / 13, r = i % 2 ? 76 : 104 + Math.sin(i * 5) * 16; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * .8); } g.closePath(); g.lineWidth = 12; g.strokeStyle = '#15161c'; g.stroke(); g.fillStyle = color; g.fill();
  g.font = `${Math.min(62, 330 / text.length)}px "Protest Strike", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 13; g.strokeText(text, 0, 4); g.fillStyle = '#fff4dc'; g.fillText(text, 0, 0); t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; shouts.set(text, t); return t;
}
// The starburst behind your diver on the title screen. It ignores the walls in front of it, but writes its depth, so it gets a pen line too.
export function burst() {
  const s = new T.Shape(); for (let i = 0; i < 36; i++) { const a = i * Math.PI / 18, r = i % 2 ? 47 : 68 + Math.sin(i * 7.3) * 9; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, depthFunc: T.AlwaysDepth, fog: false })); m.renderOrder = -1; return m;
}
