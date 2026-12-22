/* Turns the plot data into geometry: terrain, painted ground, villas, trees, lamps, skyline. */
import { S, footprint, local, corners } from './core.js';
import { lin, soup, lathe } from './gl.js';

export const B = { x: -560, y: -340, w: 1120, h: 640 };
const WL = -0.7;
let s = 1; const seed = n => { s = n >>> 0 || 1; }; const R = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rr = (a, b) => a + (b - a) * R();

/* ---------- distances ---------- */
function polyDist(poly, x, y) { let d = 1e9, inside = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, ay] = poly[j], [bx, by] = poly[i], ex = bx - ax, ey = by - ay, px = x - ax, py = y - ay, t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey || 1))), qx = px - t * ex, qy = py - t * ey; d = Math.min(d, qx * qx + qy * qy); if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside; } d = Math.sqrt(d); return inside ? -d : d; }
const lineDist = (pts, x, y) => { let d = 1e9; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))); d = Math.min(d, Math.hypot(x - ax - t * ex, y - ay - t * ey)); } return d; };
export function waterDist(x, y) { // negative in water; also returns terrain height
  let d = 1e9, h = 0;
  for (const w of S.site.waters) {
    let q; if (w.circle) { q = Math.hypot(x - w.circle[0], y - w.circle[1]) - w.circle[2]; for (const i of S.site.islands) q = Math.max(q, i[2] - Math.hypot(x - i[0], y - i[1])); } else q = polyDist(w.poly, x, y);
    d = Math.min(d, q); const hard = w.kind === 'marina' || w.kind === 'channel', a = hard ? 3 : 12, b = hard ? 1 : 3, t = Math.max(0, Math.min(1, (q + a) / (a + b))); h = Math.min(h, -3.4 + 3.4 * t * t * (3 - 2 * t));
  }
  return [d, h];
}
const inPlot = (x, y, m = 0) => S.plots.some(p => { const a = -p.geo.rot * Math.PI / 180, dx = x - p.geo.x, dy = y - p.geo.y, u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a); return Math.abs(u) < p.frontage_m / 2 + m && Math.abs(v) < p.depth_m / 2 + m; });
const onRoad = (x, y, m) => S.site.roads.some(r => lineDist(r.pts, x, y) < r.w / 2 + m);
const inSite = (x, y, m = 0) => S.site.amenities.some(a => a.w && Math.hypot(x - a.x, y - a.y) < Math.hypot(a.w, a.h) / 2 + m);

/* ---------- terrain mesh ---------- */
export function terrain() {
  const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
  const xs = [-9000, -5000, -3000, -2000, ...span(-1500, -640, 14), ...span(-560, 560, 280), ...span(640, 1500, 14), 2000, 3000, 5000, 9000];
  const zs = [-420, ...span(-340, 300, 160), 380, 600, 1200, 3000, 9000], v = [], nx = xs.length, nz = zs.length, idx = [];
  for (const z of zs) for (const x of xs) { const near = z < 120 && Math.abs(x) < 1600; const h = near ? waterDist(x, z)[1] : z < -250 ? -3.4 : 0; v.push(x, h, z); }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
  return { v: new Float32Array(v), i: new Uint32Array(idx) };
}
export function sdfData(w) { const h = Math.round(w * B.h / B.w), o = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const d = waterDist(B.x + (i + .5) / w * B.w, B.y + (j + .5) / h * B.h)[0]; o[j * w + i] = Math.max(0, Math.min(255, (d + 70) / 90 * 255)); } return { w, h, o }; }

