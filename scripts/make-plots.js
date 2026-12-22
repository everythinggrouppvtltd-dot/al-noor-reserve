#!/usr/bin/env node
/* Generates data/plots.json (the whole masterplan + every plot) from a fixed seed.
   Same seed in, same community out:  node scripts/make-plots.js [seed]
   Plan coordinates are metres: x runs right, y runs DOWN the page (like SVG). The top of
   the plan looks out to sea, which on the Dubai coast is north-west (meta.bearingUp). */
const fs = require('fs'), path = require('path');
const { recalc, readCsv, toCsv } = require('./lib.js');
const SEED = Number(process.argv[2] || 20261222);
const BEARING_UP = 315;

let s = SEED >>> 0;
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const range = (a, b) => a + (b - a) * rnd();
const half = v => Math.round(v * 2) / 2;
const pick = a => a[Math.floor(rnd() * a.length)];
const weighted = pairs => { let t = rnd() * pairs.reduce((n, p) => n + p[1], 0); for (const [v, w] of pairs) { if ((t -= w) <= 0) return v; } return pairs[0][0]; };
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI, r1 = v => Math.round(v * 10) / 10;

/* ---- Frame: everything central is concentric with the bay ---- */
const BAY = { x: 0, y: -420, r: 300 };
const LAG = { x: -335, y: -70, r: 88 };
const BASIN = { x0: 245, y0: -150, x1: 395, y1: -38 };
const polar = (th, r) => [r1(BAY.x + r * Math.sin(th)), r1(BAY.y + r * Math.cos(th))];
const arc = (r, a, b, n = 28) => Array.from({ length: n + 1 }, (_, i) => polar(rad(a + (b - a) * i / n), r));
const band = (r0, r1_, a, b) => [...arc(r0, a, b), ...arc(r1_, b, a)];
const ring = (cx, cy, r, n = 64) => Array.from({ length: n + 1 }, (_, i) => [r1(cx + r * Math.cos(i / n * 2 * Math.PI)), r1(cy + r * Math.sin(i / n * 2 * Math.PI))]);

const coast = [[-1600, -262], [-900, -250], [-620, -258], [-480, -246], [-335, -243], [-262, -238], [-226, -226],
  ...arc(BAY.r, -41, 41, 40), [226, -226], [262, -238], [350, -243], [480, -246], [640, -256], [900, -250], [1600, -262]];
