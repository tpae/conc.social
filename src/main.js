import { BspWorld } from './bsp.js'; import { loadMap } from './map.js'; import { Game, CLASSES, CONCERS, FUSE, clamp } from './game.js'; import { Crowd, meet } from './crowd.js'; import { cleanName } from './wire.js'; import { DYES, METALS, HATS, EYES, CUTS, readLook, anyLook, css, tagColor } from './dress.js'; import { Progress } from './progress.js'; import { Touch, tilt } from './touch.js'; import { Assist } from './assist.js'; import { foresee } from './foresee.js'; import { Arrange } from './arrange.js'; import { Coach } from './coach.js'; import { View } from './view.js'; import { sound, wake, audio } from './audio.js';
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), pick = a => a[Math.random() * a.length | 0];
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('conc.' + k) ?? localStorage.getItem('surgeline.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('conc.' + k, JSON.stringify(v)); } catch {} } };
const callsign = () => `${pick(['Brisk', 'Salty', 'Copper', 'Lucky', 'Rusty', 'Quiet', 'Loopy', 'Frosty', 'Dizzy', 'Swift', 'Brassy', 'Mossy'])} ${pick(['Otter', 'Limpet', 'Heron', 'Puffin', 'Marlin', 'Urchin', 'Walrus', 'Gannet', 'Turbot', 'Narwhal', 'Cuttle', 'Tern'])}`;
const opt = { look: 'ink', cls: 'skimmer', name: '', autohop: '0', sens: 1.2, fov: 95, vol: .6, launch: '1', steer: '1', tsens: 1, tilt: '0', guns: '0', mark: '1', buzz: '1', pads: null, ...store.get('options', {}) }; opt.look = 'ink'; // one look for everyone; what older versions saved is ignored
if (!CONCERS.includes(opt.cls)) opt.cls = 'skimmer'; opt.name = cleanName(opt.name); if (!opt.name || opt.name === 'You') opt.name = callsign();
opt.wear = Array.isArray(opt.wear) ? readLook(opt.wear) : anyLook(); const save = () => store.set('options', opt), crowd = new Crowd(); crowd.key = store.get('key'); if (!/^[0-9a-f]{32}$/.test(crowd.key)) store.set('key', crowd.key = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('')); // tells the finishers board it is you again; never shown to anyone
let map = null, world = null, game = null, me = null, live = false, dived = false, view, keys = {}, mouse = {}, slot = 0, last = 0, hurtT = 0, msgT = 0, eyeZ = 0, ducked = false, ease = 0, orbit = null, ticked = 0;
try { view = new View($('c')); } catch { fail('This browser could not start WebGL, which the game needs.'); }
function fail(t) { $('err').textContent = t; $('load').hidden = true; }

// ---- start-up: the world is behind the title from the first moment, and you are already in it ----
async function boot() {
  if (!view) return; try { world = new BspWorld(await loadMap(), { course: true }); } catch { return fail('The game could not start. Reload the page to try again.'); }
  game = new Game(world, { course: true, social: true, bots: 0, name: opt.name, cls: opt.cls }); me = game.me; me.look = opt.wear; me.best = store.get('best.' + world.name); game.crowd = []; view.load(game); map = new Progress($('map'), world); hands(matchMedia('(hover: none) and (pointer: coarse)').matches); setTimeout(() => { if (!dived) { game.crowd = crowd.list; game.spawn(me); orbit = null; } }, 1200); apply(); classes(); crowd.tell(me); meet(crowd);
  $('load').hidden = true; $('ready').hidden = false; document.body.classList.add('in');
}

// ---- title and menu ----
// Dressing up: colours are swatches, the rest are steppers. The diver on the title screen changes as you click.
const RACK = [['Suit', DYES], ['Trim', DYES], ['Helmet', METALS], ['Hat', HATS], ['Eyes', EYES], ['Pattern', CUTS]];
function wardrobe() {
  $('wear').innerHTML = RACK.map(([n, list], i) => Array.isArray(list[0]) ? `<div class="dye" role="group" aria-label="${n}"><span>${n}</span><div>${list.map(([c, x], k) => `<button type="button" data-i="${i}" data-k="${k}" style="--d:${css(x)}" title="${c}" aria-label="${n}: ${c}" aria-pressed="${opt.wear[i] === k}"></button>`).join('')}</div></div>` : `<div class="step"><span>${n}</span><button type="button" data-i="${i}" data-by="-1" aria-label="Previous ${n.toLowerCase()}">‹</button><b>${list[opt.wear[i]]}</b><button type="button" data-i="${i}" data-by="1" aria-label="Next ${n.toLowerCase()}">›</button></div>`).join('');
}
function wear(look) { opt.wear = me.look = look; save(); wardrobe(); }
$('wear').onclick = e => { const b = e.target.closest('button'); if (!b || !me) return; const { i, k, by } = b.dataset, l = opt.wear.slice(), n = RACK[i][1].length; l[i] = by ? (l[i] + +by + n) % n : +k; wear(l); $('wear').querySelector(by ? `[data-i="${i}"][data-by="${by}"]` : `[data-i="${i}"][data-k="${k}"]`)?.focus(); }; $('mix').onclick = () => wear(anyLook()); wardrobe();
function classes() { $('classes').innerHTML = CONCERS.map(k => `<button type="button" data-v="${k}" aria-pressed="${opt.cls === k}"><b>${CLASSES[k].name}</b><span>${CLASSES[k].role}</span></button>`).join(''); }
$('classes').onclick = e => { const b = e.target.closest('button'); if (!b) return; opt.cls = b.dataset.v; save(); classes(); if (me.cls !== opt.cls) { me.next = opt.cls; game.retry(); } };
for (const k of ['autohop', 'sens', 'fov', 'vol', 'launch', 'steer', 'tsens', 'guns', 'mark', 'buzz']) { $(k).value = opt[k]; $(k).oninput = () => { opt[k] = $(k).value; save(); apply(); }; }
$('name').value = opt.name; $('name').oninput = () => { const n = cleanName($('name').value); if (n) { opt.name = me.name = n; save(); } }; $('name').onblur = () => { $('name').value = opt.name; }; $('name').onkeydown = e => { if (e.key === 'Enter') $('dive').click(); };
$('dice').onclick = () => { opt.name = me.name = $('name').value = callsign(); save(); };
function apply() { audio.volume = +opt.vol; document.body.classList.toggle('unarmed', opt.guns !== '1'); if (view) { view.fov = +opt.fov; if (view.look !== opt.look && view.scene) view.style(opt.look); else if (!view.scene) view.look = opt.look; } } apply();
// Turning the phone to look. iPhones ask first, and only after a tap.
let tilted = null; function tipped(e) { const t = e.timeStamp, dt = tilted === null ? 0 : (t - tilted) / 1000; tilted = t; if (!live || !fingers || !me?.alive) return; const [x, y] = tilt(e.rotationRate, screen.orientation?.angle ?? window.orientation ?? 0, dt); me.yaw += x * 1.6 * opt.tsens; me.pitch = clamp(me.pitch + y * 1.6 * opt.tsens, -1.54, 1.54); }
async function lean(on) { removeEventListener('devicemotion', tipped); tilted = null; let ok = on; if (on) try { const ask = window.DeviceMotionEvent?.requestPermission; if (!window.DeviceMotionEvent || ask && await ask.call(DeviceMotionEvent) !== 'granted') ok = false; } catch { ok = false; } if (ok) addEventListener('devicemotion', tipped); $('tilt').setAttribute('aria-pressed', ok); $('tilt').textContent = on && !ok ? 'Tilt is not allowed on this device' : `Tilt the phone to look: ${ok ? 'on' : 'off'}`; return ok; }
$('tilt').onclick = async () => { const ok = await lean($('tilt').getAttribute('aria-pressed') !== 'true'); opt.tilt = ok ? '1' : '0'; save(); };
// Fingers or mouse: whatever was used last decides which controls are shown.
let fingers = null; function hands(f) { if (f === fingers) return; fingers = f; document.body.classList.toggle('touch', f); if (view) { view.touch = f; view.resize(); } if (coach.on) coach.draw(); }
addEventListener('pointerdown', e => { if (e.pointerType !== 'pen') hands(e.pointerType === 'touch'); }, true);
const buzz = ms => { if (fingers && live && opt.buzz === '1') try { navigator.vibrate?.(ms); } catch {} }; if (!navigator.vibrate) $('buzz').closest('label').hidden = true; // iPhones have no vibration for web pages
const arrange = new Arrange($('pads'), $('bar2'), opt.pads, at => { opt.pads = at; save(); $('menu').hidden = false; }); $('move').onclick = () => { $('menu').hidden = true; arrange.start(); };
const pads = new Touch($('pads'), { look: (x, y) => { if (!live) return; const k = .005 * opt.tsens; me.yaw -= x * k; me.pitch = clamp(me.pitch - y * k, -1.54, 1.54); }, conc: () => { if (!me.surge && !me.prime && me.alive) say('No concs left', 'Walk over a bag to get more.', 1.5); }, act: n => { if (n === 'pause') pause(); else if (n === 'retry') { pads.clear(); buzz(15); game.retry(); } else slot = 1 - slot; } });
$('here').onclick = () => { keys.Tab = !keys.Tab; }; $('board').onclick = () => { keys.Tab = false; }; $('back').onclick = () => { $('dive').click(); game.retry(); };
async function wide() { try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch {} } // where the phone allows it
$('dive').onclick = () => { wake(); if (opt.tilt === '1' && $('tilt').getAttribute('aria-pressed') !== 'true') lean(true); const first = !dived; dived = true; resume(); if (first) { restart(); if (!store.get('taught')) coach.start(); else say('Go!', 'Conc from stage to stage and reach the exit.'); } };
$('over').onclick = () => { restart(); $('dive').click(); }; $('teach').onclick = () => { $('dive').click(); restart(); coach.start(); };
const restart = () => { me.run = { stage: 1, start: null, done: null }; game.spawn(me); };
var coach = new Coach($('coach'), () => opt.launch === '1', done => { store.set('taught', true); me.run.start = null; say(done ? 'Off you go' : 'Go!', 'Your clock starts now. Reach the exit portal.'); });
function resume() { live = true; keys = {}; mouse = {}; pads.clear(); $('pads').hidden = !fingers; arrange.apply(); if (fingers) wide(); document.body.classList.add('live'); $('menu').hidden = true; $('hud').hidden = false; document.activeElement?.blur(); if (!fingers) lock(); }
function lock() { try { const r = $('c').requestPointerLock?.({ unadjustedMovement: true }); r?.catch?.(() => { try { $('c').requestPointerLock()?.catch?.(() => {}); } catch {} }); } catch {} }
function pause() { mark = null; $('land').hidden = true; if (!live) return; live = false; orbit = null; pads.clear(); $('pads').hidden = true; $('back').hidden = !fingers; document.body.classList.remove('live'); $('menu').hidden = false; $('hud').hidden = true; crowd.refresh(); $('dive').textContent = 'Back in'; $('over').hidden = $('teach').hidden = false; if (document.pointerLockElement) document.exitPointerLock(); }

// ---- input ----
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !fingers) pause(); }); addEventListener('blur', () => { keys = {}; mouse = {}; pads.clear(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && fingers) pause(); });
addEventListener('mousemove', e => { if (!live || fingers) return; const k = .00075 * opt.sens / (me.zoom ? 2.6 : 1), c = x => clamp(x, -250, 250); me.yaw -= c(e.movementX) * k; me.pitch = clamp(me.pitch - c(e.movementY) * k, -1.54, 1.54); });
$('c').addEventListener('mousedown', e => { if (!live || fingers) return; if (!document.pointerLockElement) lock(); mouse[e.button] = true; }); addEventListener('mouseup', e => { mouse[e.button] = false; }); addEventListener('contextmenu', e => { if (live) e.preventDefault(); });
addEventListener('wheel', () => { if (live) slot = 1 - slot; }, { passive: true });
addEventListener('keydown', e => { if (!live) return; if (e.code === 'Escape') return pause(); if (!e.metaKey) e.preventDefault(); keys[e.code] = true; if (e.repeat) return; if (e.code === 'Digit1') slot = 0; if (e.code === 'Digit2') slot = 1; if (e.code === 'KeyQ') slot = 1 - slot; if (e.code === 'KeyB') game.retry(); if (e.code === 'KeyX') coach.stop(false); if ((e.code === 'KeyF' || e.code === 'KeyE') && !me.surge && !me.prime && me.alive && !coach.on) say('No concs left', 'Walk over a bag to get more.', 1.5); });
addEventListener('keyup', e => { keys[e.code] = false; });
const assist = new Assist(); let aided = false, helped = false; // did it press anything this frame, and in this run
function command(p, dt) { const k = keys, ax = (a, b) => (k[a] ? 1 : 0) - (k[b] ? 1 : 0); p.yaw += ax('ArrowLeft', 'ArrowRight') * dt * 2.6; p.pitch = clamp(p.pitch + ax('ArrowUp', 'ArrowDown') * dt * 1.8, -1.54, 1.54);
  p.cmd = { f: ax('KeyW', 'KeyS') || pads.f, s: ax('KeyD', 'KeyA') || pads.s, jump: k.Space || pads.down.jump, hop: opt.autohop === '1', duck: k.ControlLeft || k.ControlRight || k.ShiftLeft || k.ShiftRight || k.KeyC || pads.down.duck, fire: mouse[0] || pads.down.fire, alt: mouse[2], reload: k.KeyR, surge: k.KeyF || k.KeyE || pads.conc, can: k.KeyG || pads.down.can, slot }; pads.after(dt, p);
  aided = !!fingers && assist.guide(p, p.prime?.kind === 'surge' ? FUSE - game.time + p.prime.at : null, dt, { launch: opt.launch === '1', steer: opt.steer === '1' }, world.ladders.some(l => p.p.every((x, i) => x > l.lo[i] - 24 && x < l.hi[i] + 24))); helped ||= aided; }

