/* Explore: walk, slow circle, points, floor views, example homes, time of day, measuring, routes, tour, hints, save a picture, look inside.
   Everything here is optional: the plan works without it. One mode at a time; its controls sit in one bar at the bottom. */
import { S, t, L, $, $$, esc, num, district, store, reduced, isPhone, walk, footprint, local } from './core.js';
import { DESIGNS, FINISHES } from './buildings.js';
import { waterDist, onRoad, inPlot, PROM, PLAY, bay } from './build.js';

const D = Math.PI / 180, SWATCH = ['#f3f1ec', '#ece3d2', '#dcc9a6', '#b9b8b4'], ord = i => ['Ground', '1st', '2nd', '3rd', '4th', '5th', '6th'][i];
export const heightName = n => n > 1 ? 'G+' + (n - 1) : 'G';
export const designName = (p, d) => DESIGNS[p.district][d.k];
export const clock = h => { const H = Math.floor(h), m = Math.round((h - H) * 60); return `${(H + 11) % 12 + 1}:${String(m).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; };

/* ---------- walking routes: a graph made from the streets and the beach promenade ---------- */
let G = null;
function graph() {
  if (G) return G; const N = [], E = [], link = (a, b) => { const l = Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]); E[a].push([b, l]); E[b].push([a, l]); };
  for (const pts of [...S.site.roads.slice(0, -1).map(r => r.pts), PROM]) { let last = -1; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 7)); for (let k = i > 1 ? 1 : 0; k <= n; k++) { N.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); E.push([]); if (last >= 0) link(last, N.length - 1); last = N.length - 1; } } N.push(null); E.push([]); last = -1; }
  const line = N.map((n, i) => i); let c = 0; N.forEach((n, i) => { line[i] = c; if (!n) c++; });
  for (let i = 0; i < N.length; i++) if (N[i]) for (let j = i + 1; j < N.length; j++) if (N[j] && line[i] !== line[j] && Math.hypot(N[i][0] - N[j][0], N[i][1] - N[j][1]) < (line[j] === c - 1 || line[i] === c - 1 ? 34 : 9) && clear(N[i], N[j])) link(i, j);
  return G = { N, E };
}
const clear = (a, b) => { const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 3); for (let i = 1; i < n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n; if (inPlot(x, y, -.5) || !onRoad(x, y, 1) && waterDist(x, y)[0] < .5) return false; } return true; };
export function route(p, to) {
  const { N, E } = graph(), near = (x, y, r) => N.map((n, i) => [i, n ? Math.hypot(n[0] - x, n[1] - y) : 1e9]).filter(a => a[1] < r).sort((a, b) => a[1] - b[1]);
  const gate = local(p, 0, p.geo.front * (p.depth_m / 2 + 1)), dist = N.map(() => 1e9), from = [], done = [], q = new Set(); for (const [i, d] of near(...gate, 26).slice(0, 4)) { dist[i] = d; q.add(i); }
  const sand = S.site.beaches[0], A = S.site.amenities.find(a => a.id === to), ends = new Map();
  if (to === 'beach') N.forEach((n, i) => { if (!n) return; const a = Math.atan2(n[0], n[1] + 420), r = Math.hypot(n[0], n[1] + 420), e = [Math.sin(a) * 312, -420 + Math.cos(a) * 312], l = r - 312; if (Math.abs(a) < 34 * D && l < 40 && l > 0 && clear(n, e)) ends.set(i, [l, e]); });
  else { const [x, y] = to === 'clubhouse' ? [-321, -62] : [A.x, A.y]; for (const [i, d] of near(x, y, to === 'clubhouse' ? 14 : 75).slice(0, 3)) ends.set(i, [d, [x, y]]); }
  while (q.size) { let u = -1; for (const i of q) if (u < 0 || dist[i] < dist[u]) u = i; q.delete(u); done[u] = 1; for (const [v, l] of E[u]) if (!done[v] && dist[u] + l < dist[v]) { dist[v] = dist[u] + l; from[v] = u; q.add(v); } }
  let best = 1e9, b = -1; for (const [i, [l]] of ends) if (dist[i] + l < best) { best = dist[i] + l; b = i; } if (b < 0) return null;
  const pts = [ends.get(b)[1]]; for (let i = b; i != null; i = from[i]) pts.push(N[i]); pts.push(gate); return { m: Math.round(best), pts: pts.reverse() };
}

/* ---------- the explorer ---------- */
export class Explore {
  constructor(app) {
    this.a = app; this.w = app.world; this.mode = ''; this.spots = []; this.keys = new Set(); this.stick = [0, 0]; this.inited = false; const w = this.w; this.solids = w.pop.solids;
    document.addEventListener('click', e => { const n = e.target.closest('[data-x]'); if (n) this.act(n.dataset.x, n); else if (!e.target.closest('#xmenu,#explore')) this.menu(false); });
    $('#explore').onclick = () => this.menu(); $('#explore').hidden = false; document.body.classList.add('has3d');
    $('#xmenu').addEventListener('keydown', e => { const f = $$('button', $('#xmenu')).filter(n => n.offsetParent), i = f.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); f[(i + (e.key === 'ArrowDown' ? 1 : f.length - 1)) % f.length]?.focus(); } });
    $('#hours').oninput = e => this.time(+e.target.value);
    this.look($('#xhit')); this.thumb($('#stick')); this.insideDrag($('#inside'));
    addEventListener('blur', () => this.keys.clear()); this.buildSpots();
  }
  /* ---------- modes ---------- */
  enter(m, title, html, opt = {}) {
    if (S.dim === '2d') { S.dim = '3d'; } this.menu(false); this.hint(true); const was = this.mode; if (was && was !== m) this.leave(); this.mode = m; const b = document.body; b.dataset.mode = m; b.classList.remove('filt'); b.dataset.panel = ''; $('#xhit').hidden = !['walk', 'view'].includes(m); $('#stick').hidden = m !== 'walk' || !(isPhone() || matchMedia('(pointer:coarse)').matches);
    const x = $('#xbar'); x.hidden = false; x.setAttribute('aria-label', title); x.innerHTML = `<strong tabindex="-1">${esc(title)}</strong>${html}<button class="btn gold" data-x="back">${t('Back to map')}</button>`; this.a.sync(); if (was !== m || opt.focus) (['walk', 'view'].includes(m) ? $('#xhit') : $('strong', x)).focus({ preventScroll: true }); $('#live').textContent = `${title}. ${opt.say || ''}`;
  }
  leave() { const w = this.w, m = this.mode; w.drive = null; w.auto = 0; this.keys.clear(); this.stick = [0, 0]; clearTimeout(this.tourT); this.pts = null; $('#mlabel').hidden = $('#inside').hidden = true; if (m === 'route' || m === 'measure') w.setRoute(null); if (w.cam.eye) w.cam = this.fromEye(w.cam); this.mode = ''; delete document.body.dataset.mode; $('#tour').setAttribute('aria-pressed', 'false'); $('#xbar').hidden = $('#xhit').hidden = $('#stick').hidden = true; w.moved = true; w.setGhost(S.byId.get(S.sel) || null); }
  exit(fly = true) { if (!this.mode) return; const f = $('#xbar').contains(document.activeElement) || document.activeElement === $('#xhit'); this.leave(); this.a.panel(); this.a.sync(); const p = S.byId.get(S.sel); if (fly) p ? this.w.fly(this.w.plotCam(p), 1500) : this.a.goHome(1800); if (f) (p ? $('#pid') : $('#maphit'))?.focus({ preventScroll: true }); }
  touched() { if (this.mode === 'tour' || this.mode === 'orbit') this.exit(false); } // the visitor took over: stop, and stay where we are
  fromEye(c) { const [a, b] = [c.eye, c.look], dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], k = 30 / (Math.hypot(dx, dy, dz) || 1); return { t: [a[0] - dx * k, a[1] - dy * k, a[2] - dz * k], d: 30, yaw: Math.atan2(dx, dz), p: Math.asin(Math.max(-1, Math.min(1, dy * k / 30))), fov: c.fov, free: true }; }
  mix() { return ['walk', 'view', 'spot', 'tour', 'design'].includes(this.mode) ? 0 : 1; }
  act(x, n) {
    const p = S.byId.get(S.sel), d = S.design; this.menu(false); if (this.mode === 'tour' && !['next', 'prev', 'pause', 'back', 'tour'].includes(x)) this.exit(false);
    ({
      back: () => this.exit(), walk: () => this.walk(), orbit: () => this.orbit(), view: () => this.view(+(n.dataset.f ?? 0), true), design: () => this.design(), inside: () => this.inside(n.dataset.r), measure: () => this.measure(), route: () => this.showRoute(n.dataset.to), tour: () => this.mode === 'tour' ? this.exit() : this.tour(0), time: () => this.clock(true), timeoff: () => this.clock(false), save: () => this.save(),
      next: () => this.tour(this.ti + 1), prev: () => this.tour(this.ti - 1), pause: () => { this.paused = !this.paused; this.tour(this.ti, true); }, clearm: () => this.measure(),
      kp: () => this.set({ k: d.k + 1 }), km: () => this.set({ k: d.k - 1 }), np: () => this.set({ n: d.n + 1 }), nm: () => this.set({ n: d.n - 1 }), fin: () => this.set({ w: +n.dataset.w }), pool: () => this.set({ pool: !d.pool }), undesign: () => { this.clearDesign(); this.exit(); },
      hint: () => this.hint(), nohint: () => this.hint(true), spot: () => this.spot(+n.dataset.i)
    })[x]?.();
  }
  name(p) { return designName(p, S.design); }
  high() { return heightName(S.design.n); }
  wall() { return FINISHES.find(f => f[1] === S.design.w)[0].toLowerCase(); }
  menu(on = $('#xmenu').hidden) {
    const m = $('#xmenu'), had = m.contains(document.activeElement); if (m.hidden === !on) return; m.hidden = !on; $('#explore').setAttribute('aria-expanded', on); if (!on) { if (had) $('#explore').focus({ preventScroll: true }); return; } this.hint(true);
    const p = S.byId.get(S.sel), b = (x, s, h) => `<button data-x="${x}">${t(s)}<small>${t(h)}</small></button>`;
    $('#xplot').innerHTML = p ? `<h3 class="num">${p.id}</h3>${this.plotActs(p).map(([x, s, h]) => b(x, s, h)).join('')}<h3>${t('Everywhere')}</h3>` : ''; $('[data-x=walk]', $('#xall')).hidden = !!p; $('[data-x=orbit]', $('#xall')).hidden = reduced(); $('button', m).focus({ preventScroll: true });
  }
  plotActs(p) { return [...(p.condition === 'Ready' ? (p.district === 'MC' ? [] : [['inside', 'Look inside', 'Example rooms']]) : [['design', 'Design a home', 'Try styles and heights on this plot']]), ['view', 'See the view', 'From every floor and the roof'], ['walk', 'Walk here', 'Look around at street level'], ['route', 'Walking routes', 'To the beach and the clubhouse']]; }
  /* ---------- camera glide between any two views ---------- */
  glide(eye, look, fov, ms, then) {
    const w = this.w; w.to = null; const c = w.cam, e0 = c.eye || w.eye(c).e, l0 = c.eye ? c.look : c.t, f0 = c.fov || 36, done = () => { w.cam = { eye, look, fov, near: .25, free: true }; w.drive = null; then?.(); }; if (reduced()) { w.moved = true; return done(); }
    let s = 0; const near = Math.hypot(e0[0] - eye[0], e0[2] - eye[2]) < 90; w.drive = dt => { s += dt * 1000 / ms; if (s >= 1) { done(); return true; } const e = s < .5 ? 4 * s ** 3 : 1 - (-2 * s + 2) ** 3 / 2, m = (a, b) => a.map((v, i) => v + (b[i] - v) * e), E = m(e0, eye); if (!near) E[1] += Math.sin(Math.PI * e) * 8; w.cam = { eye: E, look: m(l0, look), fov: f0 + (fov - f0) * e, near: Math.max(.25, Math.min(4, E[1] * .06)), free: true }; return true; };
  }
  /* ---------- 1. walk ---------- */
  deck(x, z) { return S.site.piers.some(p => Math.abs(x - p.x) < p.w / 2 - .5 && Math.abs(z - p.y) < p.h / 2 + .6) || onRoad(x, z, -.7); }
  hits(x, z) { const h = (o, r) => { const c = Math.cos(o[2]), s = Math.sin(o[2]), dx = x - o[0], dz = z - o[1]; return Math.abs(dx * c + dz * s) < o[3] + r && Math.abs(-dx * s + dz * c) < o[4] + r; }, d = this.w.dsg; for (const o of this.solids) if (!(d && o[5] === d.id) && h(o, .45)) return true; return !!d && d.solids.some(o => h(o, .45)); }
  open(x, z) { return Math.abs(x) < 482 && z > -238 && z < 232 && (this.deck(x, z) || waterDist(x, z)[0] > .8) && !this.hits(x, z); }
  ground(x, z) { return this.deck(x, z) ? .2 : Math.max(-.4, waterDist(x, z)[1]); }
  start(x, z) { for (let r = 0; r < 60; r += 1.5) for (let a = 0; a < 12; a++) { const X = x + Math.cos(a * 30 * D) * r, Z = z + Math.sin(a * 30 * D) * r; if (this.open(X, Z)) return [X, Z]; } return [0, 60]; }
  walk() {
    const p = S.byId.get(S.sel), w = this.w, c = w.cam; let x, z, to; if (p) { [x, z] = local(p, p.frontage_m * .3, p.geo.front * (p.depth_m / 2 + 8)); to = local(p, -p.frontage_m * .1, 0); } else { const { N } = graph(); let b = 1e9; for (const n of N) if (n) { const d = Math.hypot(n[0] - c.t[0], n[1] - c.t[2]); if (d < b) { b = d;[x, z] = n; } } to = [x - Math.sin(c.yaw) * 20, z - Math.cos(c.yaw) * 20]; }
    [x, z] = this.start(x, z); const touch = matchMedia('(pointer:coarse)').matches || isPhone();
    this.enter('walk', t('Walking'), `<span class="soft">${t(touch ? 'Drag to look. Use the round pad to walk.' : 'Drag to look. Walk with W A S D or the arrow keys. Shift is faster.')}</span>`, { say: t('Arrow up and down walk, left and right turn. Escape goes back to the map.') }); w.setGhost(null);
    this.yaw = Math.atan2(to[0] - x, to[1] - z); this.pitch = .03; this.pos = [x, z]; const y = this.ground(x, z) + 1.65; this.vy = y;
    this.glide([x, y, z], this.aimAt([x, y, z]), 62, 2000, () => { w.drive = dt => this.stepWalk(dt); });
  }
  aimAt(e) { const c = Math.cos(this.pitch); return [e[0] + Math.sin(this.yaw) * c * 10, e[1] + Math.sin(this.pitch) * 10, e[2] + Math.cos(this.yaw) * c * 10]; }
  stepWalk(dt) {
    const k = this.keys, on = (...a) => a.some(x => k.has(x)) ? 1 : 0; this.yaw += (on('arrowleft', 'q') - on('arrowright', 'e')) * dt * 1.6; let f = on('w', 'arrowup') - on('s', 'arrowdown') - this.stick[1], r = on('d') - on('a') + this.stick[0]; const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; }
    const v = (on('shift') ? 7 : 3.4) * dt, sx = Math.sin(this.yaw), cz = Math.cos(this.yaw), dx = (sx * f - cz * r) * v, dz = (cz * f + sx * r) * v; let [x, z] = this.pos; const free = !this.open(x, z); if (free || this.open(x + dx, z)) x += dx; if (free || this.open(x, z + dz)) z += dz;
    this.pos = [x, z]; const y = this.ground(x, z) + 1.65; this.vy += (y - this.vy) * Math.min(1, dt * 8); return this.put([x, this.vy, z], 62);
  }
  put(eye, fov) { const look = this.aimAt(eye), c = this.w.cam, m = !c.eye || Math.hypot(c.eye[0] - eye[0], c.eye[1] - eye[1], c.eye[2] - eye[2]) + Math.hypot(c.look[0] - look[0], c.look[1] - look[1], c.look[2] - look[2]) > 1e-4; this.w.cam = { eye, look, fov, near: .25, free: true }; return m; }
  look(el) { // drag to look around, for walking and for the view from a floor
    let P = null; el.addEventListener('pointerdown', e => { if (P) return; P = [e.pointerId, e.clientX, e.clientY]; try { el.setPointerCapture(e.pointerId); } catch { } el.focus({ preventScroll: true }); });
    el.addEventListener('pointermove', e => { if (!P || P[0] !== e.pointerId) return; const k = .0042; this.yaw += (e.clientX - P[1]) * k; this.pitch = Math.max(-1.1, Math.min(1, this.pitch + (e.clientY - P[2]) * k)); P[1] = e.clientX; P[2] = e.clientY; }); const up = e => { if (P?.[0] === e.pointerId) P = null; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => { if (!['walk', 'view'].includes(this.mode) || e.ctrlKey || e.metaKey || e.altKey || $('#dlg').open || e.target.closest?.('input,select,textarea')) return; const k = e.key.toLowerCase(); if (/^(arrow(up|down|left|right)|[wasdqe]|shift)$/.test(k)) { if (k !== 'shift') e.preventDefault(); this.keys.add(k); } }); addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
  }
  thumb(el) { const k = $('i', el); let id = null; const set = e => { const r = el.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * .7), y = (e.clientY - r.top - R) / (R * .7); const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l; this.stick = [x, y]; k.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`; }; el.addEventListener('pointerdown', e => { id = e.pointerId; try { el.setPointerCapture(id); } catch { } set(e); }); el.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { id = null; this.stick = [0, 0]; k.style.transform = ''; }); el.addEventListener('contextmenu', e => e.preventDefault()); }
  /* ---------- 2. slow circle ---------- */
  orbit() { const w = this.w, p = S.byId.get(S.sel); this.enter('orbit', t('Circling slowly'), `<span class="soft">${t('Touch or drag the map to stop.')}</span>`); w.fly(p ? { ...w.plotCam(p), p: .42 } : { ...w.home(), d: Math.min(620, w.home().d), p: .5 }, 1800); w.auto = .07; }
  /* ---------- 3. points ---------- */
  buildSpots() {
    const [px, pz] = bay(PLAY.th, PLAY.r); this.world = [['clubhouse', -335, -70, 9, 'Clubhouse', 'Pool, gym and lounge on its own island in the lagoon.', { d: 95, p: .34, yaw: .7 }], ['beach', 0, -118, 2, 'Beach', 'Soft sand all along the bay, open to every resident.', { d: 90, p: .2, yaw: .5 }], ['marina', 320, -70, 5, 'Marina', 'Berths for yachts, with cafés and shops along the quay.', { d: 110, p: .28, yaw: -.5 }], ['play', px, pz, 4, 'Play area', 'Slides, swings and shade in the middle of the park.', { d: 42, p: .35, yaw: .4 }]].map(([id, x, z, y, name, note, cam]) => ({ id, at: [x, y, z], name: t(name), note: t(note), cam: { t: [x, 1.5, z], ...cam } })); this.refreshSpots();
  }
  refreshSpots() {
    const p = S.byId.get(S.sel), w = this.w, o = p ? [] : this.world, T = { entrance: ['Entrance', 'The front door, set back from the street behind the garden wall.'], pool: ['Pool', 'A private pool with a sun deck and garden.'], balcony: ['Balcony', 'Outdoor space upstairs, off the main rooms.'], roof: ['Roof terrace', 'The highest point of the home, with room to sit out in the evening.'], garage: ['Garage', 'Covered parking inside the wall, with a drive in front.'], view: ['The view', ''] }; if (p?.district === 'MC') { T.entrance = ['Street front', 'Shops and cafés at street level, homes above.']; T.roof = ['Roof', 'Roof level, above the last floor of homes.']; }
    if (p) { const l = w.dsg?.id === p.id ? w.dsg.g.spots || [] : w.pop.spots.get(p.id) || [], base = w.plotCam(p), f = Math.atan2(...(([a, b], [c, d]) => [a - c, b - d])(local(p, 0, p.geo.front * 40), [p.geo.x, p.geo.y])); for (const [id, x, z, y] of [...l].sort((a, b) => ['entrance', 'pool', 'balcony', 'roof', 'garage'].indexOf(a[0]) - ['entrance', 'pool', 'balcony', 'roof', 'garage'].indexOf(b[0]))) o.push({ id, at: [x, y, z], name: t(T[id][0]), note: t(T[id][1]), cam: { t: [x, Math.max(1.5, y - .5), z], d: id === 'roof' ? 46 : 30, p: id === 'roof' ? .62 : id === 'pool' ? .5 : id === 'balcony' ? .24 : .36, yaw: id === 'pool' ? f + Math.PI - .5 : id === 'roof' ? base.yaw : f + .45, fov: 42 } });
      const { out, ly } = this.side(p); const [x, z] = local(p, 0, ly + out * 6); if (o.length < 5) o.push({ id: 'view', at: [x, 6, z], name: t(T.view[0]), note: '' }); }
    this.spots = o; $('#spots').innerHTML = o.map((s, i) => `<button data-x="spot" data-i="${i}" class="${p ? '' : 'lab'}"><i></i><span>${esc(s.name)}</span></button>`).join(''); $$('#spots button').forEach((n, i) => o[i].n = n); w.moved = true;
  }
  behind(s) { // is the house between the visitor and this point?
    const p = S.byId.get(S.sel); if (!p || s.id === 'view' || s.id === 'roof' || p.condition !== 'Ready' && this.w.dsg?.id !== p.id) return false; const { f } = this.side(p), H = (this.w.heights.get(p.id) || 0) * .8, a = p.geo.rot * D, c = Math.cos(a), n = Math.sin(a), L = q => { const x = q[0] - p.geo.x, z = q[2] - p.geo.y; return [x * c + z * n, q[1], -x * n + z * c - f.y]; }, A = L(this.w.eye(this.w.cam).e), B = L(s.at), lo = [-f.w / 2 + .8, 0, -f.d / 2 + .8], hi = [f.w / 2 - .8, H, f.d / 2 - .8]; let t0 = 0, t1 = .985; for (let i = 0; i < 3; i++) { const d = B[i] - A[i]; if (Math.abs(d) < 1e-6) { if (A[i] < lo[i] || A[i] > hi[i]) return false; continue; } let u = (lo[i] - A[i]) / d, v = (hi[i] - A[i]) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); } return t0 < t1;
  }
  spot(i) { const s = this.spots[i]; if (s.id === 'view') return this.view(Math.min(1, S.byId.get(S.sel).storeys - 1)); this.enter('spot', s.name, `<span>${esc(s.note)}</span>`, { say: s.note, focus: true }); this.w.fly({ ...s.cam, free: true }, 1500); }
  place() { // after every frame: points follow the scene, five at most, never on top of each other or under a control
    const show = S.view === 'plan' && S.dim === '3d' && S.pane === 'map' && (!this.mode || this.mode === 'spot' || this.mode === 'orbit') && !document.body.classList.contains('bare') && $('#hint').hidden | 1, W = innerWidth, H = innerHeight, put = []; const box = show ? this.boxes ??= $$('#top,#maptools,#zoom,#legend,#panel,#xbar,#mbar .btn,#filters,#cmpbar,#hint,#tbar,#xmenu').filter(n => n.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map(n => n.getBoundingClientRect()) : []; if (show && !this.bt) this.bt = setTimeout(() => { this.boxes = null; this.bt = 0; }, 250);
    for (const s of this.spots) { const q = show && this.w.project(...s.at), w = s.w || (s.n.hidden = false, s.w = s.n.offsetWidth), ok = q && put.length < 5 && q[2] > 14 && !this.behind(s) && q[2] < 2400 && q[0] > 26 && q[0] < W - w && q[1] > 26 && q[1] < H - 26 && !put.some(b => q[0] < b[0] + b[2] + 6 && b[0] < q[0] + w + 6 && Math.abs(b[1] - q[1]) < 46) && !box.some(b => q[0] + w - 22 > b.left - 4 && q[0] - 22 < b.right + 4 && q[1] + 22 > b.top - 4 && q[1] - 22 < b.bottom + 4); s.n.hidden = !ok; if (ok) { put.push([q[0], q[1], w]); s.n.style.transform = `translate(${(q[0] - 22).toFixed(1)}px,${(q[1] - 22).toFixed(1)}px)`; } }
    if (this.pts?.length === 2) { const [a, b] = this.pts, q = this.w.project((a[0] + b[0]) / 2, 1, (a[1] + b[1]) / 2), n = $('#mlabel'); n.hidden = !q; if (q) n.style.transform = `translate(${q[0]}px,${q[1]}px) translate(-50%,-130%)`; }
  }
  /* ---------- 4. the view from each floor ---------- */
  side(p) { const f = footprint(p), r = Math.hypot(p.geo.x, p.geo.y + 420), [nx, ny] = local(p, 0, 1), dot = ((nx - p.geo.x) * -p.geo.x + (ny - p.geo.y) * (-420 - p.geo.y)) / r, out = /Lagoon|Marina/.test(p.view) ? -p.geo.front : /Beach/.test(p.view) ? Math.sign(dot) : /Park/.test(p.view) ? Math.sign(dot) * (r > 468 ? 1 : -1) : p.geo.front; return { out, ly: f.y + out * (f.d / 2 + 1.7), f }; }
  floors(p) { return S.design?.id === p.id ? S.design.n : p.storeys; }
  view(i, focus) {
    const p = S.byId.get(S.sel), w = this.w; if (!p) return; const n = this.floors(p), H = p.district === 'MC' ? 4 : 3.6, real = w.heights.get(p.id) || 0, { out, ly, f } = this.side(p); i = Math.max(0, Math.min(n, i)); const built = p.condition === 'Ready' || S.design?.id === p.id;
    this.enter('view', t('The view'), `<div class="seg" role="group" aria-label="${t('Floor')}">${Array.from({ length: n + 1 }, (_, k) => `<button data-x="view" data-f="${k}" aria-pressed="${k === i}">${t(k === n ? 'Roof' : ord(k))}</button>`).join('')}</div>${built ? '' : `<span class="soft">${t('At the height a home here could have')}</span>`}`, { say: t('Drag or use the arrow keys to look around.') }); w.setGhost(null); this.floor = i;
    const y = i === n ? Math.max(real, n * H) + 1.5 : i * H + 1.75, [x, z] = local(p, 0, i === n ? f.y + out * (f.d / 2 - .2) : ly), [tx, tz] = local(p, p.frontage_m * .25, ly + out * 60); if (this.vp !== p.id || !this.w.cam.eye) { this.yaw = Math.atan2(tx - x, tz - z); this.pitch = -.05 - i * .03; } this.vp = p.id; const e = [x, y, z];
    this.glide(e, this.aimAt(e), 58, 1700, () => { w.drive = dt => { const k = this.keys, on = (...a) => a.some(q => k.has(q)) ? 1 : 0; this.yaw += (on('arrowleft', 'a', 'q') - on('arrowright', 'd', 'e')) * dt; this.pitch = Math.max(-1.1, Math.min(1, this.pitch + (on('arrowup', 'w') - on('arrowdown', 's')) * dt * .7)); return this.put(e, 58); }; }); if (focus) $(`#xbar [data-f="${i}"]`)?.focus({ preventScroll: true });
  }
  /* ---------- 5. an example home on an empty plot ---------- */
  design() {
    const p = S.byId.get(S.sel); if (!p || p.condition === 'Ready') return; if (S.design?.id !== p.id) S.design = { id: p.id, k: S.plots.indexOf(p) % DESIGNS[p.district].length, n: p.storeys, w: 0, pool: true }; this.enter('design', t('Design a home'), ''); this.apply(); this.w.fly({ ...this.w.plotCam(p), d: p.district === 'TH' ? 82 : p.district === 'MC' ? 125 : 105, p: .4 }, 1700); }
  set(o) { const p = S.byId.get(S.design.id), n = DESIGNS[p.district].length, a = document.activeElement?.dataset; Object.assign(S.design, o); S.design.k = (S.design.k + n) % n; S.design.n = Math.max(1, Math.min(p.storeys, S.design.n)); this.apply(); if (a?.x) $(`#xbar [data-x="${a.x}"]${a.w ? `[data-w="${a.w}"]` : ''}`)?.focus({ preventScroll: true }); }
  apply() {
    const d = S.design, p = S.byId.get(d.id); this.w.setDesign(p, d); this.refreshSpots(); this.a.url(); if (this.mode !== 'design') return; const nm = designName(p, d), villa = /LV|PG/.test(p.district), st = (s, m, pl, v, a) => `<div class="step" role="group" aria-label="${t(s)}"><small>${t(s)}</small><button data-x="${m}" aria-label="${t(a[0])}">‹</button><b>${v}</b><button data-x="${pl}" aria-label="${t(a[1])}">›</button></div>`;
    const html = `${st('Style', 'km', 'kp', esc(nm), ['Previous style', 'Next style'])}${st('Height', 'nm', 'np', heightName(d.n), ['One floor less', 'One floor more'])}<div class="step sw" role="group" aria-label="${t('Walls')}"><small>${t('Walls')}</small>${FINISHES.map(([s, i], k) => `<button data-x="fin" data-w="${i}" aria-pressed="${d.w === i}" aria-label="${t(s)}" title="${t(s)}"><i style="background:${SWATCH[k]}"></i></button>`).join('')}</div>${villa ? `<button class="btn" data-x="pool" aria-pressed="${d.pool}">${t('Pool')}</button>` : ''}<button class="btn" data-x="view">${t('See the view')}</button><button class="btn" data-x="walk">${t('Walk here')}</button><button class="btn ph" data-act="enquire">${t('Enquire')}</button><span class="soft fineprint">${t('Example design, not included in the plot price.')}</span>`;
    const x = $('#xbar'); $$(':scope > :not(strong):not([data-x=back])', x).forEach(n => n.remove()); $('strong', x).insertAdjacentHTML('afterend', html); $('#live').textContent = `${nm}, ${heightName(d.n)}`; this.a.sync();
  }
  clearDesign() { if (!S.design) return; S.design = null; this.w.setDesign(null); this.refreshSpots(); this.a.url(); }
  selected(p) { if (S.design && S.design.id !== p?.id) this.clearDesign(); this.refreshSpots(); this.boxes = null; this.menu(false); if (p) this.hint(true); }
  /* what a shared link asked for */
  restore() { if (S.time != null) this.clock(true, true); else if (!$('#tbar').hidden) this.clock(false); const d = S.design; if (d && S.sel === d.id) { const p = S.byId.get(d.id); if (p.condition === 'Ready') S.design = null; else { d.k = Math.min(d.k, DESIGNS[p.district].length - 1); d.n = Math.max(1, Math.min(p.storeys, d.n)); if (!FINISHES.some(f => f[1] === d.w)) d.w = 0; this.apply(); } } }
  /* ---------- 6. time of day ---------- */
  clock(on, quiet) { const n = $('#tbar'); this.menu(false); n.hidden = !on; this.boxes = null; if (on) { this.time(S.time ?? { day: 11, dusk: 17.25, night: 20.5 }[S.light]); if (!quiet) { if (S.dim === '2d') { S.dim = '3d'; this.a.sync(); } $('#hours').focus({ preventScroll: true }); } } else { S.time = null; this.w.setLight(S.light); this.a.url(); this.a.sync(); } }
  time(h) { S.time = Math.max(6, Math.min(21, h)); const r = $('#hours'); r.value = S.time; r.setAttribute('aria-valuetext', clock(S.time)); $('#hourv').textContent = clock(S.time); r.style.setProperty('--v', (S.time - 6) / 15 * 100 + '%'); this.w.setTime(S.time); S.light = S.time < 16 && S.time > 7.5 ? 'day' : S.time > 18.4 ? 'night' : 'dusk'; clearTimeout(this.ut); this.ut = setTimeout(() => this.a.url(), 300); this.a.lit(); }
  /* ---------- 7. measure ---------- */
  measure() { this.enter('measure', t('Measure'), `<span id="mtext">${t('Tap two points on the ground.')}</span><button class="btn" data-x="clearm" hidden>${t('Start again')}</button>`, { say: t('With the keyboard: move with the arrows, press Enter to set a point in the middle of the map.') }); this.pts = []; this.w.setRoute(null); $('#mlabel').hidden = true; if (document.activeElement?.closest('#xbar')) $('#maphit').focus({ preventScroll: true }); }
  tap(x, y) { // true when a tap on the map was used up here
    if (this.mode === 'measure') { const g = this.w.groundAt(x, y); if (!g) return true; if (this.pts.length === 2) this.pts = []; this.pts.push(g); const b = $('#xbar [data-x=clearm]'); b.hidden = false; if (this.pts.length === 1) { { const q = Math.max(.8, (this.w.cam.d || 200) * .008); this.w.setRoute([g, [g[0] + q, g[1]]], q); } $('#mlabel').hidden = true; $('#mtext').textContent = t('Now tap the second point.'); } else { const [a, c] = this.pts, m = Math.hypot(a[0] - c[0], a[1] - c[1]), s = `${m.toFixed(1)} m (${num(m * 3.28084)} ft)`; this.w.setRoute(this.pts, Math.max(.5, Math.min(4, (this.w.cam.d || 200) * .005))); $('#mtext').textContent = $('#mlabel').textContent = $('#live').textContent = s; this.m = m; } this.w.moved = true; return true; }
    if (this.mode === 'spot' || this.mode === 'route' || this.mode === 'design') return true; return false;
  }
  /* ---------- 8. walking routes ---------- */
  showRoute(to = 'beach') {
    const p = S.byId.get(S.sel), w = this.w; if (!p) return; const T = [['beach', 'Beach', p.beach_m], ['clubhouse', 'Clubhouse', p.clubhouse_m]], r = route(p, to); if (!r) return this.a.toast(t('No street route found.'));
    this.enter('route', t('On foot'), `<div class="seg" role="group" aria-label="${t('Walk to')}">${T.map(([k, s, m]) => `<button data-x="route" data-to="${k}" aria-pressed="${k === to}">${t(s)}, ${t('{n} min', { n: walk(m) })}</button>`).join('')}</div>`, { say: t('{n} min', { n: walk(T.find(x => x[0] === to)[2]) }) }); w.setGhost(null); this.r = r;
    const X = r.pts.map(q => q[0]), Z = r.pts.map(q => q[1]), a = [Math.min(...X), Math.max(...X)], b = [Math.min(...Z), Math.max(...Z)]; const d = Math.max(150, Math.max((a[1] - a[0]) / Math.min(1.5, w.W / w.H), b[1] - b[0]) * 1.9 + 60); w.setRoute(r.pts, Math.max(1.7, d * .0075)); w.fly({ t: [(a[0] + a[1]) / 2, 0, (b[0] + b[1]) / 2], d, yaw: 0, p: .95, free: true }, 1600); $(`#xbar [data-to=${to}]`)?.focus({ preventScroll: true });
  }
  /* ---------- 9. guided tour ---------- */
  tour(i, keep) {
    const T = TOURS; if (i < 0) i = 0; if (i >= T.length) return this.exit(); if (S.sel) this.a.deselect(); if (this.mode !== 'tour') this.paused = reduced(); const [name, text, cam] = T[i], w = this.w, f = document.activeElement?.dataset?.x; this.ti = i;
    this.enter('tour', S.cfg.districts[name] ? L(district(name)) : t(name), `<span>${t(text)}</span><div class="step"><button data-x="prev" aria-label="${t('Previous stop')}" ${i ? '' : 'disabled'}>‹</button><b>${i + 1} / ${T.length}</b><button data-x="next" aria-label="${t(i === T.length - 1 ? 'Finish the tour' : 'Next stop')}">›</button></div><button class="btn" data-x="pause">${t(this.paused ? 'Play' : 'Pause')}</button>`, { say: t(text) }); $('#tour').setAttribute('aria-pressed', 'true'); if (['prev', 'next', 'pause'].includes(f)) $(`#xbar [data-x=${f}]:not([disabled])`)?.focus({ preventScroll: true });
    clearTimeout(this.tourT); w.auto = this.paused ? 0 : .022; if (!keep) w.fly({ ...cam, d: cam.d * w.aspectK(), free: true }, 3800); if (!this.paused) this.tourT = setTimeout(() => { if (this.mode === 'tour') this.tour(this.ti + 1); }, 9000);
  }
  /* ---------- 10. first visit ---------- */
  hint(off) { const n = $('#hint'), H = [isPhone() ? 'Drag to move the map. Pinch to zoom.' : 'Drag to move the map. Scroll to zoom.', 'Tap any coloured plot to see its price and details.', 'Open Explore to walk around, design a home or change the time of day.']; if (off) { if (!n.hidden) { n.hidden = true; store.set('hints', 1); this.boxes = null; } return; } this.hi = n.hidden ? 0 : this.hi + 1; if (this.hi >= H.length) return this.hint(true); n.hidden = false; this.boxes = null; $('span', n).textContent = t(H[this.hi]); $('b', n).textContent = `${this.hi + 1} / 3`; $('[data-x=hint]', n).textContent = t(this.hi === 2 ? 'Done' : 'Next'); }
  firstVisit() { if (!this.inited && S.view === 'plan' && S.pane === 'map' && !S.sel && !this.mode && !store.get('hints', 0)) { this.inited = true; this.hint(); } }
  /* ---------- 11. save a picture ---------- */
  async save() {
    const w = this.w, p = S.byId.get(S.sel), W = isPhone() ? 1080 : 1920, H = Math.round(W * innerHeight / innerWidth), inside = this.mode === 'inside', im = new Image(); im.src = inside ? this.src : w.still(w.cam, w.tw ? S.light : w.L.name, W, H, w.mix); await im.decode(); const c = document.createElement('canvas'); c.width = inside ? im.width : W; c.height = inside ? im.height : H; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const k = c.width / 1920 * (isPhone() ? 1.7 : 1), s = [L(S.cfg.project), p?.id, S.design && p?.id === S.design.id ? t('example design') : inside ? t('example interior') : '', t('demo project, all details invented')].filter(Boolean).join(', '); g.font = `${24 * k}px Georgia, serif`; const tw = g.measureText(s).width; g.fillStyle = 'rgba(8,7,6,.72)'; g.fillRect(0, c.height - 52 * k, tw + 48 * k, 52 * k); g.fillStyle = '#efe5d0'; g.fillText(s, 24 * k, c.height - 18 * k);
    c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${S.cfg.project.name}${p ? ' ' + p.id : ''}.jpg`.toLowerCase().replace(/[^a-z0-9.]+/g, '-'); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); this.a.toast(t('Picture saved')); }, 'image/jpeg', .9);
  }
  /* ---------- 12. look inside ---------- */
  inside(r = 'living') { const p = S.byId.get(S.sel); if (!p) return; const R = [['living', 'Living'], ['kitchen', 'Kitchen'], ['dining', 'Dining'], ['study', 'Study']], box = $('#inside'), im = $('img', box); this.enter('inside', t('Example interior'), `<div class="seg" role="group" aria-label="${t('Room')}">${R.map(([k, s]) => `<button data-x="inside" data-r="${k}" aria-pressed="${k === r}">${t(s)}</button>`).join('')}</div><span class="soft fineprint">${t('Not included in the plot price.')}</span>`); box.hidden = false; this.src = `assets/inside/${r}.webp`; im.style.opacity = 0; im.onload = () => { im.style.opacity = 1; }; im.src = this.src; im.alt = t('Example interior') + ': ' + t(R.find(x => x[0] === r)[1]); this.pan = [50, 50]; im.style.objectPosition = '50% 50%'; $(`#xbar [data-r=${r}]`)?.focus({ preventScroll: true }); }
  insideDrag(el) { let P = null; const mv = (dx, dy) => { const a = Math.max(1, el.clientWidth), b = Math.max(1, el.clientHeight); this.pan = [Math.max(0, Math.min(100, this.pan[0] - dx / a * 130)), Math.max(0, Math.min(100, this.pan[1] - dy / b * 130))]; $('img', el).style.objectPosition = `${this.pan[0]}% ${this.pan[1]}%`; }; el.addEventListener('pointerdown', e => { P = [e.clientX, e.clientY]; try { el.setPointerCapture(e.pointerId); } catch { } }); el.addEventListener('pointermove', e => { if (!P) return; mv(e.clientX - P[0], e.clientY - P[1]); P = [e.clientX, e.clientY]; }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { P = null; }); }
}
const TOURS = [
  ['The bay', 'Four neighbourhoods around a sandy bay, with a pier in the middle.', { t: [0, 0, -120], d: 330, yaw: -.5, p: .3 }],
  ['LV', 'Villas around a still lagoon. The clubhouse sits on its own island.', { t: [-330, 3, -70], d: 235, yaw: .7, p: .36 }],
  ['PG', 'Family plots along the park, a short walk from the sand.', { t: [-90, 0, 0], d: 190, yaw: .35, p: .28 }],
  ['The park', 'Paths, shade and a play area run through the middle of the plan.', { t: [80, 0, 38], d: 120, yaw: -.35, p: .56 }],
  ['MC', 'Homes above shops and cafés, right on the water.', { t: [318, 3, -70], d: 220, yaw: -.4, p: .3 }]
];
