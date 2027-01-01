// Where am I going to land? Runs the game's own movement ahead on a copy of the diver, so it cannot disagree with the real thing.
import { SURGE, MOVE, clamp } from './game.js';
const LEAD = .05, inside = (p, b) => p.p[0] > b.lo[0] - 16 && p.p[0] < b.hi[0] + 16 && p.p[1] > b.lo[1] - 16 && p.p[1] < b.hi[1] + 16 && p.p[2] > b.lo[2] - 36 && p.p[2] < b.hi[2] + 36;
// left: seconds until the held conc bursts, or null. On the ground it assumes a jump at the right moment. Returns { at, miss, in }, or null when there is no flight to show.
export function foresee(game, p, left = null, dt = 1 / 30, most = 7) {
  if (!p.alive || p.water || left === null && p.ground) return null; const g = Object.create(game); g.emit = g.hurt = () => {};
  const q = { ...p, p: p.p.slice(), v: p.v.slice(), held: { ...p.held, jump: false }, cmd: { f: p.cmd.f, s: 0, duck: p.cmd.duck } }; const W = game.world;
  for (let t = 0; t < most; t += dt) {
    q.cmd.jump = left !== null && q.ground && left <= Math.max(LEAD, dt); q.now = game.time + t; g.move(q, dt);
    if (left !== null && (left -= dt) <= 0) { left = null; q.v = [q.v[0] * SURGE.side, q.v[1] * SURGE.side, q.v[2] * SURGE.up].map(x => clamp(x, -MOVE.max, MOVE.max)); q.ground = false; continue; }
    const pad = W.teleports.find(b => inside(q, b)); if (pad) { const n = W.stageOf(pad.target); if (!n || q.v[2] < 60 || n > p.run.stage) return { at: q.p, miss: !!n && n <= p.run.stage, in: t }; }
    if (q.water || left === null && q.ground) return { at: q.p, miss: false, in: t }; if (q.p[2] < W.models[0].lo[2] - 400) return { at: q.p, miss: true, in: t };
  }
  return null;
}
