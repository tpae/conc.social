// The finishers board, server side: who made it to the end, and their best time. Also how the server checks a run.
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// Where the stages of snwconc_r start, its exit portal, and where that portal drops you. test/board.mjs compares these with the map.
export const COURSE = { 1: [1344, -640, -2524], 2: [1920, -2624, -1948], 3: [2464, -2520, -1068], 4: [1968, -1600, -988], 5: [1312, -864, -732], 7: [847, -547, -796], 8: [952, 200, -572], 9: [-159, 512, -540] }, EXIT = [192, 2240, 3808], END = [2080, -1824, -1820];
const ORDER = Object.keys(COURSE).map(Number), SPEED = 1300, BURST = 4000, HOME = 1000; // how far a diver may travel: units a second over time, and in one go; and how far from stage 1 a run may start
// Follows one diver's reported positions from the start to the exit. The server's clock counts, not the player's.
export class Run {
  constructor() { this.from = null; this.at = null; this.seen = 0; this.room = BURST; }
  pose(p, now) {
    if (this.at) {
      this.room = Math.min(BURST, this.room + (now - this.seen) / 1000 * SPEED); const d = gap(p, this.at), i = ORDER.indexOf(this.stage);
      const back = this.from !== null && ORDER.slice(0, i + 1).some(n => gap(p, COURSE[n]) < (n === 1 ? HOME : 500)), out = this.out && gap(p, END) < 500; // reset pads, going down and the exit portal all move you at once
      if (d > this.room && !back && !out) this.odd = true; else if (!back && !out) this.room -= d;
    }
    this.at = p; this.seen = now; if (this.from === null) return; const next = ORDER[ORDER.indexOf(this.stage) + 1]; if (next && gap(p, COURSE[next]) < 450) this.stage = next; if (!next && gap(p, EXIT) < 1200) this.out = true;
  }
  go(now) { this.from = this.at && gap(this.at, COURSE[1]) < HOME ? now : null; this.stage = 1; this.out = this.odd = false; this.room = BURST; }
  // The time that counts, or null when the run does not check out.
  done(said, now) { const t = (now - this.from) / 1000, ok = this.from !== null && this.out && !this.odd; this.from = null; return !ok || !(said > 0) ? null : Math.round((t - said > 1 ? t : Math.min(said, t + 1)) * 100) / 100; }
}
// One row per player, kept for good. sql(query, ...values) returns rows, so the same code runs on Node and on Cloudflare.
export class Board {
  constructor(sql) { this.sql = sql; sql('CREATE TABLE IF NOT EXISTS finishers (key TEXT PRIMARY KEY, name TEXT, cls TEXT, look TEXT, time REAL, at INTEGER, runs INTEGER, help INTEGER DEFAULT 0)');
    try { sql('SELECT help FROM finishers LIMIT 1'); } catch { sql('ALTER TABLE finishers ADD COLUMN help INTEGER DEFAULT 0'); } // boards from before touch assists
    sql('CREATE INDEX IF NOT EXISTS fastest ON finishers (time, at)'); }
  add({ key, name, cls, look, time, help = false }, now = Date.now()) {
    const old = this.sql('SELECT time FROM finishers WHERE key = ?', key)[0], best = !old || time < old.time;
    if (!old) this.sql('INSERT INTO finishers (key, name, cls, look, time, at, runs, help) VALUES (?, ?, ?, ?, ?, ?, 1, ?)', key, name, cls, JSON.stringify(look), time, now, help ? 1 : 0);
    else { this.sql('UPDATE finishers SET name = ?, look = ?, runs = runs + 1 WHERE key = ?', name, JSON.stringify(look), key); if (best) this.sql('UPDATE finishers SET time = ?, cls = ?, at = ?, help = ? WHERE key = ?', time, cls, now, help ? 1 : 0, key); }
    return { ...this.find(key), time, record: best };
  }
  find(key) { const r = this.sql('SELECT time, at, runs, help FROM finishers WHERE key = ?', key)[0]; return r ? { rank: 1 + this.sql('SELECT COUNT(*) AS n FROM finishers WHERE time < ? OR (time = ? AND at < ?)', r.time, r.time, r.at)[0].n, best: r.time, runs: r.runs, help: !!r.help, total: this.total() } : null; }
  total() { return this.sql('SELECT COUNT(*) AS n FROM finishers')[0].n; }
  top(n = 100) { return { total: this.total(), top: this.sql('SELECT name, cls, look, time, at, runs, help FROM finishers ORDER BY time, at LIMIT ?', n).map(r => ({ ...r, look: JSON.parse(r.look), help: !!r.help })) }; }
}
