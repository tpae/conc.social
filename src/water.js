// Water, seen from above and from inside: shared shader code, drifting silt and the wobble pass.
import * as T from 'three';
export const SEA = { // shared by every map surface; view.js keeps these up to date
  time: { value: 0 }, deep: { value: 0 }, level: { value: 0 }, murk: { value: new T.Vector3(.1, .4, .45) }, chunk: { value: 1 },
};
// Under water: warm colours go first, then everything fades into the murk. Works in the map's own gamma-space colours.
export const MURK = 'uniform float time; uniform float deep; uniform float level; uniform vec3 murk; uniform float chunk; vec3 sink(vec3 c, float z){ if (deep < .5) return c; float g = dot(c, vec3(.35, .5, .15)); c = mix(c, g * vec3(.62, 1.08, 1.12), .62); c *= exp(-z * vec3(.0014, .0003, .0002)); return mix(c, murk, 1. - exp(-pow(z * .00115, 1.25))); }\n' +
  'float web(vec2 p){ p += .7 * vec2(sin(p.y * 1.3 + time * .9), cos(p.x * 1.1 - time * .7)); float a = abs(sin(p.x + sin(p.y * .7 + time * .5))), b = abs(sin(p.y * 1.1 + sin(p.x * .8 - time * .6))); return pow(1. - min(a, b), 5.); }\n';
export const waterSurface = {
  vertexShader: 'varying vec2 a; varying vec3 w; varying float z; void main(){ a = uv; w = position; vec4 p = modelViewMatrix * vec4(position, 1.); z = -p.z; gl_Position = projectionMatrix * p; }',
  fragmentShader: MURK + 'uniform sampler2D map; uniform float alpha; varying vec2 a; varying vec3 w; varying float z; void main(){ vec2 q = a + vec2(sin(a.y * 6.283 + time * .9), sin(a.x * 6.283 + time * .75)) * .07; vec3 s = texture2D(map, q).rgb, t = texture2D(map, vec2(a.y, -a.x) * .61 + vec2(time * .021, time * -.013)).rgb; vec3 c = s * .72 + t * .42; float glint = smoothstep(.62, .95, s.g * .6 + t.g * .6);\n' +
    'vec3 n = normalize(cross(dFdx(w), dFdy(w))), e = normalize(cameraPosition - w); float f = pow(1. - abs(dot(n, e)), 3.), o;\n' +
    'if (deep > .5) { c = mix(vec3(.62, .9, .88), c * 1.15, smoothstep(.0, .55, f * 1.6)) + glint * .3; o = mix(.42, .96, smoothstep(0., .5, f * 1.5)) + glint * .3; } else { c = mix(c * .82, vec3(.66, .62, .62), f * .5) + glint * vec3(.3, .28, .25); o = mix(alpha * .92, .97, f); }\n' +
    'gl_FragColor = vec4(sink(c, z), min(o, 1.)); }',
};
export function silt() { // specks hanging in the water around the camera; the box of them wraps as you move
  const n = 420, g = new T.BufferGeometry(), a = new Float32Array(n * 3).map(() => Math.random()); g.setAttribute('position', new T.BufferAttribute(a, 3));
  const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: SEA,
    vertexShader: 'uniform float time; uniform float level; varying float o; void main(){ float S = 520.; vec3 p = mod(position * S + vec3(sin(time * .3 + position.z * 20.) * 9., time * 5., time * (3. + position.x * 5.)) - cameraPosition, S) - S * .5; float d = length(p); vec3 w = p + cameraPosition; o = smoothstep(S * .5, S * .2, d) * smoothstep(8., 40., d) * step(w.z, level - 3.); vec4 v = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(projectionMatrix[1][1] * (500. + position.y * 700.) / max(-v.z, 1.), 1., 7.); }',
    fragmentShader: 'varying float o; void main(){ if (o < .02) discard; gl_FragColor = vec4(.72, .95, .9, o * .42); }' }));
  m.frustumCulled = false; m.visible = false; return m;
}
export class Wobble { // copies the finished frame and draws it back bent, a little cooler and darker at the edges
  constructor() { this.cam = new T.Camera(); this.u = { frame: { value: null }, time: SEA.time, plunge: { value: 0 } }; const q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D frame; uniform float time; uniform float plunge; varying vec2 v; void main(){ vec2 e = min(v, 1. - v), k = smoothstep(0., .06, e); vec2 p = v + vec2(sin(v.y * 13. + time * 1.7), cos(v.x * 11. + time * 1.4)) * (.0035 + plunge * .02) * k; vec3 c = texture2D(frame, p).rgb; float r = length(v - .5); c *= vec3(.9, 1., 1.02) * (1. - smoothstep(.35, .85, r) * .5); gl_FragColor = vec4(c + plunge * vec3(.12, .3, .3), 1.); }' })); q.frustumCulled = false; this.scene = new T.Scene(); this.scene.add(q); }
  draw(r) { const s = r.getDrawingBufferSize(new T.Vector2()), t = this.u.frame.value; if (!t || t.image.width !== s.x || t.image.height !== s.y) { t?.dispose(); const f = this.u.frame.value = new T.FramebufferTexture(s.x, s.y); f.minFilter = f.magFilter = T.LinearFilter; } r.copyFramebufferToTexture(this.u.frame.value); r.render(this.scene, this.cam); }
}
