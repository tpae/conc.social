// The first dive: a short lesson inside the real game, with the real limits. Each step waits for you to do it.
const cap = (k, t = k) => `<kbd data-k="${k}">${t}</kbd>`;
const key = (k, t = k) => `<kbd class="pad" data-k="${k}">${t}</kbd>`, touch = () => document.body.classList.contains('touch');
const STEPS = [ // say: with a keyboard and mouse. tap: with fingers.
  { say: `Look around with the mouse, and move with ${cap('KeyW', 'W')} ${cap('KeyA', 'A')} ${cap('KeyS', 'S')} ${cap('KeyD', 'D')}`, tap: 'Move with your left thumb. Drag on the right to look', tip: 'Take your time. Your clock has not started.', done: c => c.walked > 260 },
  { say: `Jump with ${cap('Space')}`, tap: `Tap ${key('jump', 'Jump')}`, done: c => c.jumps > 0 },
  { say: `Hold ${cap('KeyF', 'F')} to ready a conc, and keep holding. It bursts when the ring runs out`, tap: `Tap ${key('conc', 'Conc')} once to ready a conc. It bursts when the ring runs out`, done: c => c.held > 1.2 },
  { say: `Now launch yourself: run forward holding ${cap('KeyF', 'F')}, and press ${cap('Space')} as the ring enters the orange part`, tap: `Tap ${key('conc', 'Conc')}, run forward, and tap ${key('jump', 'Jump')} when the ring turns orange`, easy: `Tap ${key('conc', 'Conc')} and run forward. The game jumps for you just before it bursts`, launch: true, tip: 'A conc multiplies the speed you already have. That is why you jump first.', done: c => c.launched },
  { say: `Crouch with ${cap('ControlLeft', 'Ctrl')} for low gaps. ${cap('KeyC', 'C')} works too`, tap: `Tap ${key('duck', 'Crouch')} for low gaps, and again to stand up`, done: c => c.ducked > .3 },
  { say: 'That is all you need. Follow the marker to stage 2', tip: 'Three concs is the most you can carry. Bags on the floor give you more.', done: c => c.t > 6 },
];
export class Coach {
  constructor(el, helps, end) { Object.assign(this, { el, helps, end, on: false }); el.onclick = e => { if (e.target.closest('button')) this.stop(false); }; }
  start() { Object.assign(this, { on: true, i: 0, walked: 0, jumps: 0, held: 0, launched: false, ducked: 0, t: 0, good: 0, note: '' }); this.draw(); this.el.hidden = false; }
  stop(finished) { if (!this.on) return; this.on = false; this.el.hidden = true; this.end(finished); }
  draw() { const s = STEPS[this.i]; this.el.innerHTML = `<p>${touch() && (this.helps() && s.easy || s.tap) || s.say}</p><small>${this.note || (touch() && s.launch ? '' : s.tip) || ''}</small><div class="steps">${STEPS.map((_, i) => `<i class="${i < this.i ? 'did' : i === this.i ? 'now' : ''}"></i>`).join('')}${touch() ? '<button type="button">Skip</button>' : `<span>${cap('KeyX', 'X')} skips</span>`}</div>`; }
  update(dt, me, keys, pads) {
    if (!this.on) return; if (me.run.stage > 1) return this.stop(true);
    this.t += dt; this.walked += Math.hypot(me.v[0], me.v[1]) * dt; this.held = me.prime?.kind === 'surge' ? this.held + dt : 0; this.ducked = me.duck ? this.ducked + dt : 0;
    for (const k of this.el.querySelectorAll('kbd')) k.classList.toggle('down', !!(keys[k.dataset.k] || pads.down[k.dataset.k] || k.dataset.k === 'conc' && pads.conc));
    if (this.good) { this.good -= dt; if (this.good <= 0) { this.good = 0; this.note = ''; this.t = this.walked = this.jumps = 0; if (++this.i >= STEPS.length) return this.stop(true); this.draw(); } return; }
    if (this.i === 3 && !me.surge && !me.prime && !this.note.startsWith('Out')) { this.note = 'Out of concs. Walk over a bag on the floor to get more.'; this.draw(); } else if (me.surge && this.note.startsWith('Out')) { this.note = ''; this.draw(); }
    if (STEPS[this.i].done(this)) { this.good = .7; this.el.querySelector('.now')?.classList.add('did'); }
  }
  jump() { this.jumps++; }
  // My held conc just burst: `up` is the climb it gave me.
  burst(up, ground) { if (!this.on || this.i < 2) return; if (up > 450) { this.launched = true; this.note = 'Launched!'; } else this.note = ground ? touch() && this.helps() ? 'You were not on your feet. Run on flat ground with a conc held.' : 'No jump, so nowhere to go. Jump just before it bursts.' : up > 180 ? 'Close. Jump a little later, right as the ring runs out.' : 'You had stopped rising. Jump in the last moment before it bursts.'; this.draw(); }
}
