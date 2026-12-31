// Every sound is synthesised here; there are no audio files.
let ac, out, noise; export const audio = { volume: .6 };
export function wake() {
  if (!ac) { try { ac = new AudioContext(); } catch { return; } out = ac.createGain(); const c = ac.createDynamicsCompressor(); out.connect(c).connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  out.gain.value = audio.volume; ac.resume();
}
function env(g, v, t, len) { g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + len); }
function hiss(v, len, f0, f1, pan, type = 'lowpass', q = 1, dly = 0) { const t = ac.currentTime + dly, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); env(g, v, t, len); p.pan.value = pan; s.connect(f).connect(g).connect(p).connect(out); s.start(t, Math.random() * .5, len); }
function tone(v, len, f0, f1, pan = 0, type = 'sine', dly = 0) { const t = ac.currentTime + dly, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); env(g, v, t, len); p.pan.value = pan; o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + len); }
// at/ear: world positions; yaw: where the listener faces
export function sound(name, at, ear, yaw, arg, soft = 1) {
  if (!ac || ac.state !== 'running') return; let v = 1, p = 0;
  if (at && ear) { const x = at[0] - ear[0], y = at[1] - ear[1], d = Math.hypot(x, y, at[2] - ear[2]); if (d > 3000) return; v = 1 / (1 + (d / 420) ** 1.6); if (d > 30) p = (x * Math.sin(yaw) - y * Math.cos(yaw)) / d * .8; }
  v *= soft; if (v < .02) return;
  ({
    rattler: () => { hiss(.35 * v, .08, 5200, 700, p); tone(.25 * v, .06, 320, 90, p, 'square'); },
    rivet: () => { tone(.3 * v, .07, 900, 180, p, 'sawtooth'); hiss(.2 * v, .05, 7000, 3000, p, 'highpass'); },
    lobber: () => { tone(.7 * v, .22, 190, 45, p); hiss(.3 * v, .16, 1400, 200, p); },
    coil: () => { tone(.5 * v, .45, 1900, 70, p, 'sawtooth'); hiss(.4 * v, .3, 8000, 400, p); },
    scatter: () => { hiss(.75 * v, .24, 3800, 160, p); tone(.6 * v, .15, 150, 45, p); hiss(.18 * v, .05, 3000, 2000, p, 'bandpass', 4, .32); },
    blast: () => { hiss(1.1 * v, .9, 1500, 50, p); tone(.9 * v, .5, 95, 26, p); },
    surge: () => { tone(.7 * v, .6, 70, 620, p, 'triangle'); hiss(.6 * v, .5, 300, 6000, p, 'bandpass', .8); },
    prime: () => tone(.14 * v, .05, 950, 900, p, 'square'), tick: () => tone(.14 * v, .05, arg ? 1500 : 950, 900, 0, 'square'),
    charge: () => tone(.13 * v, 1.3, 180, 1500, p, 'triangle'), reload: () => { hiss(.2 * v, .05, 2500, 1500, p, 'bandpass', 5); hiss(.22 * v, .06, 1800, 1200, p, 'bandpass', 5, .5); hiss(.26 * v, .05, 3200, 1800, p, 'bandpass', 5, 1); },
    step: () => hiss(.12 * v, .07, 700, 180, p), jump: () => hiss(.12 * v, .1, 500, 1200, p), land: () => hiss(.28 * v, .13, 500, 90, p), throw: () => hiss(.15 * v, .16, 900, 2600, p, 'bandpass', 2), bounce: () => tone(.16 * v, .05, 640, 430, p, 'triangle'),
    impact: () => hiss(.1 * v, .05, 3500, 1300, p, 'bandpass', 3), hit: () => tone(arg ? .3 : .17, .07, arg ? 1700 : 1150, arg ? 1200 : 800, 0, 'square'), hurt: () => { tone(.35, .14, 210, 85, p, 'sawtooth'); }, down: () => tone(.4, .8, 280, 45, 0, 'sawtooth'),
    supply: () => { tone(.2 * v, .09, 520, 540, p, 'triangle'); tone(.2 * v, .12, 780, 800, p, 'triangle', .08); }, swap: () => hiss(.14 * v, .05, 2600, 1500, p, 'bandpass', 4), warp: () => tone(.25 * v, .35, 900, 120, p, 'sine'),
    good: () => [392, 523, 659, 880].forEach((f, i) => tone(.2, .28, f, f * 1.01, 0, 'triangle', i * .1)), bad: () => [440, 370, 277].forEach((f, i) => tone(.2, .3, f, f * .98, 0, 'triangle', i * .14)), alert: () => [660, 495, 660].forEach((f, i) => tone(.15, .14, f, f, 0, 'square', i * .16)),
  })[name]?.();
}
