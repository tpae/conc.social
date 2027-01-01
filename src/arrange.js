// Buttons where your thumbs want them: drag to move, one slider for the size. Kept apart for upright and sideways, as offsets from the usual places.
const KEYS = { '[data-t=jump]:not(.two)': 'jump', '.two': 'two', '[data-t=conc]': 'conc', '[data-t=duck]': 'duck', '[data-t=fire]': 'fire', '[data-t=swap]': 'swap', '[data-t=can]': 'can', '[data-t=retry]': 'retry' };
export class Arrange {
  constructor(el, bar, saved, done) { // saved: { size, wide: { jump: [x, y] }, tall: {} }
    Object.assign(this, { el, bar, on: false, done, held: new Map(), at: saved && typeof saved === 'object' ? saved : {} }); this.list = Object.entries(KEYS).map(([q, k]) => [k, el.querySelector('button' + q)]);
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) el.addEventListener(t, e => { if (this.on) { e.stopImmediatePropagation(); e.preventDefault(); this[t === 'pointerdown' ? 'grab' : t === 'pointermove' ? 'drag' : 'drop'](e); } }, true);
    bar.querySelector('input').oninput = e => { this.at.size = +e.target.value; this.apply(); }; const [reset, ok] = bar.querySelectorAll('button'); reset.onclick = () => { this.at = {}; bar.querySelector('input').value = 1; this.apply(); }; ok.onclick = () => this.stop(); addEventListener('resize', () => this.apply());
  }
  get mode() { return innerWidth > innerHeight ? 'wide' : 'tall'; }
  get size() { const s = this.at.size; return typeof s === 'number' && s >= .7 && s <= 1.5 ? s : 1; }
  // Puts every button in its place, never off the screen.
  apply() {
    for (const [k, b] of this.list) { const o = this.at[this.mode]?.[k], [x, y] = Array.isArray(o) && o.every(Number.isFinite) ? o : [0, 0]; b.style.scale = this.size; b.style.translate = `${x}px ${y}px`; const r = b.getBoundingClientRect(); if (!r.width) continue;
      const fix = (a, z, max) => a < 4 ? 4 - a : z > max - 4 ? max - 4 - z : 0, dx = fix(r.left, r.right, innerWidth), dy = fix(r.top, r.bottom, innerHeight); if (dx || dy) b.style.translate = `${x + dx}px ${y + dy}px`; }
  }
  start() { this.on = true; this.held.clear(); this.el.hidden = this.bar.hidden = false; this.bar.querySelector('input').value = this.size; document.body.classList.add('arrange'); this.apply(); }
  stop() { if (!this.on) return; this.on = false; this.held.clear(); this.el.hidden = this.bar.hidden = true; document.body.classList.remove('arrange'); this.done(this.at); }
  grab(e) { const b = e.target.closest('button'), i = this.list.find(x => x[1] === b); if (!i) return; const o = b.style.translate.split(' ').map(parseFloat); this.held.set(e.pointerId, { k: i[0], x: e.clientX - (o[0] || 0), y: e.clientY - (o[1] || 0) }); try { this.el.setPointerCapture(e.pointerId); } catch {} }
  drag(e) { const h = this.held.get(e.pointerId); if (!h) return; (this.at[this.mode] ??= {})[h.k] = [Math.round(e.clientX - h.x), Math.round(e.clientY - h.y)]; this.apply(); }
  drop(e) { const h = this.held.get(e.pointerId); if (!h) return; this.held.delete(e.pointerId); const b = this.list.find(x => x[0] === h.k)[1]; if (this.at[this.mode]?.[h.k]) this.at[this.mode][h.k] = b.style.translate.split(' ').map(parseFloat).concat(0).slice(0, 2); } // remember where it really ended up
}
