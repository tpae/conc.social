// Help for thumbs, on touch screens only. It presses the same buttons a player could, so the game's rules and physics do not change.
// Launch: jumps for you just before a held conc bursts. Steering: when you turn in the air, pushes sideways into the turn.
const LEAD = .05, HURRY = 150; // seconds left on the fuse when it jumps, and how fast you must fly before it steers
export class Assist {
  constructor() { this.yaw = null; this.rate = 0; this.rest = false; }
  // Call after the player's own command is read. Returns true when it changed something.
  guide(p, left, dt, { launch, steer }, climbing = false) { // left: seconds until the held conc bursts, or null
    const c = p.cmd, by = this.yaw === null ? 0 : Math.atan2(Math.sin(p.yaw - this.yaw), Math.cos(p.yaw - this.yaw)); this.yaw = p.yaw;
    if (Math.abs(by) > .8) this.rate = 0; /* a respawn, not a thumb */ else if (dt > 0) this.rate += (by / dt - this.rate) * (1 - Math.exp(-dt / .08)); let did = false; if (!p.alive || p.water || climbing) return did;
    const near = launch && left !== null && left > 0 && left < .2 && p.ground && !c.duck; this.rest = near && c.jump && (this.rest || p.held.jump); // a thumb resting on Jump
    if (this.rest) { c.jump = false; did = true; } // let go for it first, so it can jump again at the right moment
    if (near && left <= Math.max(LEAD, dt) /* or before this frame is over, on a slow phone */ && !c.jump && !p.held.jump) { c.jump = true; did = true; }
    if (steer && !p.ground && Math.abs(this.rate) > .25 && Math.hypot(p.v[0], p.v[1]) > HURRY) {
      const s = this.rate > 0 ? -1 : 1; if (c.f > -.5 && c.s * s > -.5 && (c.s !== s || c.f)) { c.s = s; c.f = 0; did = true; } // pulling back, or steering the other way, is yours to decide
    }
    return did;
  }
}
