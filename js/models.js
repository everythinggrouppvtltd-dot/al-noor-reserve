/* Small models built from triangles: plants, vehicles, boats, people, birds. Unit sized, scaled per instance. */
import { soup, lathe, V } from './gl.js';
import { LEAF } from './textures.js';
let s = 1; const seed = n => { s = n; }, R = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, rr = (a, b) => a + (b - a) * R();
const uvq = ([a, b, c, d]) => [[a, d], [c, d], [c, b], [a, b]], BARK = -1;

/* Date palm: 1 unit = trunk height. hi: 32 fronds, lo: 14 wider ones. */
export function palm(hi, sd = 3) {
  const q = soup(), n = hi ? 9 : 5, K = hi ? 7 : 3, lean = .05, top = [lean, 1, 0], pts = [], rad = [];
  for (let k = 0; k <= K; k++) { const y = k / K; pts.push([lean * y * y, y, 0]); rad.push(.030 - .011 * y + (k ? 0 : .012) + (k === K ? .008 : 0)); }
  q.tube(pts, rad, n, [.36, .28, .20], BARK);
  seed(sd); const F = hi ? 34 : 15, S = hi ? 6 : 3;
  for (let i = 0; i < F; i++) {
    const lvl = i / F, a = i * 2.39996 + rr(-.15, .15), len = rr(.36, .43) * (hi ? 1 : 1.04), up = 1.25 - lvl * 1.75, w = (hi ? .062 : .095) * rr(.9, 1.1), dry = lvl > .88, tint = dry ? [.62, .46, .24] : [.62 + .2 * (1 - lvl), .74 + .16 * (1 - lvl), .55], ca = Math.cos(a), sa = Math.sin(a);
    const P = []; let x = .012, y = 0, ang = up; for (let k = 0; k <= S; k++) { P.push([x, y, ang]); const st = len / S; ang -= (1.55 + lvl * .35) / S * (.55 + k / S); x += Math.cos(ang) * st; y += Math.sin(ang) * st; }
    for (let k = 0; k < S; k++) for (const d of [-1, 1]) {
      const pt = (j, o) => { const [px, py, pa] = P[j], dr = .34 * w * Math.abs(o); return [top[0] + ca * px - sa * w * o + ca * Math.sin(pa) * dr, top[1] + py - Math.cos(pa) * dr, sa * px + ca * w * o + sa * Math.sin(pa) * dr]; };
      const N = j => V.norm([ca * -Math.sin(P[j][2]) * .7 - sa * d * .35, .55 + Math.cos(P[j][2]) * .6, sa * -Math.sin(P[j][2]) * .7 + ca * d * .35]), u0 = k / S, u1 = (k + 1) / S, vm = .125, ve = vm + d * .125 * .98;
      q.quad(pt(k, 0), pt(k + 1, 0), pt(k + 1, d), pt(k, d), tint, [N(k), N(k + 1), N(k + 1), N(k)], [[u0, vm], [u1, vm], [u1, ve], [u0, ve]]);
    }
  }
  if (hi) for (let i = 0; i < 7; i++) { const a = i * .9, x = top[0] + .05 * Math.cos(a), z = .05 * Math.sin(a); q.tube([[top[0], .985, 0], [x, .95, z], [x * 1.1, .88, z * 1.2]], [.004, .012, .006], 4, [.55, .33, .12], BARK); }
  return q.v;
}
/* Leafy tree: cards of real leaves on a rounded crown. 1 unit = height. */
export function tree(hi, sd, kind = 'leaves', wide = .36) {
  const q = soup(); seed(sd); const bark = [.30, .24, .18], C = [0, .66, 0];
  q.tube([[0, 0, 0], [.012, .2, .01], [0, .42, 0]], [.034, .022, .018], hi ? 7 : 4, bark, BARK); if (hi) for (let i = 0; i < 6; i++) { const a = i * 1.05 + .3; q.tube([[0, .34, 0], [.11 * Math.cos(a), .5, .11 * Math.sin(a)], [.23 * Math.cos(a), .66, .23 * Math.sin(a)]], [.015, .009, .004], 4, bark, BARK); }
  const lobes = Array.from({ length: hi ? 9 : 5 }, (_, i) => { const a = i * 2.4 + rr(-.3, .3), y = i === 0 ? .20 : rr(-.16, .13), r = i === 0 ? .02 : wide * rr(.5, .74); return [r * Math.cos(a), .66 + y, r * Math.sin(a), rr(.13, .19) * (i === 0 ? 1.15 : 1)]; }), n = hi ? 13 : 5, size = hi ? .215 : .34;
  lobes.forEach((L, j) => { for (let i = 0; i < n; i++) { const y = 1 - 1.75 * (i + .5) / n, a = i * 2.39996 + j, rad = Math.sqrt(Math.max(0, 1 - y * y)), d = [rad * Math.cos(a), y, rad * Math.sin(a)], r = L[3] * rr(.7, 1.12), p = [L[0] + d[0] * r, L[1] + d[1] * r * .82, L[2] + d[2] * r], out = V.norm([p[0], (p[1] - .58) * 1.2, p[2]]);
    card(q, p, V.norm([d[0] + rr(-.6, .6), d[1] + rr(-.2, .8), d[2] + rr(-.6, .6)]), size * rr(.75, 1.2), LEAF[kind === 'flowers' && (i + j) % 3 ? 'leaves' : kind], V.norm([d[0] * .7 + out[0] * .6, d[1] * .7 + out[1] * .4 + .3, d[2] * .7 + out[2] * .6]), .50 + .5 * Math.max(0, Math.min(1, (p[1] - .42) / .5))); } });
  return q.v;
}
function card(q, p, n, sz, uv, nor, k = 1) { const a = V.norm(V.cross(n, Math.abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), b = V.cross(a, n), c = Math.cos(k * 37), t = Math.sin(k * 37), A = [0, 1, 2].map(i => (a[i] * c + b[i] * t) * sz / 2), Bv = [0, 1, 2].map(i => (b[i] * c - a[i] * t) * sz / 2), P = (x, y) => [0, 1, 2].map(i => p[i] + A[i] * x + Bv[i] * y); q.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), [k, k, k], nor, uvq(uv)); }
/* Low planting: shrub mounds, flowers, agave, grass tufts. 1 unit = width. */
export function bush(kind, n, sd) { const q = soup(); seed(sd); for (let i = 0; i < n; i++) { const y = (i + .5) / n, a = i * 2.39996, r = Math.sqrt(1 - y * y) * .36, d = [r * Math.cos(a), y * .55, r * Math.sin(a)]; card(q, [d[0], d[1] + .06, d[2]], V.norm([d[0] + rr(-.2, .2), .3 + y, d[2] + rr(-.2, .2)]), rr(.42, .6), LEAF[kind], V.norm([d[0] * 1.6, .6, d[2] * 1.6]), .6 + .4 * y); } return q.v; }
export function tuft(kind, n) { const q = soup(); for (let i = 0; i < n; i++) { const a = i / n * Math.PI, c = Math.cos(a) * .5, t = Math.sin(a) * .5, [u0, v0, u1, v1] = LEAF[kind]; q.quad([-c, 0, -t], [c, 0, t], [c, 1, t], [-c, 1, -t], [1, 1, 1], [0, 1, 0], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]); } return q.v; }