// ---- what happens ----
const clock = (s, d) => `${Math.floor(s / 60)}:${(s % 60).toFixed(d ? 2 : 0).padStart(d ? 5 : 2, '0')}`.replace(/:60$/, ':59');
function say(a, b = '', t = 4) { $('msg').innerHTML = `${esc(a)}<small>${esc(b)}</small>`; $('msg').classList.remove('pop'); void $('msg').offsetWidth; $('msg').classList.add('pop'); msgT = t; }
function feed(h) { const d = document.createElement('div'); d.innerHTML = h; $('feed').append(d); while ($('feed').children.length > 4) $('feed').firstChild.remove(); setTimeout(() => d.remove(), 6000); }
function event(e) {
  view.event(e, live ? me : null); if (e.ghost) { if (live) sound('surge', e.at, me.p, me.yaw, null, .45); return; }
  if (e.type === 'stage' || e.type === 'warp') crowd.share(me, !live, true); if (e.type === 'done') crowd.run(e.time, helped);
  if (e.type === 'surge') { crowd.burst(e.at.slice()); if (e.held) coach.burst(me.v[2], me.ground); } if (e.type === 'jump') coach.jump(); if (!live) return; if (e.type === 'surge' && e.held) buzz(45); else if (e.type === 'jump') buzz(10); else if (e.type === 'land') buzz(e.hard ? 35 : 12); else if (e.type === 'stage') buzz([20, 40, 20]); const s = (n, at, a) => sound(n, at, me.p, me.yaw, a);
  if (e.type === 'fire') s(e.gun); else if (['step', 'jump', 'land', 'throw', 'prime', 'charge', 'swap', 'reload', 'supply', 'warp'].includes(e.type)) s(e.type); else if (['impact', 'bounce', 'blast', 'surge'].includes(e.type)) s(e.type, e.at);
  else if (e.type === 'kill') { s('down'); say('You went down', 'Back in a moment'); }
  else if (e.type === 'stage') { s('good'); if (!coach.on) say(`Stage ${e.n}`, e.text || (me.run.start !== null ? clock(game.time - me.run.start, 1) : '')); }
  else if (e.type === 'done') { s('good'); say(`Course done in ${clock(e.time, 1)}`, crowd.link?.run ? 'Checking your time for the finishers board…' : `${record(e.time)} Map by Pikapoke.`, 9); } // the credit is the map's own finish message
}
// The server's answer about a finished run.
function ran(e) {
  if (!live) return; if (e.why) return say('You made it!', e.why === 'error' ? 'The finishers board could not be reached, so this run is not on it.' : 'The server could not follow this whole run, so it is not on the finishers board.', 9);
  me.best = e.best; say(e.rank === 1 && e.record ? 'New course record!' : `You are number ${e.rank}`, `${clock(e.time, 1)}. ${e.record ? 'Your best time' : `Your best is ${clock(e.best, 1)}`}, out of ${e.total} ${e.total === 1 ? 'diver' : 'divers'} who made it to the end. Map by Pikapoke.`, 10);
}
// The finishers board: everyone who ever made it, fastest first.
const day = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), mine = (p, i) => crowd.mineBest?.rank === i + 1 && crowd.mineBest.best === p.time;
const row = (p, i, more) => `<li${mine(p, i) ? ' class="me"' : ''}><em>${i + 1}</em><span><i style="background:${css(DYES[readLook(p.look)[0]][1])}"></i>${esc(p.name)}${p.help ? '<u title="Played with touch assists">assisted</u>' : ''}${more ? `<small>${CLASSES[p.cls]?.name || ''}, ${day(p.at)}${p.runs > 1 ? `, ${p.runs} finishes` : ''}</small>` : ''}</span><b>${clock(p.time, 1)}</b></li>`;
let hung = null; function hall() {
  const b = crowd.board; if (b === hung && $('hall')._m === crowd.mineBest) return; hung = b; $('hall')._m = crowd.mineBest; $('hall').hidden = !b; if (!b) return; const m = crowd.mineBest;
  $('hallt').textContent = b.total ? `Finishers board: ${b.total}` : 'Finishers board'; $('halls').innerHTML = b.top.length ? `${m ? `<p>You are number ${m.rank} of ${m.total}, with ${clock(m.best, 1)}.</p>` : ''}<ol>${b.top.map((p, i) => row(p, i, true)).join('')}</ol>` : '<p>Nobody has made it to the end yet. The first name here could be yours.</p>';
}
function record(t) { const k = 'best.' + world.name, b = store.get(k); if (!b || t < b) store.set(k, t); return b && b <= t ? `Your best is ${clock(b, 1)}.` : 'New best time.'; }