const site = {
  bounds: { x: -520, y: -300, w: 1040, h: 560 },
  bearingUp: BEARING_UP,
  waters: [
    { kind: 'sea', poly: [[-1600, -1600], ...coast, [1600, -1600]] },
    { kind: 'lagoon', circle: [LAG.x, LAG.y, LAG.r] },
    { kind: 'canal', poly: [[LAG.x - 13, -300], [LAG.x + 13, -300], [LAG.x + 13, LAG.y - 70], [LAG.x - 13, LAG.y - 70]] },
    { kind: 'marina', poly: [[BASIN.x0, BASIN.y0], [BASIN.x1, BASIN.y0], [BASIN.x1, BASIN.y1], [BASIN.x0, BASIN.y1]] },
    { kind: 'channel', poly: [[322, -300], [366, -300], [366, BASIN.y0 + 5], [322, BASIN.y0 + 5]] }
  ],
  islands: [[LAG.x, LAG.y, 33]],
  beaches: [band(BAY.r - 2, 334, -34, 34)],
  roads: [
    { w: 10, pts: arc(345, -23.5, 23.5) },
    { w: 9, pts: arc(440, -23.5, 23.5) },
    { w: 9, pts: arc(497, -23.5, 23.5) },
    { w: 10, pts: arc(573, -23.5, 27) },
    { w: 14, pts: [polar(0, 345), polar(0, 655)], name: 'Palm Boulevard' },
    { w: 9, pts: [polar(rad(-23.5), 345), polar(rad(-23.5), 573)] },
    { w: 9, pts: [polar(rad(23.5), 345), polar(rad(23.5), 573)] },
    { w: 9, pts: ring(LAG.x, LAG.y, 147), name: 'Lagoon Crescent' },
    { w: 7, pts: [[LAG.x + 20, LAG.y + 10.6], [-187, 9]], name: 'Clubhouse Causeway' },
    { w: 9, pts: [[190, -146], [190, 20]] },
    { w: 9, pts: [[190, 20], [453, 20], [453, -146]], name: 'Marina Quay' },
    { w: 10, pts: [[453, 20], [468, 120], [470, 235]] },
    { w: 10, pts: [[LAG.x, 77], [LAG.x, 235]] },
    { w: 26, pts: [[-1600, 235], [1600, 235]], name: 'Coastal Highway (illustrative)' }
  ],
  parks: [
    { name: 'Park spine', poly: band(449, 491, -22.4, -1.2) },
    { name: 'Park spine', poly: band(449, 491, 1.2, 22.4) },
    { name: 'Entrance gardens', poly: band(582, 632, -21, -1.3) },
    { name: 'Entrance gardens', poly: band(582, 632, 1.3, 24) },
    { name: 'East lawns', poly: [[262, 40], [440, 40], [452, 120], [455, 205], [290, 205], [268, 120]] },
    { name: 'Lagoon gardens', poly: [[-318, 98], [-262, 82], [-236, 128], [-238, 205], [-318, 205]] },
    { name: 'West gardens', poly: [[-352, 92], [-420, 72], [-480, 20], [-508, 60], [-500, 205], [-352, 205]] },
    { name: 'Clubhouse island', poly: ring(LAG.x, LAG.y, 29, 32) }
  ],
  piers: [
    { x: 0, y: -160, w: 7, h: 92, kind: 'beach-pier' }, { x: 0, y: -210, w: 24, h: 20, kind: 'pavilion' },
    { x: 275, y: -76, w: 4, h: 78, kind: 'jetty' }, { x: 312, y: -76, w: 4, h: 78, kind: 'jetty' }, { x: 380, y: -76, w: 4, h: 78, kind: 'jetty' }
  ],
  amenities: [
    { id: 'clubhouse', name: 'Clubhouse', x: LAG.x, y: LAG.y },
    { id: 'beach', name: 'Beach', x: 0, y: -108 },
    { id: 'marina', name: 'Marina', x: 320, y: -40 },
    { id: 'park', name: 'Park spine', x: 60, y: 45 },
    { id: 'school', name: 'School site', x: polar(rad(8.6), 535)[0], y: polar(rad(8.6), 535)[1], w: 94, h: 56, rot: -8.6 },
    { id: 'mosque', name: 'Mosque site', x: polar(rad(18), 535)[0], y: polar(rad(18), 535)[1], w: 60, h: 56, rot: -18 },
    { id: 'gate', name: 'Main entrance', x: 0, y: 216 }
  ]
};

/* ---- Plots ---- */
const RULES = {
  LV: { use: 'Residential villa', set: [6, 3, 6], cover: .42, psf: 1390 },
  PG: { use: 'Residential villa', set: [5, 3, 4], cover: .46, psf: 940 },
  TH: { use: 'Residential townhouse', set: [4, 1.5, 3], cover: .58, psf: 815 },
  MC: { use: 'Mixed-use commercial', set: [5, 4, 5], cover: .55, psf: 1240 }
};
const raw = [];
const add = (district, x, y, rot, front, frontage, depth, extra) => raw.push({ district, geo: { x: r1(x), y: r1(y), rot: r1(rot), front }, frontage_m: frontage, depth_m: depth, ...extra });

