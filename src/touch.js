// Playing with fingers. Everything here ends up in the same commands as the keyboard and mouse, so the game itself plays by the same rules.
// Left side: a stick wherever the thumb lands. Right side: drag to look, also when the drag starts on a button.
const REACH = 52, DEAD = 10;
export class Touch {
  constructor(el, on) { // on: { look(dx, dy), conc(), act(name) }
    Object.assign(this, { el, on, held: new Map(), late: new Set(), down: {}, f: 0, s: 0, conc: false, was: false, since: 0 }); this.stick = el.querySelector('.stick'); this.knob = this.stick.firstElementChild;
    el.addEventListener('pointerdown', e => this.start(e)); el.addEventListener('pointermove', e => this.move(e)); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => this.end(e));
    for (const t of ['touchstart', 'touchend', 'contextmenu', 'gesturestart']) el.addEventListener(t, e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // no zooming, no long-press menu, no made-up mouse events
  }
  start(e) {
    const b = e.target.closest('button'), name = b?.dataset.t; if (name === 'pause' || name === 'swap') return this.on.act(name); const side = !b && e.clientX < innerWidth * .45 ? 'move' : 'look'; if (side === 'move' && [...this.held.values()].some(h => h.side === 'move')) return;
    try { this.el.setPointerCapture(e.pointerId); } catch {} this.held.set(e.pointerId, { side, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, b, name });
    if (side === 'move') { this.stick.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; this.stick.classList.add('on'); this.knob.style.transform = ''; }
    if (!b) return; if (name === 'conc') { this.conc = !this.conc; this.was = false; this.since = 0; if (this.conc) this.on.conc(); } else if (name === 'duck') this.down.duck = !this.down.duck; else { this.down[name] = true; this.late.delete(name); b.classList.add('down'); } this.show();
  }
  move(e) {
    const h = this.held.get(e.pointerId); if (!h) return; if (h.side === 'look') { this.on.look(e.clientX - h.x, e.clientY - h.y); h.x = e.clientX; h.y = e.clientY; return; }
    let x = e.clientX - h.ox, y = e.clientY - h.oy; const l = Math.hypot(x, y); if (l > REACH) { h.ox += x * (1 - REACH / l); h.oy += y * (1 - REACH / l); x *= REACH / l; y *= REACH / l; this.stick.style.transform = `translate(${h.ox}px,${h.oy}px)`; } // the stick follows a thumb that wanders off
    this.knob.style.transform = `translate(${x}px,${y}px)`; this.f = l > DEAD ? -y / REACH : 0; this.s = l > DEAD ? x / REACH : 0;
  }
  end(e) { const h = this.held.get(e.pointerId); if (!h) return; this.held.delete(e.pointerId); if (h.side === 'move') { this.f = this.s = 0; this.stick.classList.remove('on'); } else if (h.b && h.name !== 'conc' && h.name !== 'duck') { this.late.add(h.name); h.b.classList.remove('down'); } } // let go after the next frame, so even the quickest tap counts
  clear() { this.held.clear(); this.late.clear(); this.down = {}; this.f = this.s = 0; this.conc = false; this.stick.classList.remove('on'); for (const b of this.el.querySelectorAll('.down')) b.classList.remove('down'); this.show(); }
  show() { for (const [n, v] of [['conc', this.conc], ['duck', this.down.duck]]) this.el.querySelector(`[data-t=${n}]`).classList.toggle('lit', !!v); }
  // Once a frame, after the command was read. A tapped conc stays held until it bursts, or until a second tap throws it.
  after(dt, me) { for (const n of this.late) this.down[n] = false; this.late.clear(); if (!this.conc) return; const has = me.prime?.kind === 'surge'; this.since += dt; if (has) this.was = true; else if (this.was || this.since > .6 || !me.alive) { this.conc = false; this.show(); } }
}