// ---- HUD ----
const set = (id, v) => { const e = $(id); if (e._ !== v) { e._ = v; e.textContent = v; } }, html = (id, v) => { const e = $(id); if (e._ !== v) { e._ = v; e.innerHTML = v; } }, show = (id, v) => { if ($(id).hidden === v) $(id).hidden = !v; };
const here = () => crowd.state === 'on' ? crowd.size === 1 ? 'You have the water to yourself right now' : `${crowd.size} divers here now` : crowd.state === 'looking' ? 'Looking for other divers…' : crowd.state === 'lost' ? 'Reconnecting to the others…' : 'Diving solo: this page has no shared world';
const stages = () => Object.keys(world.stages).map(Number).sort((a, b) => a - b), RING = 2 * Math.PI * 40, WINDOW = .16; // the last moment before a held conc bursts, when a jump still carries most of its climb
function hud(dt) {
  if (fingers) { if ($('pads').hidden) { $('pads').hidden = false; arrange.apply(); } document.body.classList.toggle('lesson', coach.on); html('pips', $('concs').innerHTML); show('can', CLASSES[me.cls].can[1] > 0); }
  const p = me, g = game.gun(p), t = game.time; hurtT = Math.max(0, hurtT - dt * 1.6); msgT -= dt; $('msg').style.opacity = msgT > 0 ? 1 : 0; if (p.hurt && p.hurt !== p.felt) { p.felt = p.hurt; hurtT = 1; sound('hurt'); }
  $('hurt').style.opacity = p.alive ? Math.max(hurtT * .8, p.hp < 30 ? .35 : 0) : .7;
  show('top', !coach.on); html('clock', clock(Math.floor(p.run.done ?? (p.run.start === null ? 0 : t - p.run.start))).replace(/\d/g, '<i>$&</i>')); /* whole seconds in fixed slots, so it stays still; exact times show at each stage */ set('where', `Stage ${p.run.stage}`); set('here', fingers ? `${crowd.size} diver${crowd.size === 1 ? '' : 's'}` : crowd.size === 1 ? here() : `${crowd.size} divers here`);
  set('cls', CLASSES[p.cls].name); set('hp', Math.max(0, Math.ceil(p.hp))); set('arm', `${Math.ceil(p.armor)} armour`); $('hpb').style.width = clamp(p.hp / p.maxhp * 100, 0, 100) + '%';
  html('concs', Array.from({ length: CLASSES[p.cls].surge[1] }, (_, i) => `<i class="${i < p.surge ? 'full' : ''}"></i>`).join('')); set('kit', `${p.surge ? `${p.surge} conc${p.surge === 1 ? '' : 's'}` : 'No concs'}${CLASSES[p.cls].can[1] ? `, ${p.can} canister${p.can === 1 ? '' : 's'}` : ''}`); set('gun', p.reloading ? 'Reloading' : `${g.name} ${p.mag[p.slot]} / ${p.ammo[p.slot]}`);
  const sp = 5 + ((g.spread + p.bloom) * (1 + Math.min(1, Math.hypot(p.v[0], p.v[1]) / 320)) + p.punch * .4) * 420, c = $('cross').children; c[0].style.left = sp + 'px'; c[1].style.left = -sp - 9 + 'px'; c[2].style.top = sp + 'px'; c[3].style.top = -sp - 9 + 'px'; $('cross').style.opacity = p.alive ? 1 : 0;
  show('fuse', !!p.prime); if (p.prime) { const l = Math.max(0, FUSE - t + p.prime.at); $('left3').style.strokeDashoffset = RING * (1 - l / FUSE); $('fuse').classList.toggle('now', l < WINDOW + .06); set('fuset', l.toFixed(1)); const n = Math.ceil(l); if (n !== ticked) { if (n < 4 && ticked) sound('tick', null, null, 0, n === 1); ticked = n; } } else ticked = 0;
  html('speed', `${Math.round(Math.hypot(p.v[0], p.v[1]))}<small>speed</small>`);
  const n = game.nextStage(), at = n ? world.stages[n].p : world.exit, q = view.project([at[0], at[1], at[2] + 40]), x = clamp(q.x, -.9, .9), y = clamp(q.y, -.42, .74); $('pin').style.transform = `translate(${Math.max(fingers ? innerWidth > innerHeight ? 272 : 150 : innerWidth > 760 ? 290 : 0, Math.min(innerWidth - 44, (x + 1) * innerWidth / 2)).toFixed(1)}px,${Math.max(fingers ? 88 : 0, Math.min(fingers && (x > 1 - 460 / innerWidth || innerHeight > innerWidth) ? innerHeight - (innerHeight > innerWidth ? 285 : 255) : 1e5, (1 - y) * innerHeight / 2)).toFixed(1)}px) translate(-50%,-50%)`; html('pint', `${n ? `Stage ${n}` : 'Exit'}<br>${Math.round(Math.hypot(at[0] - p.p[0], at[1] - p.p[1], at[2] - p.p[2]) / 40)} m`);
  ring(dt); show('board', !!keys.Tab); if (keys.Tab) board();
}
// A ring on the ground where this launch, or this flight, ends. Coral with a cross: a reset pad would catch you.
let mark = null; function ring(dt) {
  const left = me.prime?.kind === 'surge' ? FUSE - game.time + me.prime.at : null, on = fingers && opt.mark === '1', f = on && (left === null || left < 1.5) ? foresee(game, me, left) : null, far = f && Math.hypot(...f.at.map((x, i) => x - me.p[i]));
  if (!f || f.in < .06 || !mark && (far < 120 || left === null && f.in < .5)) { mark = null; return show('land', false); } helped = true;
  const to = [f.at[0], f.at[1], f.at[2] - (me.duck ? 17 : 35)], k = mark && Math.hypot(...to.map((x, i) => x - mark[i])) < 400 ? 1 - Math.exp(-dt * 18) : 1; mark = to.map((x, i) => mark ? mark[i] + (x - mark[i]) * k : x);
  const line = pts => { const q = pts.map(([x, y]) => view.project([mark[0] + x, mark[1] + y, mark[2]])); return q.some(p => p.behind) ? '' : 'M' + q.map(p => `${((p.x + 1) * innerWidth / 2).toFixed(1)} ${((1 - p.y) * innerHeight / 2).toFixed(1)}`).join('L'); }, r = Math.max(34, far * .048), s = r * .6;
  const d = line(Array.from({ length: 25 }, (_, i) => [Math.cos(i * Math.PI / 12) * r, Math.sin(i * Math.PI / 12) * r])) + (f.miss ? line([[-s, -s], [s, s]]) + line([[-s, s], [s, -s]]) : ''); show('land', !!d); $('land').classList.toggle('miss', f.miss); for (const e of $('land').querySelectorAll('path')) e.setAttribute('d', d);
}
const everyone = () => [{ id: 'me', me: true, name: me.name, look: me.look, stage: me.run.stage, best: me.best, here: me.p }, ...[...crowd.all.values()].map(d => ({ id: d.id, name: d.name, look: d.look, stage: d.stage, best: d.best, here: d.buf.length ? d.p : null }))];
// Held Tab: who is on which stage, from the top of the climb down, then the best times.
function board() {
  const all = everyone(), on = stages(), at = p => on.findLast(n => n <= p.stage) ?? on[0], who = p => `<span class="${p.me ? 'me' : ''}"><i style="background:${css(DYES[p.look[0]][1])}"></i>${esc(p.name)}</span>`, best = all.filter(p => p.best).sort((a, b) => a.best - b.best).slice(0, 10);
  html('board', `<h2>${esc(here())}</h2>${on.slice().reverse().map(n => { const l = all.filter(p => at(p) === n).sort((a, b) => !!b.me - !!a.me); return `<div class="lane${l.length ? '' : ' none'}"><b>Stage ${n}</b><div>${l.slice(0, 10).map(who).join('')}${l.length > 10 ? `<span>and ${l.length - 10} more</span>` : ''}</div></div>`; }).join('')}${crowd.board ? `<h3>Made it to the end: ${crowd.board.total}</h3>${crowd.board.top.length ? `<ol>${crowd.board.top.slice(0, 10).map((p, i) => row(p, i)).join('')}${crowd.mineBest?.rank > 10 ? row({ name: me.name, look: me.look, time: crowd.mineBest.best, help: crowd.mineBest.help }, crowd.mineBest.rank - 1) : ''}</ol>` : '<p>Nobody yet.</p>'}` : best.length ? `<h3>Made it to the end</h3><ol>${best.map(p => `<li>${who(p)}<b>${clock(p.best, 1)}</b></li>`).join('')}</ol>` : ''}`);
}
// Names float above divers you can see. The elements are reused, so a crowd costs little.
const tags = new Map();
function names(cam, mine) {
  const t = performance.now(), want = []; for (const p of mine && innerWidth <= innerHeight ? [me, ...crowd.list] : crowd.list) if (p.alive && !(mine && p !== me && Math.hypot(...p.p.map((x, i) => x - me.p[i])) < 60)) { const d = p.p.map((x, i) => x - cam.p[i]), l = Math.hypot(...d); if (l < 3200 && d[0] * Math.cos(cam.yaw) + d[1] * Math.sin(cam.yaw) > -40) want.push([l, p]); } want.sort((a, b) => a[0] - b[0]); const keep = new Set();
  for (const [l, p] of want.slice(0, 40)) {
    if (!(p.looked > t)) { p.looked = t + 120 + Math.random() * 80; p.clear = world.trace(cam.p, [p.p[0], p.p[1], p.p[2] + 26]).f === 1; } if (!p.clear) continue; const at = view.project([p.p[0], p.p[1], p.p[2] + (p.duck ? 40 : 62)]); if (at.behind || Math.abs(at.x) > 1.05 || Math.abs(at.y) > 1.05) continue;
    let e = tags.get(p); if (!e) { e = document.createElement('div'); $('tags').append(e); tags.set(p, e); } if (e.textContent !== p.name) e.textContent = p.name; if (p !== me && e.look !== p.look) { e.look = p.look; e.style.setProperty('--c', tagColor(p.look)); } keep.add(p);
    e.style.transform = `translate(${((at.x + 1) * innerWidth / 2).toFixed(1)}px,${((1 - at.y) * innerHeight / 2).toFixed(1)}px) translate(-50%,-100%) scale(${clamp(1.12 - l / 2600, .72, 1).toFixed(3)})`; e.style.opacity = ((p.away ? .75 : 1) * clamp((3200 - l) / 700, 0, 1)).toFixed(2); e.style.zIndex = 1000 - (l / 4 | 0);
  } for (const [p, e] of tags) if (!keep.has(p)) { e.remove(); tags.delete(p); }
}