/* Car: unit length along x. Body panels take the instance colour; glass, tyres and lamps keep their own. */
export function car(hi, suv) {
  const q = soup(), P = [1, 1, 1], g = [.012, .015, .02], k = [.02, .02, .022], W = .2, h = suv ? 1.16 : 1;
  const prof = [[-.5, .085], [-.5, .17], [-.488, .205], [-.44, .222], [-.40, .225], [.20, .222], [.34, .205], [.45, .175], [.492, .145], [.5, .115], [.492, .075]].map(([x, y]) => [x, y * h]);
  const wAt = x => W * (1 - .16 * Math.max(0, (Math.abs(x) - .32) / .18) ** 2), L = prof.length;
  for (let i = 0; i < L; i++) { const [x0, y0] = prof[i], [x1, y1] = prof[(i + 1) % L], a = wAt(x0), b = wAt(x1); q.quad([x0, y0, a], [x0, y0, -a], [x1, y1, -b], [x1, y1, b], P); }
  for (const d of [-1, 1]) for (let i = 1; i < L - 1; i++) { const [x0, y0] = prof[i], [x1, y1] = prof[i + 1], yb = .075 * h, a = wAt(x0) * d, b = wAt(x1) * d; q.quad([x0, Math.min(yb, y0), a], [x1, Math.min(yb, y1), b], [x1, y1, b * .985], [x0, y0, a * .985], P, [0, .15, d]); }
  const top = suv ? .37 : .315, r = suv ? [[-.47, .235], [-.41, top], [.06, top + .004], [.21, .25]] : [[-.40, .222], [-.24, top], [.04, top + .004], [.22, .222]], w0 = W * .94, w1 = W * .73; r.forEach(p => { });
  const wi = i => i === 0 || i === 3 ? w0 : w1; for (let i = 0; i < 3; i++) { const [x0, y0] = r[i], [x1, y1] = r[i + 1]; q.quad([x0, y0, wi(i)], [x0, y0, -wi(i)], [x1, y1, -wi(i + 1)], [x1, y1, wi(i + 1)], i === 1 ? P : g); }
  for (const d of [-1, 1]) { q.quad([r[0][0], r[0][1], d * w0], [r[3][0], r[3][1], d * w0], [r[2][0], r[2][1], d * w1], [r[1][0], r[1][1], d * w1], g, [0, .35, d]); if (hi) for (const x of [-.13, .055]) q.quad([x - .008, r[0][1], d * (w0 + .002)], [x + .008, r[0][1], d * (w0 + .002)], [x + .002, top, d * (w1 + .002)], [x - .01, top, d * (w1 + .002)], P, [0, .35, d]);
    for (const x of [-.315, .315]) { const n = hi ? 14 : 7, rw = .071 * (suv ? 1.12 : 1); for (let i = 0; i < n; i++) { const u = i / n * 6.2832, v = (i + 1) / n * 6.2832, z = d * (W + .003), zi = d * (W - .05), A = (r, t, z) => [x + r * Math.cos(t), rw + r * Math.sin(t), z]; q.tri(A(0, 0, z), A(rw, u, z), A(rw, v, z), k, [0, 0, d]); q.quad(A(rw, u, z), A(rw, v, z), A(rw, v, zi), A(rw, u, zi), k); if (hi && i % 2) q.tri(A(0, 0, z + d * .002), A(rw * .68, u, z + d * .002), A(rw * .68, v, z + d * .002), [.42, .42, .44], [0, 0, d]); } } if (hi) q.box(.12, .225 * h, d * (W + .018), .035, .03, .03, P); }
  for (const z of [-1, 1]) { q.box(.478, .142 * h, z * .125, .03, .026, .085, [3.2, 3, 2.6]); q.box(-.49, .172 * h, z * .13, .026, .026, .09, [2.2, .05, .04]); } return q.v;
}
export function yacht(hi) {
  const q = soup(), N = hi ? 14 : 7, H = [.80, .80, .78], T = [.42, .28, .17], G = [.02, .025, .03], W = x => .118 * Math.sqrt(Math.max(0, 1 - Math.max(0, (x + .05) / .57) ** 2.4)), S = x => .085 + .05 * Math.max(0, x + .1);
  for (let i = 0; i < N; i++) { const x0 = -.5 + i / N * 1.02, x1 = -.5 + (i + 1) / N * 1.02; for (const d of [-1, 1]) { q.quad([x0, -.03, d * W(x0) * .62], [x1, -.03, d * W(x1) * .5], [x1, S(x1), d * W(x1)], [x0, S(x0), d * W(x0)], H, [0, .1, d]); q.quad([x0, S(x0) - .034, d * (W(x0) + .001)], [x1, S(x1) - .034, d * (W(x1) + .001)], [x1, S(x1) - .024, d * (W(x1) + .0012)], [x0, S(x0) - .024, d * (W(x0) + .0012)], [.05, .09, .15], [0, .1, d]); } q.quad([x0, S(x0), W(x0)], [x1, S(x1), W(x1)], [x1, S(x1), -W(x1)], [x0, S(x0), -W(x0)], x0 < .12 ? T : H, [0, 1, 0]); }
  q.quad([-.5, -.03, .07], [-.5, -.03, -.07], [-.5, .085, -.118], [-.5, .085, .118], H);
  const cab = (x0, x1, y, h, w, sl, c) => { const a = [[x0, y], [x1, y], [x1 - sl, y + h], [x0 + sl * .3, y + h]]; for (const d of [-1, 1]) q.quad([a[0][0], y, d * w], [a[1][0], y, d * w * .8], [a[2][0], y + h, d * w * .74], [a[3][0], y + h, d * w * .9], c, [0, .2, d]); q.quad([a[1][0], y, w * .8], [a[1][0], y, -w * .8], [a[2][0], y + h, -w * .74], [a[2][0], y + h, w * .74], c); q.quad([a[0][0], y, -w], [a[0][0], y, w], [a[3][0], y + h, w * .9], [a[3][0], y + h, -w * .9], c); q.quad([a[3][0], y + h, w * .9], [a[2][0], y + h, w * .74], [a[2][0], y + h, -w * .74], [a[3][0], y + h, -w * .9], H, [0, 1, 0]); };
  cab(-.32, .24, .088, .02, .092, .01, H); cab(-.31, .22, .108, .034, .088, .07, G); cab(-.36, .17, .142, .012, .088, .02, H); cab(-.24, .08, .154, .034, .064, .05, G); cab(-.32, .05, .188, .009, .07, .01, H);
  if (hi) { q.tube([[-.2, .197, 0], [-.22, .28, 0]], .004, 5, H); q.box(-.215, .25, 0, .04, .006, .07, H); for (let i = 0; i < 9; i++) { const x = .1 + i * .045; for (const d of [-1, 1]) if (W(x) > .02) q.box(x, S(x), d * W(x) * .93, .003, .032, .003, [.7, .7, .72]); } q.box(-.42, .087, 0, .07, .018, .12, [.75, .7, .62]); }
  return q.v;
}
/* Person: 1 unit = 1 metre. uv.x -2/-3 marks the two legs (and opposite arms) so the shader can make them walk along +x. */
export function person(robe) {
  const q = soup(), sk = [.45, .28, .19], n = 6, leg = [.10, .11, .15]; if (robe) q.tube([[0, .06, 0], [0, .5, 0], [0, 1.0, 0], [0, 1.32, 0], [0, 1.47, 0]], [.19, .165, .15, .175, .07], 8, [1, 1, 1], -4);
  else { for (const [z, u] of [[-.08, -2], [.08, -3]]) { q.tube([[0, .05, z], [0, .45, z], [0, .88, z]], [.045, .055, .08], n, leg, u); q.box(.04, 0, z, .22, .07, .08, [.05, .05, .05]); } q.tube([[0, .86, 0], [0, 1.1, 0], [0, 1.36, 0], [0, 1.47, 0]], [.13, .135, .17, .07], 8, [1, 1, 1], -4); }
  for (const [z, u] of [[-.21, -3], [.21, -2]]) q.tube([[0, 1.4, z * .85], [.02, 1.12, z * 1.1], [.06, .86, z * 1.1]], [.05, .042, .032], 5, [1, 1, 1], u);
  q.tube([[0, 1.46, 0], [0, 1.54, 0]], [.05, .05], 6, sk, -4); q.tube([[0, 1.52, 0], [.01, 1.60, 0], [.01, 1.70, 0], [0, 1.77, 0]], [.05, .092, .092, .03], 8, [sk, sk, robe ? [.9, .9, .88] : [.06, .045, .035], robe ? [.9, .9, .88] : [.06, .045, .035]], -4); return q.v;
}
export function bird() { const q = soup(), c = [.75, .75, .74]; q.tube([[-.35, 0, 0], [0, .02, 0], [.3, .03, 0], [.4, .02, 0]], [.02, .06, .045, .01], 5, c); for (const d of [-1, 1]) { q.quad([-.1, .03, 0], [.12, .03, 0], [.1, .03, d * .45], [-.08, .03, d * .45], c, [0, 1, 0]); q.quad([-.08, .03, d * .45], [.1, .03, d * .45], [-.02, .03, d * 1], [-.08, .03, d * .95], [.3, .3, .3], [0, 1, 0]); } return q.v; }
export function parasol(hi) { const q = soup(), n = 8; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, P = (r, y, t) => [r * Math.cos(t), y, r * Math.sin(t)]; q.quad(P(.5, .8, a), P(.5, .8, b), P(.24, .92, b), P(.24, .92, a), [1, 1, 1]); q.tri(P(.24, .92, a), P(.24, .92, b), [0, 1, 0]); q.quad(P(.5, .76, a), P(.5, .76, b), P(.5, .8, b), P(.5, .8, a), [.85, .85, .85]); } q.tube([[0, 0, 0], [0, .98, 0]], .012, 5, [.45, .36, .26]); return q.v; }
export function lounger() { const q = soup(), t = [.42, .27, .15], w = [.86, .84, .78]; q.box(0, .22, 0, 2, .06, .62, t); for (const x of [-.85, .85]) for (const z of [-.26, .26]) q.box(x, 0, z, .06, .24, .06, t); q.box(.28, .28, 0, 1.36, .09, .56, w); q.quad([-.4, .30, .28], [-.4, .30, -.28], [-.98, .72, -.28], [-.98, .72, .28], w); q.quad([-.4, .37, .28], [-.98, .79, .28], [-.98, .79, -.28], [-.4, .37, -.28], w); q.box(-.86, .72, 0, .2, .08, .36, [.75, .52, .3]); return q.v; }
export const prims = { box: () => { const q = soup(); q.box(0, 0, 0, 1, 1, 1); return q.v; }, cyl: () => lathe([[0, 0], [.5, 0], [.5, 1], [0, 1]], 40), post: () => lathe([[.5, 0], [.5, 1], [0, 1]], 7), dome: () => lathe([[.5, 0], [.483, .26], [.433, .5], [.353, .707], [.25, .866], [.13, .966], [0, 1]], 32), cone: () => lathe([[.5, 0], [0, 1]], 14, false), wedge: () => { const q = soup(); q.quad([-.5, 0, .5], [.5, 0, .5], [.5, 1, -.5], [-.5, 1, -.5]); q.quad([.5, 0, -.5], [-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5]); q.tri([.5, 0, .5], [.5, 0, -.5], [.5, 1, -.5]); q.tri([-.5, 0, -.5], [-.5, 0, .5], [-.5, 1, -.5]); return q.v; } };