// Lagoon Villas: a ring of 14, open at the canal (top) and the causeway (lower right)
{
  const gaps = [[-90, 17], [28, 13]]; // centre angle, half-width (degrees)
  const seg = [[gaps[1][0] + gaps[1][1], 270 - gaps[0][1], 10], [gaps[0][0] + gaps[0][1], gaps[1][0] - gaps[1][1], 4]];
  const out = [];
  for (const [a, b, n] of seg) for (let i = 0; i < n; i++) {
    const t = a + (b - a) * (i + .5) / n, pitch = rad((b - a) / n);
    const depth = half(range(38, 43.5)), inner = 141.5 - depth;
    const frontage = half(Math.min(2 * inner * Math.tan(pitch / 2) - 1.4, range(27, 38)));
    const rc = 141.5 - depth / 2, u = [Math.cos(rad(t)), Math.sin(rad(t))];
    out.push([t, LAG.x + u[0] * rc, LAG.y + u[1] * rc, deg(Math.atan2(-u[0], u[1])), frontage, depth, i === 0 || i === n - 1]);
  }
  out.sort((p, q) => ((p[0] + 450) % 360) - ((q[0] + 450) % 360));
  for (const o of out) add('LV', o[1], o[2], o[3], 1, o[4], o[5], { corner: o[6], view: 'Lagoon', water: true });
}
// Rows concentric with the bay
const row = (district, rMid, depth, front, side, n, fr, gap, start, extra) => {
  let arcPos = start; const items = [];
  for (let i = 0; i < n; i++) { const f = half(range(...fr)); items.push([arcPos + f / 2, f, i === 0 || i === n - 1]); arcPos += f + gap; }
  for (const [p, f, c] of items) { const th = side * p / rMid, [x, y] = polar(th, rMid); add(district, x, y, -deg(th), front, f, depth, { corner: c, ...extra }); }
};
for (const side of [-1, 1]) row('PG', 373, 38, -1, side, 5, [22, 26], 2.7, 9.5, { view: 'Beach and sea' });
for (const side of [-1, 1]) row('PG', 412, 36, 1, side, 4, [30, 34.5], 2.9, 10, { view: 'Park spine' });
row('TH', 520, 28, -1, -1, 9, [15.5, 20], .8, 10, { view: 'Park spine' });
row('TH', 550, 28, 1, -1, 9, [15.5, 21], .8, 10.5, { view: 'Entrance gardens' });
// Marina Commercial: three sides of the basin
const quay = (n, a, b, fn) => { const pitch = (b - a) / n; for (let i = 0; i < n; i++) { const f = half(pitch - range(2, 6)); fn(a + pitch * (i + .5), f, i === 0 || i === n - 1); } };
quay(3, -142, -34, (y, f, c) => add('MC', 216, y, 90, 1, f, 40, { corner: c, view: 'Marina', water: true }));
quay(4, 244, 398, (x, f, c) => add('MC', x, -7, 0, 1, f, 42, { corner: c, view: 'Marina', water: true }));
quay(3, -142, -34, (y, f, c) => add('MC', 426, y, -90, 1, f, 42, { corner: c, view: 'Marina', water: true }));