// Your entrance: name and outfit, set large beside your diver.
const WITH = ['nothing on top', 'the fin', 'the propeller', 'the mohawk', 'the bobbles', 'the crown', 'the rubber duck', 'the horns', 'the party hat', 'the snorkel'];
function card() { const n = me.name + me.cls + me.look[3]; if ($('card')._ === n) return; $('card')._ = n; $('cardn').textContent = me.name; $('cardc').textContent = `The ${CLASSES[me.cls].name} with ${WITH[me.look[3]]}`; $('card').classList.remove('slam'); void $('card').offsetWidth; $('card').classList.add('slam'); }
// ---- cameras ----
function eyes(dt) {
  const w = game.sway(me), cam = { p: game.eye(me), yaw: me.yaw + w[0], pitch: me.pitch + me.punch + w[1], roll: w[0] * .5 - (me.v[0] * Math.sin(me.yaw) - me.v[1] * Math.cos(me.yaw)) * -.00004, zoom: me.zoom ? game.gun(me).zoom : 1 };
  const z = cam.p[2], jump = z - eyeZ - me.v[2] * dt; if ((me.ground || me.duck !== ducked) && Math.abs(jump) < 40) ease = clamp(ease - jump, -20, 20); eyeZ = z; ducked = me.duck; ease *= Math.exp(-dt * 13); cam.p[2] += ease; // ease the eye over stairs and crouching instead of snapping
  if (!me.alive) { cam.p[2] -= 34 * Math.min(1, (game.time - me.hurt) * 3); cam.roll = .5; } return cam;
}
function portrait(now) { // a slow drift around your own diver, kept to the right of the panel
  const c = [me.p[0], me.p[1], me.p[2] + 14], room = a => { const to = [c[0] + Math.cos(a) * 150, c[1] + Math.sin(a) * 150, c[2] + 22], h = world.trace(c, to, 0); return { f: h.f, p: h.end.map((x, i) => x + (c[i] - x) * .08) }; };
  if (orbit === null) { orbit = me.yaw; let best = 0; for (let i = 0; i < 16; i++) { const a = me.yaw + (i % 2 ? 1 : -1) * i * .2, f = Math.min(room(a).f, room(a - .3).f, room(a + .3).f); if (f > best + .05) { best = f; orbit = a; } } }
  const s = room(orbit + Math.sin(now / 5000) * .28), d = c.map((x, i) => x - s.p[i]), wide = innerWidth > innerHeight; return { p: s.p, yaw: Math.atan2(d[1], d[0]) + (wide ? .3 : 0), pitch: Math.atan2(d[2], Math.hypot(d[0], d[1])) + (wide ? .04 : -.26) };
}
// Is anyone close, or in plain sight? If not, nobody needs my every move, only roughly where I am for the map.
let looked = 0; function watched(now) { if (now < looked) return; looked = now + 250; crowd.quiet = !crowd.list.some(d => d.alive && (Math.hypot(...d.p.map((x, i) => x - me.p[i])) < 1000 || world.trace(me.p, d.p).f === 1)); }
let begun = null;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; if (!me) return;
  if (live) command(me, dt); else me.cmd = { slot }; game.step(dt); crowd.update(); game.crowd = crowd.list; crowd.tell(me); watched(now); crowd.share(me, !live);
  for (const e of [...game.events.splice(0), ...crowd.events.splice(0)]) { if (e.type === 'made') { if (live) feed(`<b>${esc(e.name)}</b> made it to the end in ${clock(e.time, 1)}. Number ${e.rank}`); } else if (e.type === 'ran') ran(e); else if (e.type === 'finished') { if (live) feed(`<b>${esc(e.p.name)}</b> finished. Best ${clock(e.best, 1)}`); } else event(e); }
  if (me.run.start !== begun) { begun = me.run.start; helped = live && aided; if (begun !== null) { crowd.share(me, !live, true); crowd.run(0); } } hall();
  if (live) coach.update(dt, me, keys, pads); const cam = live ? eyes(dt) : portrait(now); view.pace(dt); view.draw(dt, live ? me : null, cam); names(cam, !live); map.draw(everyone(), now); if (live) hud(dt); else { card(); set('count', here()); $('count').className = crowd.state; }
}
setInterval(() => { if (document.hidden && me) { crowd.tell(me); crowd.share(me, true); } }, 1000); // a hidden tab stops drawing, but its diver stays in the world
addEventListener('beforeunload', e => { if (live && !fingers) e.preventDefault(); }); // Ctrl is crouch, so Ctrl+W must not end a run by accident
$('full').onclick = async () => { try { if (document.fullscreenElement) return document.exitFullscreen(); await document.documentElement.requestFullscreen(); await navigator.keyboard?.lock?.(['ControlLeft', 'ControlRight', 'KeyW', 'KeyN', 'KeyT', 'Tab']); } catch { $('full').textContent = 'Full screen is not available here'; } };
addEventListener('resize', () => view?.resize()); if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.conc = { // for tests on this computer only
  get game() { return game; }, get view() { return view; }, crowd, coach };
boot(); requestAnimationFrame(frame);
