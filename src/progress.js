// The climb, drawn as a small map: every stage from the bottom up, with everyone in the world at the point they have reached.
import { DYES, METALS, css } from './dress.js';
const FONT = '800 15px "Sofia Sans Condensed","Arial Narrow",sans-serif', SEA = '#3fe0cb', SAND = '#ffc928', INK = '#fff4dc';
export class Progress {
  constructor(canvas, world) {
    Object.assign(this, { canvas, c: canvas.getContext('2d'), at: new Map(), last: 0 }); this.stops = Object.keys(world.stages).map(Number).sort((a, b) => a - b); this.points = [...this.stops.map(n => world.stages[n].p), world.exit]; this.points[0] = world.spawns[0][0]; // the first marker is on the way out of the start
  }
  // How far someone is, in stops. Between two stages it is how much nearer the next one they are in a straight line, so it is a guide, not a measurement.
  of(p) {
    const i = Math.max(0, this.stops.findLastIndex(n => n <= p.stage)), a = this.points[i], b = this.points[i + 1], d = (q, r) => Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2]);
    return i + (p.here ? Math.min(.88, Math.max(0, 1 - d(p.here, b) / d(a, b))) : 0);
  }
  draw(people, now) {
    if (now - this.last < 66) return; const dt = Math.min(.5, (now - this.last) / 1000); this.last = now; const { canvas: el, c } = this, W = el.clientWidth, H = el.clientHeight, k = Math.min(2, devicePixelRatio || 1); if (!W || !H) return;
    if (el.width !== Math.round(W * k) || el.height !== Math.round(H * k)) { el.width = Math.round(W * k); el.height = Math.round(H * k); } c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
    const n = this.stops.length, X = 54, top = 16, step = (H - top - 18) / n, y = v => H - 18 - v * step, mine = people.find(p => p.me); c.font = FONT; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const word = (s, x, yy, color, align = 'left') => { c.textAlign = align; c.lineWidth = 4.5; c.strokeStyle = '#15161c'; c.strokeText(s, x, yy); c.fillStyle = color; c.fillText(s, x, yy); };
    for (const p of people) { const goal = this.of(p), was = this.at.get(p.id); this.at.set(p.id, was === undefined || goal < was - 1 ? goal : was + (goal - was) * Math.min(1, dt * 5)); } const ids = new Set(people.map(p => p.id)); for (const id of this.at.keys()) if (!ids.has(id)) this.at.delete(id);
    const me = this.at.get(mine.id); c.lineCap = 'round'; for (const [color, w, to] of [['#15161c', 11, n], ['#fff4dc80', 5, n], [SEA, 5, me]]) { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(X, y(0)); c.lineTo(X, y(to)); c.stroke(); }
    for (let i = 0; i <= n; i++) { const did = i <= me; c.beginPath(); c.arc(X, y(i), 6, 0, 7); c.fillStyle = did ? SEA : '#17313a'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = did ? '#15161c' : INK; c.stroke(); word(i === n ? 'Exit' : this.stops[i], X - 28, y(i), i === n ? SAND : did ? SEA : INK, 'right'); }
    // Others stand to the right of the line. Whoever shares a spot moves along; past the edge they are counted.
    const slots = [], extra = new Map(), others = people.filter(p => !p.me).map(p => [H - 18 - Math.round(this.at.get(p.id) * step / 16) * 16, p]).sort((a, b) => a[0] - b[0] || String(a[1].id).localeCompare(String(b[1].id))), room = Math.floor((W - X - 44) / 15), put = [];
    for (const [yy, p] of others) { let s = 0; while (s < room && slots[s] !== undefined && yy - slots[s] < 16) s++; if (s >= room) { const q = yy; extra.set(q, (extra.get(q) || 0) + 1); continue; } slots[s] = yy; put.push([X + 18 + s * 15, yy, p, s]); }
    for (const [x, yy, p, s] of put) { this.head(x, yy, 6.5, p); if (!s && !put.some(q => q[2] !== p && q[1] === yy) && x + 14 + c.measureText(p.name).width < W) word(p.name, x + 12, yy, INK); } for (const [q, m] of extra) word('+' + m, W - 2, q, SAND, 'right');
    this.head(X - 13, y(me), 8.5, mine, true);
  }
  head(x, y, r, p, me) { const c = this.c, [suit, , metal] = p.look; c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = css(DYES[suit][1]); c.fill(); c.lineWidth = me ? 3 : 2; c.strokeStyle = me ? '#fff4dc' : '#15161c'; c.stroke(); c.beginPath(); c.arc(x, y, r * .45, 0, 7); c.fillStyle = '#10262e'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = css(METALS[metal][1]); c.stroke(); }
}