/* ---------- painted ground ---------- */
const poly = (g, p) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); };
export function paintGround(width) {
  const c = document.createElement('canvas'); c.width = width; c.height = Math.round(width * B.h / B.w); const g = c.getContext('2d'), k = width / B.w; seed(7);
  g.scale(k, k); g.translate(-B.x, -B.y); g.fillStyle = '#b39a74'; g.fillRect(B.x, B.y, B.w, B.h); g.lineJoin = g.lineCap = 'round';
  for (let i = 0; i < 500; i++) { g.globalAlpha = .05; g.fillStyle = R() > .5 ? '#8f774f' : '#d1b98f'; g.beginPath(); g.ellipse(rr(B.x, B.x + B.w), rr(B.y, B.y + B.h), rr(10, 60), rr(6, 28), R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1;
  const { site } = S, sea = site.waters[0].poly, lag = site.waters[1].circle;
  poly(g, sea); g.strokeStyle = '#dcc79f'; g.lineWidth = 34; g.stroke(); g.fillStyle = '#c9b68f'; g.fill();
  g.fillStyle = '#e0cca4'; site.beaches.forEach(b => { poly(g, b); g.fill(); });
  g.beginPath(); g.arc(lag[0], lag[1], 151, 0, 7); g.fillStyle = '#a58f69'; g.fill(); g.beginPath(); g.arc(lag[0], lag[1], 98, 0, 7); g.fillStyle = '#dcc79d'; g.fill();
  const lawn = (p, col = '#55652f') => { poly(g, p); g.fillStyle = col; g.fill(); g.save(); g.clip(); const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); for (let i = 0; i < (x1 - x0) * (y1 - y0) / 34; i++) { g.globalAlpha = .16; g.fillStyle = R() > .5 ? '#7b8a3f' : '#394a22'; g.beginPath(); g.ellipse(rr(x0, x1), rr(y0, y1), rr(1, 6), rr(1, 4), R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; g.restore(); };
  site.parks.forEach(p => lawn(p.poly));
  // quay paving round the marina
  poly(g, site.waters[3].poly); g.strokeStyle = '#cdbd9f'; g.lineWidth = 15; g.stroke(); poly(g, site.waters[4].poly); g.lineWidth = 12; g.stroke();
  site.amenities.filter(a => a.w).forEach(a => { g.save(); g.translate(a.x, a.y); g.rotate(a.rot * Math.PI / 180); g.fillStyle = '#cbb892'; g.fillRect(-a.w / 2, -a.h / 2, a.w, a.h); if (a.id === 'school') { g.fillStyle = '#5f7034'; g.fillRect(-a.w / 2 + 6, 4, 46, 20); g.strokeStyle = '#e9e2cf'; g.lineWidth = .4; g.strokeRect(-a.w / 2 + 9, 6.5, 40, 15); } g.restore(); });
  // park paths
  g.strokeStyle = '#d6c6a4'; g.lineWidth = 3.2; for (const sd of [-1, 1]) for (const ph of [0, Math.PI]) { g.beginPath(); for (let i = 0; i <= 60; i++) { const th = sd * (1.4 + i / 60 * 20.6) * Math.PI / 180, r = 470 + Math.sin(i / 60 * 9 + ph) * 12; g[i ? 'lineTo' : 'moveTo'](r * Math.sin(th), -420 + r * Math.cos(th)); } g.stroke(); }
  g.beginPath(); for (let i = 0; i <= 50; i++) { const th = (-33 + 66 * i / 50) * Math.PI / 180; g[i ? 'lineTo' : 'moveTo'](335 * Math.sin(th), -420 + 335 * Math.cos(th)); } g.lineWidth = 6; g.strokeStyle = '#c9b48d'; g.stroke();
  // roads: pavement, asphalt, markings
  const road = (r, extra, col, dash) => { poly(g, r.pts); g.lineWidth = dash ? extra : r.w + extra; g.strokeStyle = col; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
  site.roads.forEach(r => road(r, 4.4, '#cbbb9b')); site.roads.forEach(r => road(r, 0, '#4c4943')); g.lineCap = 'butt';
  site.roads.forEach(r => r.w >= 9 && r.w < 14 && road(r, .22, '#cfc7b4', [3, 5])); site.roads.filter(r => r.w === 14).forEach(r => road(r, 2.6, '#5d6b34', [1, 0])); site.roads.filter(r => r.w > 20).forEach(r => { road(r, 3, '#8f7d5c', [1, 0]); });
  // plots
  for (const p of S.plots) {
    const w = p.frontage_m, d = p.depth_m, built = p.condition === 'Ready'; seed(p.geo.x * 91 + p.geo.y * 17 + 5000); g.save(); g.translate(p.geo.x, p.geo.y); g.rotate(p.geo.rot * Math.PI / 180);
    if (p.condition === 'Infrastructure in progress') { g.fillStyle = '#9c8059'; g.fillRect(-w / 2, -d / 2, w, d); g.strokeStyle = '#7d6442'; g.lineWidth = .7; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-w / 2, rr(-d / 2, d / 2)); g.lineTo(w / 2, rr(-d / 2, d / 2)); g.stroke(); } }
    else if (built && p.district !== 'MC') { g.fillStyle = '#60712f'; g.fillRect(-w / 2, -d / 2, w, d); const f = p.geo.front, fp = footprint(p); g.fillStyle = '#d5c7a8'; g.fillRect(-w / 2 + 1, f > 0 ? d / 2 - p.setbacks_m.front : -d / 2, w * .42, p.setbacks_m.front); g.fillRect(-fp.w / 2 - 1.4, fp.y - fp.d / 2 - 2.6, fp.w + 2.8, fp.d + 5.2); }
    else { g.fillStyle = p.district === 'MC' ? '#bfae8d' : '#c4ac82'; g.fillRect(-w / 2, -d / 2, w, d); for (let i = 0; i < 26; i++) { g.globalAlpha = .12; g.fillStyle = R() > .5 ? '#a48a60' : '#dcc7a0'; g.beginPath(); g.ellipse(rr(-w / 2, w / 2), rr(-d / 2, d / 2), rr(1, 5), rr(1, 3), 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
    g.restore();
  }
  return c;
}

/* ---------- lamps ---------- */
export function lamps() {
  const o = [];
  for (const r of S.site.roads) {
    const step = r.w > 20 ? 46 : r.w === 14 ? 24 : 25; let acc = step / 2, side = 1;
    for (let i = 1; i < r.pts.length; i++) { const [ax, ay] = r.pts[i - 1], [bx, by] = r.pts[i], l = Math.hypot(bx - ax, by - ay); while (acc < l) { const t = acc / l, nx = -(by - ay) / l, ny = (bx - ax) / l, off = r.w / 2 + 1.4, x = ax + (bx - ax) * t + nx * off * side, y = ay + (by - ay) * t + ny * off * side; if (Math.abs(x) < 900 && !onRoad(x, y, .3) && waterDist(x, y)[0] > 1) o.push([x, y, Math.atan2(ny * -side, nx * -side)]); side = -side; acc += step; } acc -= l; }
  }
  for (let i = -6; i <= 6; i++) { const th = i * 4.6 * Math.PI / 180; o.push([332 * Math.sin(th), -420 + 332 * Math.cos(th), 0, 1]); }
  for (const p of S.site.piers) for (let y = -p.h / 2 + 4; y < p.h / 2; y += 15) o.push([p.x + p.w / 2 - .3, p.y + y, 0, 1]);
  for (let a = 0; a < 6.2; a += .52) o.push([S.site.islands[0][0] + 27 * Math.cos(a), S.site.islands[0][1] + 27 * Math.sin(a), 0, 1]);
  return o;
}
export function paintGlow(L, width) {
  const c = document.createElement('canvas'); c.width = width; c.height = Math.round(width * B.h / B.w); const g = c.getContext('2d'), k = width / B.w; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighter'; g.scale(k, k); g.translate(-B.x, -B.y);
  const spot = (x, y, r, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(.35, `rgba(255,255,255,${a * .42})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  L.forEach(l => spot(l[0], l[1], l[3] ? 11 : 17, l[3] ? .4 : .55)); S.plots.filter(p => p.condition === 'Ready').forEach(p => spot(p.geo.x, p.geo.y, Math.max(p.frontage_m, p.depth_m) * .8, .42)); spot(S.site.islands[0][0], S.site.islands[0][1], 40, .7);
  return c;
}

/* ---------- composite meshes ---------- */
export function palm() {
  const q = soup(), n = 5, bark = [.30, .22, .14]; let prev = null;
  for (let k = 0; k <= 4; k++) { const y = k / 4, r = .028 - .012 * y + (k ? 0 : .012), bx = .06 * y * y, ring = Array.from({ length: n }, (_, i) => [bx + r * Math.cos(i / n * 6.283), y, r * Math.sin(i / n * 6.283)]); if (prev) for (let i = 0; i < n; i++) q.quad(prev[i], prev[(i + 1) % n], ring[(i + 1) % n], ring[i], bark); prev = ring; }
  const dark = [.028, .052, .018], mid = [.072, .118, .034], tip = [.16, .19, .06];
  for (let i = 0; i < 13; i++) {
    const up = i % 3, a = i / 13 * 6.283 + up * .3, len = .46 - up * .05, rise = [.05, .14, .24][up], ca = Math.cos(a), sa = Math.sin(a), pt = (t, w, dy) => [.06 + ca * len * t - sa * w, 1 + rise * Math.sin(t * 2.1) - .42 * t * t * (1.15 - rise) + dy, sa * len * t + ca * w];
    const T = [0, .3, .65, 1], W = [.012, .075, .062, .004];
    for (let k = 0; k < 3; k++) for (const sd of [-1, 1]) { const c0 = k ? mid : dark, c1 = k === 2 ? tip : mid; q.quad(pt(T[k], 0, 0), pt(T[k + 1], 0, 0), pt(T[k + 1], sd * W[k + 1], -.045), pt(T[k], sd * W[k], -.03), [c0, c1, c1, c0]); }
  }
  return q.v;
}
export function tree() {
  const q = soup(), n = 7; for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283, b = (i + 1) / 4 * 6.283; q.quad([.035 * Math.cos(a), 0, .035 * Math.sin(a)], [.035 * Math.cos(b), 0, .035 * Math.sin(b)], [.02 * Math.cos(b), .45, .02 * Math.sin(b)], [.02 * Math.cos(a), .45, .02 * Math.sin(a)], [.2, .14, .09]); }
  seed(31); const rings = [[.0, .30], [.27, .4], [.42, .58], [.36, .8], [.0, 1]].map(([r, y], k) => Array.from({ length: n }, (_, i) => { const a = (i + (k % 2) * .5) / n * 6.283, f = r * rr(.82, 1.15); return [f * Math.cos(a), y + rr(-.03, .03), f * Math.sin(a)]; }));
  const col = [[.026, .044, .015], [.045, .072, .022], [.07, .10, .03], [.095, .125, .04]];
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) q.quad(rings[k][i], rings[k][(i + 1) % n], rings[k + 1][(i + 1) % n], rings[k + 1][i], col[k]);
  return q.v;
}
export function yacht() {
  const q = soup(), st = [[-.5, .115, .10], [-.2, .13, .105], [.15, .115, .12], [.38, .06, .14], [.52, .002, .16]], hull = [.85, .83, .78];
  for (let i = 0; i < st.length - 1; i++) { const [x0, w0, h0] = st[i], [x1, w1, h1] = st[i + 1]; for (const sd of [-1, 1]) q.quad([x0, -.03, sd * w0 * .55], [x1, -.03, sd * w1 * .4], [x1, h1, sd * w1], [x0, h0, sd * w0], hull); q.quad([x0, h0, -w0], [x1, h1, -w1], [x1, h1, w1], [x0, h0, w0], [.5, .33, .19]); }
  q.quad([-.5, -.03, -.063], [-.5, -.03, .063], [-.5, .1, .115], [-.5, .1, -.115], hull); q.box(-.1, .1, 0, .46, .07, .17, [.04, .05, .06]); q.box(-.1, .17, 0, .5, .015, .19, hull); q.box(-.16, .185, 0, .24, .055, .13, [.05, .06, .07]); q.box(-.18, .24, 0, .3, .012, .15, hull); return q.v;
}
export function car() { // unit length along x, painted body, dark glass
  const q = soup(), g = [.05, .06, .07], k = [.03, .03, .03], P = [1, 1, 1], prof = [[-.5, .15], [-.49, .40], [-.40, .46], [.20, .47], [.44, .38], [.5, .28], [.5, .15]], W = .2;
  for (let i = 0; i < prof.length; i++) { const [x0, y0] = prof[i], [x1, y1] = prof[(i + 1) % prof.length]; q.quad([x0, y0 * .5, W], [x0, y0 * .5, -W], [x1, y1 * .5, -W], [x1, y1 * .5, W], P); if (i > 0 && i < prof.length - 1) for (const s of [-1, 1]) q.tri([prof[0][0], prof[0][1] * .5, s * W], [x0, y0 * .5, s * W], [x1, y1 * .5, s * W], P, [0, 0, s]); }
  const a = [[-.42, .23], [-.30, .335], [.02, .34], [.20, .235]], w = .165; for (let i = 0; i < 3; i++) q.quad([a[i][0], a[i][1], W * .95 - (i ? .035 : 0)], [a[i][0], a[i][1], -W * .95 + (i ? .035 : 0)], [a[i + 1][0], a[i + 1][1], -W * .95 + (i < 2 ? .035 : 0)], [a[i + 1][0], a[i + 1][1], W * .95 - (i < 2 ? .035 : 0)], i === 1 ? P : g);
  for (const s of [-1, 1]) { q.quad([a[0][0], a[0][1], s * W * .95], [a[1][0], a[1][1], s * w * .94], [a[2][0], a[2][1], s * w * .94], [a[3][0], a[3][1], s * W * .95], g); for (const x of [-.31, .32]) for (let i = 0; i < 9; i++) { const u = i / 9 * 6.283, v = (i + 1) / 9 * 6.283, z = s * (W + .004); q.tri([x, .075, z], [x + .075 * Math.cos(u), .075 + .075 * Math.sin(u), z], [x + .075 * Math.cos(v), .075 + .075 * Math.sin(v), z], k, [0, 0, s]); } }
  q.box(.49, .15, .13, .03, .03, .09, [1.4, 1.3, 1.1]); q.box(.49, .15, -.13, .03, .03, .09, [1.4, 1.3, 1.1]); q.box(-.49, .16, .13, .03, .03, .09, [.6, .02, .02]); q.box(-.49, .16, -.13, .03, .03, .09, [.6, .02, .02]); return q.v;
}
export const prims = { box: () => { const q = soup(); q.box(0, 0, 0, 1, 1, 1); return q.v; }, cyl: () => lathe([[0, 0], [.5, 0], [.5, 1], [0, 1]], 40), dome: () => lathe([[.5, 0], [.483, .26], [.433, .5], [.353, .707], [.25, .866], [.13, .966], [0, 1]], 28), cone: () => lathe([[.5, 0], [0, 1]], 8, false) };

/* ---------- everything that stands on the ground ---------- */
const C = { white: '#e6dccb', stone: '#c4b59c', bronze: '#4a3826', dark: '#2a241c', slab: '#d9ccb4', wood: '#8a6239', conc: '#9d968a', gold: '#d9b36a' }, K = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, lin(v)]));
export function populate(density) {
  const I = { box: [], cyl: [], dome: [], cone: [], palm: [], tree: [], yacht: [], car: [] }, heights = new Map();
  const put = (k, x, y, z, w, h, d, rot, col, mat = 0) => I[k].push(x, y, z, w, h, d, rot, ...col, mat);
  const on = (p, inst = 'box') => (lx, y, lz, w, h, d, col, mat) => { const [x, z] = local(p, lx, lz); put(inst, x, y, z, w, h, d, p.geo.rot * Math.PI / 180, col, mat); };
  const palmAt = (x, z, h = rr(7, 11)) => { const [d, y] = waterDist(x, z); if (d > 1.5) put('palm', x, y - .05, z, h, h, h, R() * 6.28, [rr(.85, 1.15), rr(.9, 1.1), 1], 3); };
  const treeAt = (x, z, h = rr(4, 7.5)) => put('tree', x, 0, z, h * rr(.9, 1.3), h, h * rr(.9, 1.3), R() * 6.28, [rr(.8, 1.25), rr(.85, 1.1), .9], 3);

  for (const p of S.plots) {
    seed(p.geo.x * 131 + p.geo.y * 57 + 9000); const b = on(p), f = footprint(p), fr = p.geo.front, w = f.w, d = f.d, y0 = f.y, back = -fr, H = p.district === 'MC' ? 4 : 3.6, flip = R() > .5 ? 1 : -1; let top = 0;
    if (p.condition === 'Ready' && p.district === 'MC') {
      b(0, 0, y0, w, .4, d, K.stone); b(0, .4, y0, w - 1.6, 4.6, d - 1.6, K.white, 1); b(0, 5, y0, w + 1.6, .5, d + 1.6, K.white);
      for (let i = 0; i < p.storeys - 1; i++) { const y = 5.5 + i * H, sh = (i % 2 ? .6 : -.6) * flip; b(sh, y, y0, w - 4, H - .4, d - 4, K.white, 1); b(sh, y + H - .4, y0, w - 1.6, .4, d - 1.6, K.slab); }
      top = 5.5 + (p.storeys - 1) * H; b(flip * (w / 2 - 3.2), 0, y0, 5, top + 2.4, 7, K.stone); b(-flip * w * .16, top, y0, w * .4, 2.6, d * .4, K.bronze); for (let i = 0; i < 9; i++) b(-w / 2 + 1 + i * (w - 2) / 8, .4, y0 + back * (d / 2 + .4), .3, 4.6, .5, K.bronze); top += 2.6;
    } else if (p.condition === 'Ready') {
      const th = p.district === 'TH', n = p.storeys; b(0, 0, y0, w + 1, .3, d + 1, K.stone);
      b(0, .3, y0, w - 1, 3.1, d - 1, K.white, 1); b(flip * w * .31, .3, y0 - back * .3, w * .36, 6.7, d * .98, K.white); b(-flip * w * .12, 3.4, y0 + back * .5, w * .8, .42, d + 1.8, K.slab);
      if (!th) b(-flip * w * .42, .3, y0 + fr * d * .2, w * .1, 3.1, d * .5, K.stone);
      b(-flip * w * .1, 3.82, y0 + fr * d * .06, w * .74, 2.9, d * .76, K.white, 1); b(-flip * w * .08, 6.72, y0 + fr * d * .04, w * .9, .45, d * .92, K.white); for (let i = 0; i < 7; i++) b(-flip * w * .1 - w * .34 + i * w * .68 / 6, 3.82, y0 + back * (d * .33), .18, 2.9, .5, K.bronze);
      top = 7.2; for (let i = 2; i < n; i++) { const q = i === 2 ? .52 : .4; b(flip * w * .06, top, y0 + fr * d * .1, w * q, 2.9, d * q, K.white, 1); b(flip * w * .06, top + 2.9, y0 + fr * d * .1, w * q + 1.8, .38, d * q + 1.8, K.slab); top += 3.3; }
      if (!th) { const py = y0 + back * (d / 2 + (p.setbacks_m.rear) * .55); b(flip * w * .08, 0, py, w * .5, .14, 3.6, K.slab); b(flip * w * .08, .06, py, w * .5 - .8, .14, 2.8, lin('#2c8f99'), 4); }
      for (const sd of [-1, 1]) b(sd * (p.frontage_m / 2 - .25), 0, 0, .3, 1.5, p.depth_m - .6, K.stone); b(flip * p.frontage_m * .22, 0, fr * (p.depth_m / 2 - .3), p.frontage_m * .5, 1.5, .3, K.stone);
      for (let i = 0; i < (th ? 2 : 5); i++) { const [x, z] = local(p, (R() > .5 ? 1 : -1) * (p.frontage_m / 2 - 1.8), rr(-.46, .46) * p.depth_m); R() > .4 ? palmAt(x, z, rr(6, 9)) : treeAt(x, z, rr(3, 5)); }
    } else if (p.condition === 'Under construction') {
      const n = 1 + Math.floor(R() * (p.storeys - .4)); for (let i = 0; i <= n; i++) { b(0, i * H, y0, w, .34, d, K.conc); if (i < n) for (let a = 0; a < 4; a++) for (let c = 0; c < 4; c++) if (a % 3 === 0 || c % 3 === 0) b((a / 3 - .5) * (w - 1), i * H + .3, y0 + (c / 3 - .5) * (d - 1), .5, H - .3, .5, K.conc); } b(w * .2, 0, y0, 3.4, n * H + 1.6, 4, K.conc); top = n * H + 1.6;
      if (p.district === 'MC' || R() > .72) { const cx = -w / 2 - 1.5, cH = top + 15; b(cx, 0, y0, .9, cH, .9, lin('#c98f34')); b(cx + 9, cH - 1.6, y0, 30, .8, .8, lin('#c98f34')); b(cx - 4.4, cH - 2.8, y0, 2, 2, 1.6, K.conc); }
      for (const sd of [-1, 1]) b(sd * (p.frontage_m / 2 - .3), 0, 0, .12, 2, p.depth_m - 1, lin('#a0947e')); b(0, 0, fr * (p.depth_m / 2 - .3), p.frontage_m - 1, 2, .12, lin('#a0947e'));
    } else if (p.condition === 'Infrastructure in progress') { for (let i = 0; i < 3; i++) { const [x, z] = local(p, rr(-.35, .35) * p.frontage_m, rr(-.3, .3) * p.depth_m); put('cone', x, 0, z, rr(4, 7), rr(1, 1.9), rr(4, 7), 0, lin('#a98a5e')); } b(rr(-.2, .2) * p.frontage_m, .1, 0, 1, .8, p.depth_m * .4, lin('#6d7a7c')); }
    heights.set(p.id, top);
  }

  // clubhouse on its island: stacked round terraces under wide roofs
  { const [cx, cz] = S.site.islands[0], c = (y, r, h, col, mat) => put('cyl', cx, y, cz, 2 * r, h, 2 * r, 0, col, mat); c(0, 22.5, .5, K.stone); c(.5, 13, 5, K.white, 1); c(5.35, 18.6, .16, lin('#ffd9a0'), 2); c(5.5, 19.4, .75, K.white); c(6.25, 9, 3.5, K.white, 1); c(9.6, 12.4, .14, lin('#ffd9a0'), 2); c(9.75, 13, .6, K.white); put('dome', cx, 10.35, cz, 13, 3.2, 13, 0, K.gold); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283; put('box', cx + 17.6 * Math.cos(a), .5, cz + 17.6 * Math.sin(a), .42, 5, .42, a, K.bronze); }
    for (let i = 0; i < 15; i++) { const a = 1.9 + i * .165; put('box', cx + 25.2 * Math.cos(a), .02, cz + 25.2 * Math.sin(a), 4.6, .22, 4.4, a, lin('#2c8f99'), 4); } for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; if (a < 1.8 || a > 4.3) palmAt(cx + rr(25, 28) * Math.cos(a), cz + rr(25, 28) * Math.sin(a), rr(7, 10)); } heights.set('clubhouse', 13); }
  // causeway bridge over the lagoon
  { const r = S.site.roads[8].pts, [ax, ay] = r[0], [bx, by] = r[1], a = Math.atan2(by - ay, bx - ax), l = 78, sx = ax + Math.cos(a) * 44, sy = ay + Math.sin(a) * 44; put('box', sx, -1.1, sy, l, 1.3, 7.4, a, K.slab); for (const sd of [-1, 1]) put('box', sx - Math.sin(a) * 3.5 * sd, .2, sy + Math.cos(a) * 3.5 * sd, l, .9, .16, a, K.bronze); for (let i = -2; i <= 2; i++) put('box', sx + Math.cos(a) * i * 13, -4, sy + Math.sin(a) * i * 13, 1.2, 3.2, 6, a, K.stone); }
  // mosque and school: simple placeholder volumes on their reserved sites
  { const m = S.site.amenities.find(a => a.id === 'mosque'), g = { geo: m }, b = on(g), y = on(g, 'cyl'), dm = on(g, 'dome'); b(0, 0, 2, 26, 1, 26, K.stone); b(0, 1, 4, 19, 8, 19, K.white); b(0, 9, 4, 20, .6, 20, K.stone); y(0, 9.6, 4, 12, 2.4, 12, K.white); dm(0, 12, 4, 12.6, 7.4, 12.6, K.gold); for (const sd of [-1, 1]) dm(sd * 7, 9.6, -3, 4, 2.6, 4, K.white); y(14, 0, -9, 3.4, 22, 3.4, K.white); y(14, 22, -9, 4.6, .7, 4.6, K.stone); y(14, 22.7, -9, 2.4, 6, 2.4, K.white); dm(14, 28.7, -9, 2.8, 3.4, 2.8, K.gold); b(0, 1, -6.2, 15, 5.6, 1.2, K.stone);
    const sc = { geo: S.site.amenities.find(a => a.id === 'school') }, t = on(sc); t(-6, 0, -13, 62, 7.4, 13, K.white); t(-6, 1.2, -6.3, 58, 2.1, .3, K.white, 1); t(-6, 4.7, -6.3, 58, 1.9, .3, K.white, 1); t(-6, 7.4, -13, 64, .5, 15, K.stone); t(30, 0, 6, 17, 8.4, 28, K.stone); t(30, 8.4, 6, 18.4, .5, 29.4, K.white); }
  // entrance gate
  for (const sd of [-1, 1]) { put('box', sd * 13, 0, 214, 3, 9, 3, 0, K.stone); put('box', sd * 22, 0, 214, 15, 3.4, 1.2, 0, K.stone); } put('box', 0, 8.6, 214, 32, 1, 5, 0, K.white); put('box', 0, 8.45, 214, 30, .14, 4, 0, lin('#ffd9a0'), 2);
  // piers, quay edges, boats
  for (const p of S.site.piers) { if (p.kind === 'pavilion') { put('box', p.x, -.3, p.y, p.w, .7, p.h, 0, K.wood); put('box', p.x, 4.6, p.y, p.w - 2, .4, p.h - 2, 0, K.white); put('box', p.x, 4.45, p.y, p.w - 4, .12, p.h - 4, 0, lin('#ffd9a0'), 2); for (const a of [-1, 1]) for (const c of [-1, 1]) put('box', p.x + a * (p.w / 2 - 2.4), .4, p.y + c * (p.h / 2 - 2.4), .35, 4.2, .35, 0, K.bronze); } else put('box', p.x, -.35, p.y, p.w, .6, p.h, 0, K.wood); for (let z = -p.h / 2; z <= p.h / 2; z += 10) for (const sd of [-1, 1]) put('box', p.x + sd * p.w / 2, -3.4, p.y + z, .35, 3.6, .35, 0, K.bronze); }
  { const q = (x0, y0, x1, y1) => put('box', (x0 + x1) / 2, -3.4, (y0 + y1) / 2, Math.abs(x1 - x0) + 1.6, 3.75, Math.abs(y1 - y0) + 1.6, 0, K.slab); const [a, , c] = S.site.waters[3].poly, [e, , g] = S.site.waters[4].poly; q(a[0], a[1], a[0], c[1]); q(c[0], a[1], c[0], c[1]); q(a[0], c[1], c[0], c[1]); q(a[0], a[1], e[0], a[1]); q(g[0], a[1], c[0], a[1]); q(e[0], -246, e[0], a[1]); q(g[0], -246, g[0], a[1]); }
  seed(77); for (const p of S.site.piers.filter(p => p.kind === 'jetty')) for (let z = -p.h / 2 + 7; z < p.h / 2 - 8; z += 11.5) for (const sd of [-1, 1]) if (R() > .2) { const l = rr(11, 18); put('yacht', p.x + sd * (p.w / 2 + l * .53), WL, p.y + z, l, l * .95, l, sd > 0 ? 0 : Math.PI, [1, 1, 1], 0); }
  for (const [x, z, l, r] of [[-70, -255, 26, .5], [130, -300, 34, 2.7], [344, -232, 22, -1.5], [-240, -330, 20, .1], [60, -430, 38, 3]]) put('yacht', x, WL, z, l, l, l, r, [1, 1, 1], 0);
  // beach parasols and loungers
  for (let i = 0; i < 44 * density + 8; i++) { const th = rr(-31, 31) * Math.PI / 180, r = rr(306, 326), x = r * Math.sin(th), z = -420 + r * Math.cos(th); if (Math.abs(x) < 8) continue; put('cone', x, 2, z, 3.2, .8, 3.2, 0, lin(R() > .3 ? '#f0e4cc' : '#c89f5b')); put('box', x, 0, z, .12, 2.2, .12, 0, K.wood); for (const sd of [-1, 1]) put('box', x + sd * 1.3, 0, z - .4, .7, .45, 2, -th, K.white); }
  // planting: follows the parks, the boulevard, the beach road and the lagoon
  seed(5); const row = (r0, a, b, step, k) => { for (let l = a * r0 * Math.PI / 180; l < b * r0 * Math.PI / 180; l += step) { const th = l / r0, x = r0 * Math.sin(th), z = -420 + r0 * Math.cos(th); if (!onRoad(x, z, 1.5) && !inPlot(x, z, .5)) k(x, z); } };
  const g = 1 / Math.max(.45, density); row(336.5, -33, 33, 9 * g, palmAt); row(452, -22, 22, 10 * g, palmAt); row(488, -22, 22, 10 * g, palmAt); row(320, -33, 33, 17 * g, (x, z) => palmAt(x + rr(-4, 4), z + rr(-5, 5)));
  for (let z = -70; z < 222; z += 9 * g) for (const sd of [-1, 1]) { const x = sd * 10.2; if (!S.site.roads.some(r => r.w !== 14 && lineDist(r.pts, x, z) < r.w / 2 + 1.5)) palmAt(x, z, 11); }
  { const [lx, lz] = S.site.waters[1].circle; for (let a = 0; a < 6.283; a += .1 * g) { const x = lx + 94 * Math.cos(a), z = lz + 94 * Math.sin(a); if (!onRoad(x, z, 2)) palmAt(x, z, rr(6, 9)); const x2 = lx + 156 * Math.cos(a), z2 = lz + 156 * Math.sin(a); if (!onRoad(x2, z2, 2) && !inPlot(x2, z2, 2) && waterDist(x2, z2)[0] > 6) R() > .5 ? palmAt(x2, z2) : treeAt(x2, z2); } }
  for (const pk of S.site.parks) { if (pk.name === 'Clubhouse island') continue; const xs = pk.poly.map(q => q[0]), ys = pk.poly.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); for (let i = 0; i < (x1 - x0) * (y1 - y0) / 95 * density; i++) { const x = rr(x0, x1), z = rr(y0, y1); if (polyDist(pk.poly, x, z) < -2.5 && !onRoad(x, z, 2)) R() > .32 ? treeAt(x, z) : palmAt(x, z); } }
  for (let i = 0; i < 1000 * density; i++) { const x = rr(-555, 555), z = rr(-228, 222); if (!onRoad(x, z, 4) && !inPlot(x, z, 3) && !inSite(x, z, 1) && waterDist(x, z)[0] > 9) R() > .5 ? treeAt(x, z, rr(3, 6)) : palmAt(x, z); }
  // street lamps
  const L = lamps(); for (const [x, y, a, low] of L) { const h = low ? 3.2 : 7; put('box', x, 0, y, .16, h, .16, 0, K.dark); if (low) put('box', x, h, y, .5, .3, .5, 0, lin('#ffd9a0'), 2); else { put('box', x + Math.cos(a) * .9, h, y + Math.sin(a) * .9, 2, .1, .12, a, K.dark); put('box', x + Math.cos(a) * 1.6, h - .12, y + Math.sin(a) * 1.6, .8, .1, .3, a, lin('#ffd9a0'), 2); } }
  // parked cars
  const cars = ['#e8e4da', '#24211d', '#8d8a83', '#6b2f24', '#c2b59b'].map(lin); for (const r of S.site.roads.filter(r => r.w >= 9 && r.w < 12)) for (let i = 1; i < r.pts.length; i += 3) if (R() > .45) { const [ax, ay] = r.pts[i - 1], [bx, by] = r.pts[i], a = Math.atan2(by - ay, bx - ax), t = R(), o = r.w / 2 - 1.4, x = ax + (bx - ax) * t - Math.sin(a) * o, z = ay + (by - ay) * t + Math.cos(a) * o, c = cars[Math.floor(R() * 5)]; if (Math.abs(x) > 540) continue; put('car', x, .02, z, 4.6, 4.6, 4.6, a, c); }
  // the quiet neighbourhood across the highway, and a distant invented skyline
  seed(12);
  for (let i = 0; i < 520 * Math.max(.5, density); i++) { const x = Math.round(rr(-1300, 1300) / 34) * 34, z = 285 + Math.floor(rr(0, 20)) * 38; if (Math.abs(x) < 26) continue; const h = R() > .94 ? rr(14, 28) : rr(5, 10); put('box', x + rr(-4, 4), 0, z + rr(-4, 4), rr(12, 22), h, rr(12, 22), 0, lin(['#9d917c', '#a89d89', '#8d8069', '#958870'][i % 4])); }
  for (let i = 0; i < 260 * density; i++) { const x = (R() > .5 ? 1 : -1) * rr(600, 1500), z = rr(-190, 200); put('box', x, 0, z, rr(12, 24), rr(5, 11), rr(12, 24), 0, lin(i % 2 ? '#a3967f' : '#938770')); }
  const tower = (x, z, h, w) => { const c = lin(['#a99b84', '#8f877a', '#b8a88c'][Math.floor(R() * 3)]), a = R(); put('box', x, 0, z, w, h, w * rr(.6, 1), a, c, 1); if (h > 190) { put('box', x, h, z, w * .6, h * .16, w * .5, a, c, 1); put('cone', x, h * 1.16, z, w * .16, h * .26, w * .16, a, c); } };
  for (let i = 0; i < 74; i++) { const u = R(); tower(1650 + u * 2100 + rr(-90, 90), -1250 + u * 900 + rr(-260, 260), rr(60, 150) + (R() > .8 ? rr(80, 230) : 0), rr(26, 46)); } tower(2550, -900, 560, 62);
  put('box', 2700, -3, -840, 2500, 2.9, 420, .42, lin('#6d6250')); for (let i = 0; i < 30; i++) tower(-2300 - R() * 1500, rr(-320, 300), rr(30, 120), rr(24, 44));
  return { I, heights, lamps: L };
}