const count = {}, COMPASS = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'];
const QUARTERS = ['Q3 2027', 'Q4 2027', 'Q1 2028', 'Q2 2028', 'Q3 2028', 'Q4 2028'];
const plots = raw.map(p => {
  const R = RULES[p.district], n = count[p.district] = (count[p.district] || 0) + 1;
  const { x, y, rot, front } = p.geo, w = p.frontage_m, d = p.depth_m;
  const area_m2 = Math.round(w * d), area_sqft = Math.round(w * d * 10.7639);
  // front direction in plan -> compass
  const a = rad(rot), fx = -Math.sin(a) * front, fy = Math.cos(a) * front;
  const bearing = (BEARING_UP + deg(Math.atan2(fx, -fy)) + 720) % 360;
  const facing = COMPASS[Math.round(bearing / 45) % 8];
  let status = weighted([['Available', 54], ['Reserved', 17], ['Sold', 29]]);
  const condition = weighted(status === 'Sold'
    ? [['Ready', 45], ['Under construction', 35], ['Infrastructure in progress', 8], ['Vacant & serviced', 12]]
    : p.district === 'TH' ? [['Ready', 24], ['Under construction', 34], ['Vacant & serviced', 30], ['Infrastructure in progress', 12]]
    : [['Vacant & serviced', 52], ['Infrastructure in progress', 24], ['Under construction', 15], ['Ready', 9]]);
  const storeys = p.district === 'MC' ? pick([4, 5, 5]) : p.district === 'TH' ? pick([3, 3, 4]) : p.district === 'PG' ? pick([3, 3, 3, 4]) : 3;
  const [sf, ss, sr] = R.set, fw = w - 2 * ss, fd0 = d - sf - sr, fd = Math.min(fd0, area_m2 * R.cover / fw);
  const footprint_m2 = Math.round(fw * fd), max_gfa_m2 = Math.round(footprint_m2 * storeys * .86);
  const bayDist = Math.max(0, Math.hypot(x - BAY.x, y - BAY.y) - BAY.r - 14);
  const beach = Math.round(bayDist * 1.25 / 10) * 10, club = Math.round((Math.hypot(x - LAG.x, y - LAG.y) - 24) * (p.district === 'LV' ? 1.75 : 1.2) / 10) * 10;
  // pricing
  let k = 1;
  if (p.view === 'Beach and sea') k *= 1.24; else if (p.view === 'Park spine') k *= 1.05;
  if (p.corner) k *= 1.07;
  if (storeys === 4 && p.district !== 'MC') k *= 1.04;
  if (storeys === 5) k *= 1.05;
  if (condition === 'Ready') k *= 1.09; else if (condition === 'Infrastructure in progress') k *= .955;
  k *= 1 - (area_m2 - { LV: 1350, PG: 1050, TH: 500, MC: 1450 }[p.district]) / 12000;
  k *= range(.965, 1.035);
  const price_aed = Math.round(area_sqft * R.psf * k / 10000) * 10000;
  const ready = condition === 'Ready';
  const plan = ready ? pick([[20, 0, 80], [25, 0, 75]]) : pick([[10, 50, 40], [10, 50, 40], [10, 60, 30], [20, 40, 40], [15, 45, 40]]);
  const pool = [];
  if (p.district === 'LV') pool.push('Direct lagoon edge');
  if (p.view === 'Beach and sea') pool.push('First row from the beach');
  if (p.district === 'MC') pool.push('Quayside frontage');
  if (p.corner) pool.push('Corner plot, open on two sides');
  if (p.view === 'Park spine') pool.push('Opens onto the park spine');
  if (beach <= 120) pool.push('Under two minutes to the sand');
  if (club <= 250) pool.push('Short walk to the clubhouse');
  if (w >= 34) pool.push('Extra-wide frontage');
  if (storeys >= 4 && p.district !== 'MC') pool.push('Extra storey permitted');
  if (ready) pool.push('Ready for handover');
  if (condition === 'Vacant & serviced') pool.push('Serviced, ready to build');
  pool.push('Quiet internal road', 'Close to the entrance gardens');
  return {
    id: `${p.district}-${String(n).padStart(3, '0')}`, district: p.district, use: R.use,
    area_sqft, area_m2, frontage_m: w, depth_m: d, corner: !!p.corner,
    height: `G+${storeys - 1}`, storeys, max_gfa_m2, max_gfa_sqft: Math.round(max_gfa_m2 * 10.7639), footprint_m2,
    setbacks_m: { front: sf, side: ss, rear: sr },
    status, condition, facing, facing_deg: Math.round(bearing), view: p.view,
    beach_m: beach, clubhouse_m: club,
    price_aed, aed_per_sqft: 0, payment_plan: { booking: plan[0], construction: plan[1], handover: plan[2] },
    handover: ready ? 'Ready now' : condition === 'Under construction' ? pick(QUARTERS.slice(0, 3)) : pick(QUARTERS.slice(2)),
    title: p.district === 'MC' ? 'Freehold (commercial)' : 'Freehold',
    registration: ready ? 'Title deed' : 'Oqood until handover',
    highlights: pool.slice(0, 3), last_updated: `2026-12-${String(3 + Math.floor(rnd() * 18)).padStart(2, '0')}`,
    geo: p.geo
  };
}).map(recalc);

const out = { meta: { note: 'Demo project. All plots, prices and figures are invented.', seed: SEED, currency: 'AED', updated: '2026-12-22' }, site, plots };
const dir = path.join(__dirname, '..', 'data');
fs.writeFileSync(path.join(dir, 'plots.json'), stringify(out));
fs.writeFileSync(path.join(dir, 'statuses.csv'), toCsv(plots));
function stringify(o) { // one plot per line: small, but still diff-friendly
  return `{\n"meta": ${JSON.stringify(o.meta)},\n"site": ${JSON.stringify(o.site)},\n"plots": [\n${o.plots.map(p => JSON.stringify(p)).join(',\n')}\n]\n}\n`;
}
const tally = k => plots.reduce((m, p) => (m[p[k]] = (m[p[k]] || 0) + 1, m), {});
console.log(plots.length, 'plots', tally('district'), tally('status'), tally('condition'));
