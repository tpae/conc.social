// What travels between divers: who they are (JSON, rarely) and where they are (packed, many times a second).
// Nothing here can affect another player's game: a receiver only draws what it hears.
import { CONCERS } from './game.js'; import { readLook } from './dress.js';
export const RATE = 15, POSE = 29; // poses sent per second, bytes in one
const lim = (x, a, b) => typeof x === 'number' && Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : 0, TURN = Math.PI * 2;
export const cleanName = s => [...String(s ?? '').normalize('NFKC').replace(/[\p{C}\p{M}\s]+/gu, ' ').trim()].slice(0, 16).join('').trim();
// { t: sender's clock in ms, p, v, yaw, pitch, up: standing in the world, duck, ground, away: menu open, prime: holding a conc, n: concs burst so far, at: where the last one burst }
export function packPose(s) {
  const d = new DataView(new ArrayBuffer(POSE)), i16 = (o, x) => d.setInt16(o, Math.round(lim(x, -32767, 32767))); d.setUint16(0, Math.floor(s.t) & 65535);
  s.p.forEach((x, i) => i16(2 + i * 2, x * 4)); s.v.forEach((x, i) => i16(8 + i * 2, x)); d.setUint16(14, Math.round(((s.yaw % TURN + TURN) % TURN) / TURN * 65535)); i16(16, s.pitch * 10000);
  d.setUint8(18, (s.up ? 1 : 0) | (s.duck ? 2 : 0) | (s.ground ? 4 : 0) | (s.away ? 8 : 0) | (s.prime ? 16 : 0)); d.setUint8(19, s.n & 255); s.at.forEach((x, i) => i16(20 + i * 2, x * 4)); return new Uint8Array(d.buffer);
}
export function readPose(b) {
  if (!b || b.byteLength < POSE) return null; const d = new DataView(b.buffer, b.byteOffset, POSE), three = (o, k) => [0, 2, 4].map(i => d.getInt16(o + i) / k), f = d.getUint8(18);
  return { t: d.getUint16(0), p: three(2, 4), v: three(8, 1), yaw: d.getUint16(14) / 65535 * TURN, pitch: lim(d.getInt16(16) / 10000, -1.54, 1.54), up: !!(f & 1), duck: !!(f & 2), ground: !!(f & 4), away: !!(f & 8), prime: !!(f & 16), n: d.getUint8(19), at: three(20, 4) };
}
export const text = b => btoa(String.fromCharCode(...b)), bytes = s => { try { return typeof s === 'string' && s.length < 80 ? Uint8Array.from(atob(s), c => c.charCodeAt(0)) : null; } catch { return null; } };
// Who someone is, as a list: [name, class, stage, best time or 0, finishes, look]
export function readWho(a) {
  if (!Array.isArray(a)) a = []; return [cleanName(a[0]) || 'Diver', CONCERS.includes(a[1]) ? a[1] : 'skimmer', lim(a[2], 1, 99) | 0 || 1, Math.round(lim(a[3], 0, 86400) * 100) / 100, lim(a[4], 0, 1e6) | 0, readLook(a[5])];
}
