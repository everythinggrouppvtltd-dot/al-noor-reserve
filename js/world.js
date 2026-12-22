/* The 3D community: camera, render passes, picking, stills. Geometry comes from build.js, which reads plots.json. */
import { S, matches, footprint, local, reduced } from './core.js';
import { M, V, lin, define, program, geom, batch, Floats, target } from './gl.js';
import * as G from './build.js';
import * as MD from './models.js';
import * as TX from './textures.js';
import * as SH from './shaders.js';
import { KINDS, LEN } from './vehicles.js';

const D = Math.PI / 180;
const dir = (az, el) => { const a = (az - S.site.bearingUp) * D, c = Math.cos(el * D); return [Math.sin(a) * c, Math.sin(el * D), -Math.cos(a) * c]; };
const LIGHTS = {
  day: { sun: [232, 44], sunC: [3.3, 3.0, 2.55], zen: [.13, .29, .56], hor: [.62, .72, .80], amb: [.56, .65, .78], gnd: [.21, .185, .15], skyW: [1, 0, 0], skyK: 1.55, night: 0, exp: .50, bloom: .22, fog: 1 / 7600 },
  dusk: { sun: [257, 13], sunC: [3.9, 2.35, 1.30], zen: [.115, .215, .43], hor: [.86, .56, .36], amb: [.35, .39, .52], gnd: [.20, .15, .11], skyW: [0, 1, 0], skyK: 1.35, night: .34, exp: .74, bloom: .34, fog: 1 / 7400 },
  night: { sun: [30, 34], sunC: [.15, .20, .32], zen: [.006, .011, .026], hor: [.042, .047, .072], amb: [.030, .040, .068], gnd: [.030, .024, .020], skyW: [0, 0, 1], skyK: .55, night: 1, exp: 1.05, bloom: .55, fog: 1 / 5200 }
};
export const CAMS = {
  arrive: [{ t: [30, 0, -190], d: 820, yaw: -.62, p: .17 }, { t: [-30, 0, -80], d: 560, yaw: -.30, p: .40 }],
  arriveTall: [{ t: [-235, 0, -120], d: 430, yaw: -.46, p: .2 }, { t: [-120, 0, -90], d: 380, yaw: -.2, p: .36 }],
  water: [{ t: [-110, 0, -110], d: 330, yaw: -2.35, p: .25 }, { t: [-215, 4, -110], d: 215, yaw: -2.75, p: .20 }],
  districts: [{ t: [40, 0, 0], d: 600, yaw: .12, p: .98 }, { t: [60, 0, 0], d: 520, yaw: .3, p: .84 }],
  amenities: [{ t: [-318, 4, -66], d: 165, yaw: 1.15, p: .24 }, { t: [-326, 5, -68], d: 110, yaw: .72, p: .17 }],
  connect: [{ t: [120, 0, 40], d: 640, yaw: -1.05, p: .24 }, { t: [420, 0, -60], d: 700, yaw: -1.25, p: .17 }],
  invest: [{ t: [320, 0, -60], d: 300, yaw: .85, p: .33 }, { t: [312, 4, -78], d: 215, yaw: .5, p: .25 }]
};

export class World {
  static supported() { try { const c = document.createElement('canvas'), g = c.getContext('webgl2', { failIfMajorPerformanceCaveat: !/[?&]3d=1/.test(location.search) }); const ok = !!(g && g.getExtension('EXT_color_buffer_float') || g && g.getExtension('EXT_color_buffer_half_float')); g?.getExtension('WEBGL_lose_context')?.loseContext(); return ok; } catch { return false; } }
  static load(phone) { return TX.pictures(phone); }
  constructor(canvas, phone, pics) {
    this.canvas = canvas; this.pics = pics; this.lo = phone; const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 not available'); gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
    this.q = phone ? { ground: 2048, field: 1024, mat: 256, step: 4, shadow: 2048, msaa: 2, refl: false, ao: false, near: false, dens: .75, lod: .7, plant: 45, dpr: 1.25 } : { ground: 4096, field: 2048, mat: 512, step: 2.5, shadow: 4096, msaa: 4, refl: true, ao: true, near: true, dens: 1, lod: 1, plant: 105, dpr: 1.5 };
    // integrated graphics get a middle level: same scene, cheaper filtering and fewer pixels. ?q=high or ?q=mid overrides
    const inf = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(gl.getParameter(inf ? inf.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), want = new URLSearchParams(location.search).get('q'); this.gpu = gpu;
    this.mid = !phone && (want ? want === 'mid' : /intel|iris|uhd|vega|radeon(\(tm\))? graphics|adreno|mali|swiftshader/i.test(gpu) && !/\barc\b/i.test(gpu)); if (this.mid) Object.assign(this.q, { shadow: 2048, msaa: 2, dpr: 1.1, plant: 60, lod: .8, field: 1536, reflDiv: 3 }); define(`#define NAO ${this.mid ? 7 : 11}\n` + (phone || this.mid ? '#define LITE\n' : ''));
    const mx = gl.getParameter(gl.MAX_TEXTURE_SIZE); this.q.ground = Math.min(this.q.ground, mx); this.q.shadow = Math.min(this.q.shadow, mx); this.q.msaa = Math.min(this.q.msaa, gl.getParameter(gl.MAX_SAMPLES));
    this.cam = { ...CAMS.arrive[0], fov: 36 }; this.to = null; this.shift = [0, 0]; this.shiftTo = [0, 0]; this.mix = 0; this.mixTo = 0; this.wide = 1; this.L = this.light('dusk'); this.time = 0; this.dirtyShadow = true; this.dirtyRefl = true; this.hov = null; this.ghostN = 0; this.frames = []; this.listeners = []; this.alive = false;
    this.programs(); this.scene(); this.resize();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.stop(); this.lost?.(); });
  }
  light(n) { const l = LIGHTS[n]; return { ...l, sun: dir(...l.sun), name: n }; }
  programs() {
    const gl = this.gl, P = (v, f) => program(gl, v, f); this.P = { solid: P(SH.solidVS, SH.solidFS), leaf: P(SH.solidVS, SH.leafFS), pane: P(SH.solidVS, SH.paneFS), decal: P(SH.solidVS, SH.decalFS), depth: P(SH.depthVS, SH.depthFS), depthLeaf: P(SH.depthVS, SH.depthLeafFS), ground: P(SH.groundVS, SH.groundFS), water: P(SH.groundVS, SH.waterFS), sky: P(SH.FULL, SH.skyFS), plot: P(SH.plotVS, SH.plotFS), ghost: P(SH.solidVS, SH.ghostFS), glow: P(SH.glowVS, SH.glowFS), down: P(SH.FULL, SH.downFS), up: P(SH.FULL, SH.upFS), ao: P(SH.FULL, SH.aoFS), blur: P(SH.FULL, SH.blurFS), post: P(SH.FULL, SH.postFS) };
    this.empty = gl.createVertexArray();
  }
  tex(src, { fmt, mips = true, repeat = false, leaf = false } = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!src.premul); if (src.o) gl.texImage2D(gl.TEXTURE_2D, 0, src.f || gl.R8, src.w, src.h, 0, src.f ? gl.RGBA : gl.RED, gl.UNSIGNED_BYTE, src.o); else gl.texImage2D(gl.TEXTURE_2D, 0, fmt || gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (mips) gl.generateMipmap(gl.TEXTURE_2D); const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a && mips) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(leaf ? 1 : this.lo || this.mid ? 2 : 8, gl.getParameter(a.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return t;
  }
  scene() {
    const gl = this.gl, q = this.q, T = G.terrain(q.step); this.ground = this.indexed(T.v, T.i); this.sea = this.indexed(new Float32Array([-9000, -.7, -9000, 9000, -.7, -9000, 9000, -.7, 320, -9000, -.7, 320]), new Uint32Array([0, 2, 1, 0, 3, 2]));
    const pop = this.pop = G.populate(q.dens, this.lo); this.heights = pop.heights; const hi = !this.lo;
    this.geo = { box: MD.prims.box(), cyl: MD.prims.cyl(), post: MD.prims.post(), dome: MD.prims.dome(), cone: MD.prims.cone(), wedge: MD.prims.wedge(), sedan: MD.vehicle('sedan', hi), suv: MD.vehicle('suv', hi), hatch: MD.vehicle('hatch', hi), yacht: MD.vehicle('yacht', hi), parasol: MD.parasol(), lounger: MD.lounger(), bike: MD.bike(), bill: MD.bill(), trees: MD.strip('trees'), dunes: MD.strip('dunes'), bird: MD.bird(), pane: MD.prims.box(),
      bush: MD.shrubs('bush', hi ? 4 : 2), ixora: MD.shrubs('ixora', hi ? 4 : 2), areca: MD.shrubs('areca', hi ? 3 : 2), agave: MD.shrubs('agave', hi ? 3 : 2), flower: MD.shrub('boug', hi ? 15 : 6, 9), tuft: MD.tuft(hi ? 4 : 3), blades: MD.blades() };
    const pl = { palmA: k => MD.palm(k, 3), palmB: k => MD.palm(k, 19), treeA: k => MD.tree(k, 31, 'olive'), treeA2: k => MD.tree(k, 44, 'olive'), treeB: k => MD.tree(k, 57, 'ghaf'), treeB2: k => MD.tree(k, 71, 'ghaf'), treeC: k => MD.tree(k, 83, 'boug'), treeD: k => MD.tree(k, 95, 'frangi') }; for (const k in pl) { this.geo[k + '1'] = pl[k](true); this.geo[k + '0'] = pl[k](false); }
    for (const k in this.geo) this.geo[k] = geom(gl, this.geo[k]); const LEAFY = /^(bush|flower|ixora|areca|agave|tuft|palm|tree|blades|bill|trees|dunes)/, all = Object.keys(this.geo); this.kinds = { solid: all.filter(k => !LEAFY.test(k) && k !== 'pane'), leaf: all.filter(k => LEAFY.test(k)), all };
    for (const k in pop.plants) pop.plants[k] = new Float32Array(pop.plants[k]); this.groups = [...pop.groups, ...pop.town]; for (const g of this.groups) for (const l of ['H', 'L']) for (const k in g[l]) g[l][k] = new Float32Array(g[l][k]);
    const set = () => { const b = {}, f = {}; for (const k of all) { b[k] = batch(gl, this.geo[k]); f[k] = new Floats(256); } return { b, f }; }; this.main = set(); this.near = set(); this.fixed_ = set(); this.dyn = set();
    this.fix();
    this.towers = set(); for (const [k, v] of pop.towers) this.towers.f[k].add(v); this.horizon(); this.flush(this.towers);
    const flat = []; for (const [a, b] of [[-.5, -.5], [.5, .5], [.5, -.5], [-.5, -.5], [-.5, .5], [.5, .5]]) flat.push(a, 0, b, 0, 1, 0, 1, 1, 1, -9, 0); this.geoFlat = geom(gl, flat); this.decals = batch(gl, this.geoFlat, pop.decals); this.blobs = batch(gl, this.geoFlat); this.ghost = batch(gl, this.geo.box, []);
    this.actors();
    this.tMat = TX.materials(gl, q.mat, this.lo ? 2 : this.mid ? 3 : 8, this.pics.mat); this.pics.leaf.premul = this.pics.people.premul = 1; this.tCar = TX.skins(gl, this.pics.cars); this.tPeople = this.tex(this.pics.people, { leaf: true }); this.tLeaf = this.tex(this.pics.leaf, { leaf: true }); this.tRoom = TX.cells(gl, this.pics.rooms, 3, 4, true); this.tSky = TX.cells(gl, this.pics.sky, 1, 3, false); this.pics = null; const smp = this.raw = gl.createSampler(); gl.samplerParameteri(smp, gl.TEXTURE_COMPARE_MODE, gl.NONE); gl.samplerParameteri(smp, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.samplerParameteri(smp, gl.TEXTURE_MAG_FILTER, gl.NEAREST); this.tField = TX.roadField(gl, S.site.roads, G.B, q.field); this.tCont = this.tex(G.paintContact(pop.shade), { mips: false });
    this.tMask = this.tex(G.paintMask(q.ground)); if (!this.lo) { const c = G.paintMask(2048); this.lawn = { w: c.width, h: c.height, d: c.getContext('2d').getImageData(0, 0, c.width, c.height).data }; } this.tAux = this.tex(G.paintAux(pop.lamps, q.ground / 4)); this.tSdf = this.tex(G.sdfData(this.lo ? 384 : 700), { mips: false });
    // tiling ripples
    const n = 256, H = new Float32Array(n * n), waves = []; let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const k = 1 + Math.floor(r() * r() * 15), a = r() * 6.283; waves.push([Math.round(k * Math.cos(a)), Math.round(k * Math.sin(a)), r() * 6.283, 1 / (k + 1)]); }
    const cs = Array.from({ length: n }, (_, i) => Math.cos(i / n * 2 * Math.PI)); for (const [a, b, p, w] of waves) { const o = Math.round(p / 6.283 * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] += w * cs[((a * x + b * y + o) % n + n) % n]; }
    const N = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, dx = H[y * n + (x + 1) % n] - H[i], dy = H[(y + 1) % n * n + x] - H[i]; N[i * 4] = 128 + dx * 330; N[i * 4 + 1] = 128 + dy * 330; N[i * 4 + 3] = 255; } this.tNrm = this.tex({ o: N, w: n, h: n, f: gl.RGBA8 }, { repeat: true });
    // plot numbers and shop signs
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const put = (i, t, f) => { g.font = f; g.fillText(t, (i % 8 + .5) * 256, (Math.floor(i / 8) + .5) * 64 + 2, 246); };
    S.plots.forEach((p, i) => i < 64 && put(i, p.id, '50px "DM Mono",monospace')); ['Quay Café', 'Bakery', 'Florist', 'Boutique', 'Corner Café', 'Atelier', 'Beach Club', '', S.cfg.project.name].forEach((t, i) => put(64 + i, t, '46px Italiana,serif')); this.tAtlas = this.tex(c);
    // plot overlay
    const vao = this.pVao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, 0, -.5, .5, 0, -.5, .5, 0, .5, -.5, 0, -.5, .5, 0, .5, -.5, 0, .5]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.pBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf); let o = 0; for (const [l, k] of [[3, 3], [4, 3], [5, 1], [6, 3], [7, 1], [8, 4], [9, 1]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, 64, o); gl.vertexAttribDivisor(l, 1); o += k * 4; }
    // lamp halos
    this.gVao = gl.createVertexArray(); gl.bindVertexArray(this.gVao); const gb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...pop.lamps, ...pop.townLamps].flatMap(l => [l[0] + (l[3] ? 0 : Math.cos(l[2]) * 1.6), l[3] ? 3.3 : 6.8, l[1] + (l[3] ? 0 : Math.sin(l[2]) * 1.6), l[3] ? 3 : 6.5])), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); this.nGlow = pop.lamps.length + pop.townLamps.length; gl.bindVertexArray(null);
    // shadow map
    const z = q.shadow, st = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, st); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, z, z); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.tSh = st; this.fSh = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSh); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (q.near) { const nt = this.tSh2 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, nt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v); this.fSh2 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSh2); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, nt, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    this.refresh(); this.tris = 0;
  }
  /* dunes all round the landward side, and a belt of trees where the town ends */
  horizon() { const f = this.towers.f, T = G.TOWN, zb = T.z0 + (this.lo ? 4 : T.rows) * T.z + 26; for (let i = 0; i < 17; i++) { const a = -.30 + i / 16 * 3.74, x = Math.cos(a) * 4300, z = Math.sin(a) * 4300 + 100; if (z < -700 && x > 0) continue; f.dunes.add([x, -4, z, (i % 2 ? -1 : 1) * 1080, 78, 1, a - 1.5708, 1, 1, 1, 27]); } for (let x = -1200, i = 0; x < 1200; x += 96, i++) f.trees.add([x + 48, -.4, zb + (i % 3) * 5, (i % 2 ? -1 : 1) * 100, 12 + (i * 7 % 5), 1, 0, 1, 1, 1, 27]); }
  indexed(v, i) { const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); gl.bindVertexArray(null); return { draw() { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, i.length, gl.UNSIGNED_INT, 0); } }; }

  /* the simplified scene used by the big shadow map and the water mirror */
  fix() { const f = this.fixed_.f, pop = this.pop; for (const k in f) f[k].clear(); for (const g of this.groups) if (!g.off && !pop.town.includes(g)) for (const k in g.L) f[k].add(g.L[k]); for (const k in pop.plants) f[k + '0'].add(pop.plants[k]); this.flush(this.fixed_); this.dirtyShadow = this.dirtyRefl = true; this.nearKey = ''; }
  /* show (or remove, with null) an example home on an empty plot, or a route on the ground */
  setDesign(p, o) {
    const old = this.dsg; if (old) { this.groups.splice(this.groups.indexOf(old.g), 1); for (const g of this.groups) if (g.plot === old.id) g.off = false; this.heights.set(old.id, 0); } this.dsg = null;
    if (p && o) { const d = this.pop.design(p, o); d.id = p.id; this.groups.push(d.g); for (const g of this.groups) if (g.plot === p.id) g.off = true; this.heights.set(p.id, d.top); this.dsg = d; this.setGhost(null); } this.fix();
  }
  setRoute(pts, wide = 1.7) {
    if (this.rt) { this.groups.splice(this.groups.indexOf(this.rt), 1); this.rt = null; } if (!pts) { this.dirtyRefl = true; return; } const v = [], c = lin(S.cfg.brand.accent).map(x => x * 3.4); let s = 0; for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [x, y] = pts[i], l = Math.hypot(x - a, y - b), n = Math.max(1, Math.round(l / (wide * 1.5))), h = Math.atan2(y - b, x - a); for (let k = 0; k < n; k++, s++) if (s % 2 === 0) { const t = (k + .5) / n; v.push(a + (x - a) * t, wide > 2 ? wide * .35 : .08, b + (y - b) * t, l / n + .5, .05 + wide * .1, wide, h, ...c, 39); } }
    const a = new Float32Array(v); this.rt = { c: [0, 0, 0], r: 900, far: 1e9, H: { box: a }, L: { box: a } }; this.groups.push(this.rt); this.dirtyRefl = true;
  }
  flush(set) { for (const k in set.f) set.b[k].set(set.f[k].a, set.f[k].n); }
  /* what the camera can see, near things in full detail and far things simplified */
  cull(set, e, vp, box) {
    const f = set.f, q = this.q; for (const k in f) f[k].clear(); const pl = []; for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const p = [0, 1, 2, 3].map(c => vp[c * 4 + 3] + s * vp[c * 4 + i]), l = Math.hypot(p[0], p[1], p[2]); pl.push(p.map(v => v / l)); }
    const seen = (x, y, z, r) => { for (const p of pl) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false; return true; };
    for (const g of this.groups) { if (g.off) continue; const c = g.c; if (!seen(c[0], c[1], c[2], g.r + 6)) continue; const d = Math.hypot(c[0] - e[0], c[1] - e[1], c[2] - e[2]) - g.r, src = box || d < g.far * q.lod ? g.H : g.L; for (const k in src) f[k].add(src[k]); }
    const P = this.pop.plants, n2 = q.plant ** 2; for (const k in P) { const a = P[k], hi = f[k + '1'], lo = f[k + '0']; for (let i = 0; i < a.length; i += 11) { const x = a[i], y = a[i + 1], z = a[i + 2], h = a[i + 4]; if (!seen(x, y + h * .7, z, h * .75)) continue; const d = (x - e[0]) ** 2 + (y + h * .5 - e[1]) ** 2 + (z - e[2]) ** 2; (box ? lo : d < n2 ? hi : lo).add(a.subarray(i, i + 11)); } }
    this.flush(set);
  }
  /* single blades of grass on lawns within a few metres of the camera */
  grass(e) {
    const B = this.dyn.b.blades, off = this.lo || e[1] > 14 || this.q.lod < .7; if (off) { if (this.gk) { B.set(new Float32Array(0), 0); this.gk = ''; } return; } const c = this.cam, t = c.eye ? c.look : c.t, l = Math.hypot(t[0] - e[0], t[2] - e[2]) || 1, R0 = this.mid ? 10 : 14, X = e[0] + (t[0] - e[0]) / l * R0 * .75, Z = e[2] + (t[2] - e[2]) / l * R0 * .75, k = Math.round(X / 2) + ',' + Math.round(Z / 2); if (k === this.gk) return; this.gk = k;
    const L = this.lawn, f = this.gF ||= new Floats(4096), st = this.mid ? .46 : .36, n = Math.ceil(R0 / st); f.clear(); const cx = Math.round(X / st), cz = Math.round(Z / st), h = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { if (i * i + j * j > n * n) continue; const a = cx + i, b = cz + j, x = (a + h(a, b)) * st, z = (b + h(b, a)) * st, u = Math.floor((x - G.B.x) / G.B.w * L.w), v = Math.floor((z - G.B.y) / G.B.h * L.h), q = (v * L.w + u) * 4; if (!(L.d[q] > 200 && L.d[q + 1] < 40 && L.d[q - 4] > 200 && L.d[q + 4] > 200 && L.d[q - L.w * 4] > 200 && L.d[q + L.w * 4] > 200)) continue; const s = h(a + 9, b), w = .5 + s * .2, y = .06 + .07 * h(a, b + 5), g = .85 + .4 * s; f.add([x, -.005, z, w, y, w, s * 6.28, g, g, g * .95, 3]); }
    B.set(f.a, f.n);
  }
  /* people, cars, boats, birds: positions are simple functions of time */
  actors() {
    const o = this.pop, path = (pts, open) => { const p = open ? pts : [...pts, pts[0]], L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const len = L.at(-1); return { len, at(s) { s = open ? Math.max(0, Math.min(len - .01, s)) : ((s % len) + len) % len; let i = 1; while (L[i] < s) i++; const t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1), a = p[i - 1], b = p[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; } }; };
    let s = 5; const R = () => (s = s * 16807 % 2147483647) / 2147483647; this.cars = []; this.folk = []; this.stand = []; this.folkCols = ['#e9e6df', '#c9a27a', '#31465a', '#7c3b30', '#efe9dd', '#5d6b52', '#222325', '#b7c3c9'].map(lin);
    for (const l of o.loops) { const p = path(l.pts, l.open), n = Math.round(l.n * (this.lo ? .5 : 1)); for (let i = 0; i < n; i++) this.cars.push({ p, open: l.open, s: (i + R() * .5) / n * p.len, v: l.v * (l.open ? .85 + R() * .3 : 1), o: l.open ? (R() > .5 ? 2 : -2) : 2.2, k: KINDS[Math.floor(R() * 3)], c: o.paints[Math.floor(R() * o.paints.length)] }); }
    for (const w of o.walks) { const p = path(w.pts, true), n = Math.round(w.n * (this.lo ? .5 : 1)); for (let i = 0; i < n; i++) this.folk.push({ p, s: R() * 2 * p.len, v: .9 + R() * .55, o: (R() - .5) * 1.6, w: this.folk.length * 3 % 5, ph: R() * 4, h: .96 + R() * .08 }); }
    const [px, pz] = o.play; for (let i = 0; i < 3; i++) o.still.push([px + (R() - .5) * 15, pz + (R() - .5) * 9, 0, 'person', 0]);
    for (const [x, z, h, k, m] of o.still) this.stand.push([x, m, z, 1.04, 1.82, 1, h, k === 'sit' ? 28 + (this.nS = (this.nS || 0) + 1) % 5 : k === 'beach' ? 24 + (this.nB = (this.nB || 0) + 3) % 4 : 20 + (this.nP = (this.nP || 0) + 1) % 4, 0, 0, 36, k]);
    this.boats = [[-60, -330, 190, 46, .4, 26, 1], [90, -300, 120, 30, 2.6, 17, -1], [-150, -420, 330, 60, 4.2, 34, 1], [260, -520, 420, 70, 1.4, 40, -1], [30, -262, 70, 16, 5.2, 12, 1]];
  }
  moveActors() {
    const t = this.time, f = this.dyn.f, e = this.eye(this.cam).e, blobs = this.blobF ||= new Floats(1024), B = [], BD = []; for (const k in f) f[k].clear(); blobs.clear();
    for (const c of this.cars) { let s = c.s + t * c.v; if (c.open) s %= c.p.len; const a = c.p.at(s), b = c.p.at(s + 5), h = Math.atan2(b[1] - a[1], b[0] - a[0]); if (c.open && s > c.p.len - 6) continue; const x = a[0] - Math.sin(h) * c.o, z = a[1] + Math.cos(h) * c.o; { const l = LEN[c.k]; f[c.k].add([x, .02, z, l, l, l, h, ...c.c, 28.3 + KINDS.indexOf(c.k)]); } if (Math.hypot(x - e[0], z - e[2]) < 260) blobs.add([x, .035, z, 5.6, 1, 2.9, h, 2.7, 1.35, 1, 2]); }
    const far = this.lo ? 110 : 230; for (const p of this.folk) { let x, z, h; if (p.st) { [x, z] = p.st; const a = t * .35 + p.o; x += Math.cos(a) * 1.4; z += Math.sin(a) * 1.4; h = a + 1.57; } else { const L = p.p.len, s = (p.s + t * p.v) % (2 * L), back = s > L, u = back ? 2 * L - s : s, a = p.p.at(u), b = p.p.at(Math.min(L, u + 1.5)), g = p.p.at(Math.max(0, u - 1.5)); h = Math.atan2(b[1] - g[1], b[0] - g[0]) + (back ? Math.PI : 0); x = a[0] - Math.sin(h) * (p.o + .8); z = a[1] + Math.cos(h) * (p.o + .8); } if (Math.hypot(x - e[0], z - e[2]) > far) continue; const y = p.p && p.p.len < 101 && Math.abs(x) < 4 && z < -103 ? .2 : 0, H = p.h; f.bill.add([x, y, z, 1.04 * H, 1.82 * H, 1, h, p.w * 4 + Math.floor((t * p.v / 1.45 * 4 + p.ph) % 4), 1, 0, 36]); blobs.add([x, y + .035, z, 1, 1, 1, 0, .42, .42, 1, 2]); }
    for (const [cx, cz, rx, rz, ph, l, d] of this.boats) { const w = d * 3.2 / Math.max(rx, 60), a = ph + t * w, x = cx + rx * Math.cos(a), z = cz + rz * Math.sin(a), dx = -rx * Math.sin(a) * d, dz = rz * Math.cos(a) * d, n = Math.hypot(dx, dz) || 1; f.yacht.add([x, -.7 + Math.sin(t * .9 + ph) * .05, z, l, l, l, Math.atan2(dz, dx), 1, 1, 1, 31]); B.push(x - dx / n * l * .45, z - dz / n * l * .45, l * .16, Math.min(1, n / rx * 1.3)); BD.push(dx / n, dz / n, 0, 0); } while (B.length < 24) { B.push(0, 0, 0, 0); BD.push(1, 0, 0, 0); } this.wake = [B, BD];
    for (const q of this.stand) if (Math.hypot(q[0] - e[0], q[2] - e[2]) < far) { const a = q[11]; if (a === 'sit') { const d = Math.cos(q[6]) * (e[0] - q[0]) + Math.sin(q[6]) * (e[2] - q[2]); if (d < -.25 * Math.hypot(e[0] - q[0], e[2] - q[2])) continue; } f.bill.add(a === 'sit' ? [q[0], q[1], q[2], .82, 1.36, 1, ...q.slice(6, 11)] : q.slice(0, 11)); if (a !== 'sit') blobs.add([q[0], q[1] + .035, q[2], 1, 1, 1, 0, .42, .42, 1, 2]); }
    for (let i = 0; i < 15; i++) { const g = i < 9 ? 0 : 1, a = t * (g ? .05 : -.07) + g * 2.2 + i * .035, r = 120 + g * 70 + i * 3.1, x = (g ? 60 : -40) + r * Math.cos(a), z = -150 + r * Math.sin(a); f.bird.add([x, 34 + g * 14 + Math.sin(t * .4 + i) * 3 + i * .8, z, 1.1, 1.1, 1.1, a + (g ? 1.57 : -1.57), 1, 1, 1, 14]); }
    for (const k in f) if (k !== 'blades') this.dyn.b[k].set(f[k].a, f[k].n); this.grass(e); this.blobs.set(blobs.a, blobs.n);
  }

  /* plot overlay: one row per plot, re-uploaded when filters, hover or selection change */
  refresh(only) {
    const o = []; S.plots.forEach((p, i) => { const m = matches(p), sel = S.sel === p.id, hv = this.hov === p.id; let r = p.geo.rot; while (r > 180) r -= 360; while (r <= -180) r += 360; const flip = Math.abs(r) > 91; o.push(p.geo.x, .14, p.geo.y, p.frontage_m, 1, p.depth_m, p.geo.rot * D, ...lin(S.cfg.statusColors[p.status]), i, m || sel ? 1 : .16, sel ? 1 : hv ? .6 : 0, p.status === 'Available' && m && !reduced() ? 1 : 0, p.status === 'Reserved' ? 1 : p.status === 'Sold' ? 2 : 0, p.geo.front * (flip ? 2 : 1)); });
    const gl = this.gl; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(o), gl.DYNAMIC_DRAW);
  }
  setGhost(p, n) {
    const o = []; if (p && p.condition !== 'Ready' && this.dsg?.id !== p.id) { const f = footprint(p), H = p.district === 'MC' ? 4 : 3.6, c = lin(S.cfg.brand.accent); const [x, z] = local(p, 0, f.y); for (let i = 0; i < (n || p.storeys); i++) o.push(x, .2 + i * H, z, f.w - i * .02, H - .12, f.d - i * .02, p.geo.rot * D, ...c, 0); } this.ghost.set(new Float32Array(o)); this.ghostN = o.length;
  }
  resize(w, h, dpr) {
    const r = this.canvas.getBoundingClientRect(), gl = this.gl; dpr = dpr || Math.min(devicePixelRatio || 1, this.q.dpr); this.W = Math.max(2, Math.round((w || r.width || innerWidth) * (w ? 1 : dpr))); this.H = Math.max(2, Math.round((h || r.height || innerHeight) * (h ? 1 : dpr))); this.canvas.width = this.W; this.canvas.height = this.H;
    this.T && [this.T.ms, this.T.main, this.T.refl, this.T.ao, this.T.ao2, ...this.T.bl].forEach(t => t && t.free()); const bl = []; let bw = this.W, bh = this.H; for (let i = 0; i < (this.lo ? 4 : 5); i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); bl.push(target(gl, bw, bh)); }
    const ms = this.q.msaa > 1 ? target(gl, this.W, this.H, { samples: this.q.msaa, depth: true }) : null; this.T = { ms: ms?.ok ? ms : null, main: target(gl, this.W, this.H, { depth: !this.q.ao && !ms?.ok, depthTex: this.q.ao }), ao: this.q.ao ? target(gl, this.W >> 1, this.H >> 1, { fmt: gl.RGBA8 }) : null, ao2: this.q.ao ? target(gl, this.W >> 1, this.H >> 1, { fmt: gl.RGBA8 }) : null, refl: this.q.refl ? target(gl, Math.round(this.W / (this.q.reflDiv || 2)), Math.round(this.H / (this.q.reflDiv || 2)), { depth: true }) : null, bl }; this.dirtyRefl = true;
  }

  /* ---------- camera ---------- */
  aspectK() { return Math.max(1, Math.min(1.5, 1.3 / (this.W / this.H))); }
  eye(c) { if (c.eye) return { e: c.eye, t: c.look }; const d = c.d; return { e: [c.t[0] + d * Math.sin(c.yaw) * Math.cos(c.p), Math.max(2.2, c.t[1] + d * Math.sin(c.p)), c.t[2] + d * Math.cos(c.yaw) * Math.cos(c.p)], t: c.t }; }
  matrices(c = this.cam) { const { e, t } = this.eye(c), fov = (c.fov || 36) * D; const v = M.look(e, t), p = M.persp(fov, this.W / this.H, c.near || Math.max(1, Math.min(4, (c.d || 100) * .012)), 12000, this.shift[0], this.shift[1]); return { e, t, v, p, vp: M.mul(p, v) }; }
  norm(c) { return { fov: 36, ...c, d: c.free ? c.d : c.d * this.aspectK(), free: true }; } // story views are framed for landscape; pull back on tall screens
  fly(c, ms = 1600) {
    const from = { ...this.cam }, to = this.norm(c); let dy = (to.yaw - from.yaw) % (2 * Math.PI); if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI; to.yaw = from.yaw + dy;
    if (reduced() || !ms) { this.cam = to; this.to = null; this.moved = true; } else this.to = { from, to, t0: performance.now(), ms };
  }
  home() { const a = this.W / this.H, half = Math.tan(18 * D), [fw, fh] = this.free || [1, 1], d = Math.max(980 / (2 * half * a * fw), 470 / (2 * half * fh), 560); return { t: [0, 0, 0], d: Math.min(1650, d), yaw: 0, p: 1.0, free: true }; }
  plotCam(p) { let y = -p.geo.rot * D; if (p.geo.front < 0) y += Math.PI; const base = Math.max(-.9, Math.min(.9, Math.atan2(Math.sin(y), Math.cos(y)))); return { t: [p.geo.x, 3, p.geo.y], d: (p.district === 'TH' ? 120 : 160) * Math.max(1, Math.min(2.4, Math.max(.62 / (this.free?.[0] || 1) * Math.max(1, 1.15 / (this.W / this.H)), .66 / (this.free?.[1] || 1)))), yaw: base * .6 + .25, p: .62, free: true }; }
  ray(cx, cy) { const r = this.canvas.getBoundingClientRect(), { e, vp } = this.matrices(), i = M.inv(vp), q = M.point(i, (cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2, .9); return { o: e, d: V.norm(V.sub(q, e)) }; }
  groundAt(cx, cy) { const { o, d } = this.ray(cx, cy); if (d[1] > -.01) return null; const t = -o[1] / d[1]; return [o[0] + d[0] * t, o[2] + d[2] * t]; }
  pick(cx, cy) { // nearest plot box (building height, or flat ground) hit by the ray
    const { o, d } = this.ray(cx, cy); let best = 1e9, id = null;
    for (const p of S.plots) { const a = p.geo.rot * D, c = Math.cos(a), s = Math.sin(a), dx = o[0] - p.geo.x, dz = o[2] - p.geo.y, O = [dx * c + dz * s, o[1], -dx * s + dz * c], Q = [d[0] * c + d[2] * s, d[1], -d[0] * s + d[2] * c], f = footprint(p), h = this.heights.get(p.id) || 0;
      const box = (x0, x1, y0, y1, z0, z1) => { let n = 0, m = 1e9; for (const [ob, q, l, u] of [[O[0], Q[0], x0, x1], [O[1], Q[1], y0, y1], [O[2], Q[2], z0, z1]]) { if (Math.abs(q) < 1e-9) { if (ob < l || ob > u) return null; continue; } let a = (l - ob) / q, b = (u - ob) / q; if (a > b) [a, b] = [b, a]; n = Math.max(n, a); m = Math.min(m, b); } return n <= m ? n : null; };
      for (const t of [box(-p.frontage_m / 2, p.frontage_m / 2, -.2, .2, -p.depth_m / 2, p.depth_m / 2), h ? box(-f.w / 2, f.w / 2, 0, h, f.y - f.d / 2, f.y + f.d / 2) : null]) if (t != null && t < best) { best = t; id = p.id; } }
    return id;
  }
  project(x, y, z, vp = this.vp) { if (!vp) return null; const q = M.point(vp, x, y, z), r = this.box || (this.box = this.canvas.getBoundingClientRect()); return q[3] <= 0 ? null : [(q[0] * .5 + .5) * r.width, (.5 - q[1] * .5) * r.height, q[3]]; }

  setLight(n, now) { const b = this.light(n); if (now || reduced()) { this.L = b; this.tw = null; this.dirtyShadow = this.dirtyRefl = true; } else this.tw = { a: this.L, b, t0: performance.now(), ms: 1800 }; }
  /* sunrise to night on one scale: the sun moves, and the colours follow its height */
  setTime(h) {
    const f = (h - 6.4) / 11.7, el = Math.sin(Math.PI * Math.max(-.25, Math.min(1.25, f))) * 48, az = 95 + 170 * f, mix = (a, b, k) => { const o = {}; for (const i in a) if (i !== 'name' && i !== 'sun') o[i] = Array.isArray(a[i]) ? a[i].map((v, j) => v + (b[i][j] - v) * k) : a[i] + (b[i] - a[i]) * k; return o; }, D0 = this.light('day'), D1 = this.light('dusk'), N = this.light('night'), c = (a, b) => Math.max(0, Math.min(1, (el - a) / (b - a)));
    const o = el > 12 ? mix(D1, D0, c(12, 30)) : el > 2 ? mix(D1, D1, 0) : mix(N, D1, c(-9, 2)); if (el > -1) { o.sun = dir(az, Math.max(4, el)); o.sunC = o.sunC.map(v => v * Math.max(.05, Math.min(1, (el + 1) / 6))); } else { o.sun = N.sun; o.sunC = [...N.sunC]; } o.name = 'time'; this.L = o; this.tw = null; this.dirtyShadow = this.dirtyRefl = true;
  }
  tick(now) {
    const dt = Math.min(.1, (now - (this.last || now)) / 1000); this.last = now; if (!reduced()) this.time += dt; let move = false;
    if (this.drive) { if (this.drive(dt)) move = true; }
    else if (this.to) { const { from, to, t0, ms } = this.to, q = Math.min(1, (now - t0) / ms), e = q < .5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2, L = (a, b) => a + (b - a) * e; this.cam = { ...to, t: from.t.map((v, i) => L(v, to.t[i])), d: Math.exp(L(Math.log(from.d), Math.log(to.d))), yaw: L(from.yaw, to.yaw), p: L(from.p, to.p), fov: L(from.fov || 36, to.fov || 36) }; move = true; if (q >= 1) { this.cam = { ...to }; this.to = null; } }
    else if (this.follow) { const k = reduced() ? 1 : 1 - Math.exp(-dt * 3.2), f = this.norm(this.follow), c = this.cam, n = { ...f, t: c.t.map((v, i) => v + (f.t[i] - v) * k), d: c.d + (f.d - c.d) * k, yaw: c.yaw + (f.yaw - c.yaw) * k, p: c.p + (f.p - c.p) * k }; if (Math.abs(n.d - c.d) + Math.abs(n.yaw - c.yaw) * 100 + Math.abs(n.t[0] - c.t[0]) + Math.abs(n.p - c.p) * 100 > .002) move = true; this.cam = n; }
    else if (this.auto) { this.cam.yaw += dt * this.auto; move = true; }
    const ks = reduced() ? 1 : 1 - Math.exp(-dt * 4); for (const i of [0, 1]) { const d = this.shiftTo[i] - this.shift[i]; if (Math.abs(d) > .0005) { this.shift[i] += d * ks; move = true; } } this.mix += (this.mixTo - this.mix) * ks; this.wide += ((S.sel ? 0 : 1) - this.wide) * ks;
    if (this.tw) { const { a, b, t0, ms } = this.tw, q = Math.min(1, (now - t0) / ms), e = q * q * (3 - 2 * q), o = { name: b.name }; for (const k in a) if (k !== 'name') o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * e) : a[k] + (b[k] - a[k]) * e; o.sun = V.norm(o.sun); this.L = o; this.dirtyShadow = this.dirtyRefl = true; if (q >= 1) { this.L = b; this.tw = null; } }
    if (move || this.moved) this.dirtyRefl = true; this.moved = false;
  }

  /* ---------- drawing ---------- */
  draw(set, kinds) { let n = 0; for (const k of kinds) n += set.b[k].draw(); return n; }
  shadowPass() {
    const gl = this.gl, sun = this.L.sun, v = M.look([sun[0] * 900, sun[1] * 900, sun[2] * 900 - 30], [0, 0, -30]); let l = 1e9, r = -1e9, b = 1e9, t = -1e9; for (const x of [-500, 500]) for (const z of [-250, 225]) for (const y of [0, 30]) { const q = M.point(v, x, y, z); l = Math.min(l, q[0]); r = Math.max(r, q[0]); b = Math.min(b, q[1]); t = Math.max(t, q[1]); }
    this.shM = M.mul(M.ortho(l, r, b, t, 200, 1700), v); this.depthPass(this.fSh, this.q.shadow, this.shM, this.fixed_); this.dirtyShadow = false; this.nearKey = '';
  }
  depthPass(fb, size, vp, set) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, size, size); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); this.P.depth.set({ uVP: vp, uSway: 0 }); this.draw(set, this.kinds.solid); this.P.depthLeaf.set({ uVP: vp, uSway: 0, uLeaf: 3, uPeople: 15 }); this.draw(set, this.kinds.leaf); gl.disable(gl.POLYGON_OFFSET_FILL); }
  /* a second, finer shadow map that follows the camera when it is close to the ground */
  nearShadow(m) {
    const c = this.cam, D0 = c.eye ? 70 : c.d; this.useNear = this.q.near && D0 < 300; if (!this.useNear) return; const f = V.norm(V.sub(m.t, m.e)), half = Math.max(42, Math.min(150, D0 * .62)), C = c.eye ? [m.e[0] + f[0] * half * .7, 0, m.e[2] + f[2] * half * .7] : [m.t[0], 0, m.t[2]], g = half / 24, X = Math.round(C[0] / g) * g, Z = Math.round(C[2] / g) * g, H = Math.round(half / 6) * 6, key = [X, Z, H].join(); if (key === this.nearKey) return; this.nearKey = key; this.nearH = H;
    const s = this.L.sun, v = M.look([X + s[0] * 300, s[1] * 300, Z + s[2] * 300], [X, 0, Z]); this.shM2 = M.mul(M.ortho(-H, H, -H, H, 60, 560), v); this.cull(this.near, [X, 0, Z], this.shM2, true); this.depthPass(this.fSh2, 2048, this.shM2, this.near);
  }
  render() {
    const gl = this.gl, L = this.L, T = this.T, P = this.P, K = this.kinds, bind = (i, t, k = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(k, t); };
    bind(3, this.tLeaf); bind(15, this.tPeople); if (this.dirtyShadow) this.shadowPass(); const m = this.matrices(); this.vp = m.vp; this.nearShadow(m); this.moveActors(); if (this.dirtyRefl || !this.culled) { this.cull(this.main, m.e, m.vp); this.culled = true; }
    bind(0, this.tSh); bind(1, this.tSh2 || this.tSh); bind(2, this.tMat, gl.TEXTURE_2D_ARRAY); bind(4, this.tAtlas); bind(5, this.tMask); bind(6, this.tAux); bind(7, this.tField); bind(8, this.tCont); bind(9, this.tSdf); bind(10, this.tNrm); bind(12, this.tRoom, gl.TEXTURE_2D_ARRAY); bind(13, this.tSky, gl.TEXTURE_2D_ARRAY); bind(15, this.tCar, gl.TEXTURE_2D_ARRAY); bind(15, this.tPeople); bind(14, this.tSh2 || this.tSh); gl.bindSampler(14, this.raw);
    const u = { uSun: L.sun, uSunC: L.sunC, uZen: L.zen, uHor: L.hor, uAmb: L.amb, uGnd: L.gnd, uNight: L.night, uFog: L.fog, uTime: this.time, uSway: this.time, uSh: 0, uSh2: 1, uShM: this.shM, uShM2: this.shM2 || this.shM, uNear: this.useNear ? 1 : 0, uShPx: 1 / this.q.shadow, uShRaw: 14, uPen: 500 * .055 / (2 * (this.nearH || 50)) * 2048, uRoom: 12, uCar: 15, uPeople: 15, uSky: 13, uSkyW: L.skyW, uSkyK: L.skyK, uClip: 0, uMat: 2, uLeaf: 3, uAtlas: 4, uA2C: 0, uFocus: (.3 + .7 * this.wide) * Math.max(0, (this.mix - .3) / .7) * (1 - L.night * .5), uB: [G.B.x, G.B.y, G.B.w, G.B.h], uRows: this.lo ? 4 : G.TOWN.rows, uTown: [G.TOWN.x, G.TOWN.z, G.TOWN.z0, G.TOWN.half] };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.depthMask(true); let tri = 0;
    const sky = (vp, e) => { gl.depthMask(false); P.sky.set({ ...u, uInv: M.inv(vp), uEye: e }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); };
    const useR = !!T.refl; if (useR && (this.dirtyRefl || (this.rf = (this.rf || 0) + 1) % (this.mid ? 6 : 3) === 0)) { // mirrored in the water plane y = -0.7
      const mir = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, -1.4, 0, 1]), vp = M.mul(m.vp, mir), e = [m.e[0], -1.4 - m.e[1], m.e[2]], ur = { ...u, uVP: vp, uEye: e, uClip: 1, uNear: 0 }; T.refl.bind(); gl.clear(gl.DEPTH_BUFFER_BIT); sky(vp, e); P.solid.set(ur); this.draw(this.fixed_, K.solid); this.draw(this.towers, K.solid); this.draw(this.dyn, ['yacht']); P.leaf.set(ur); this.draw(this.fixed_, K.leaf); } this.dirtyRefl = false;
    bind(11, useR ? T.refl.tex : this.tNrm); const main = T.ms || T.main; main.bind(); gl.clear(gl.DEPTH_BUFFER_BIT); u.uEye = m.e; u.uVP = m.vp;
    P.solid.set(u); tri += this.draw(this.main, K.solid) + this.draw(this.dyn, K.solid) + this.draw(this.towers, K.solid);
    const a2c = !!T.ms; if (a2c) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); P.leaf.set({ ...u, uA2C: a2c ? 1 : 0 }); tri += this.draw(this.main, K.leaf); if (this.gk) tri += this.dyn.b.blades.draw(); tri += this.dyn.b.bill.draw() + this.draw(this.towers, ['trees', 'dunes']); if (a2c) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    P.ground.set({ ...u, uMask: 5, uAux: 6, uField: 7, uCont: 8, uSdf: 9 }); this.ground.draw(); sky(m.vp, m.e);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2); P.decal.set(u); this.decals.draw(); this.blobs.draw(); gl.disable(gl.POLYGON_OFFSET_FILL);
    P.water.set({ ...u, uSdf: 9, uNrm: 10, uRefl: 11, uRes: [this.W, this.H], uHasR: useR ? 1 : 0, uBoat: this.wake[0], uBoatD: this.wake[1] }); this.sea.draw();
    if (this.mix > .01) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -6); P.plot.set({ ...u, uMix: this.mix, uXray: 0 }); gl.bindVertexArray(this.pVao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, S.plots.length); if (this.mix > .5) { gl.depthFunc(gl.GREATER); P.plot.set({ uMix: this.mix * (.18 + .37 * this.wide), uXray: 1 }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, S.plots.length); gl.depthFunc(gl.LEQUAL); } gl.disable(gl.POLYGON_OFFSET_FILL); }
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); P.pane.set(u); this.main.b.pane.draw();
    if (this.ghostN) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); P.ghost.set({ ...u, uSway: 0 }); this.ghost.draw(); }
    if (L.night > .05) { gl.blendFunc(gl.ONE, gl.ONE); P.glow.set({ uVP: m.vp, uPx: this.H * 1.1, uNight: L.night }); gl.bindVertexArray(this.gVao); gl.drawArrays(gl.POINTS, 0, this.nGlow); }
    this.tris = Math.round(tri); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); const full = () => { gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    if (T.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.main.fb); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT | (this.q.ao ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST); }
    if (T.ao) { T.ao.bind(); bind(0, T.main.dt); P.ao.set({ uD: 0, uIP: M.inv(m.p), uTan: [m.p[0] / 2, m.p[5] / 2] }); full(); T.ao2.bind(); bind(0, T.ao.tex); P.blur.set({ uT: 0, uPx: [1 / T.ao.w, 1 / T.ao.h] }); full(); }
    let src = T.main; T.bl.forEach((t, i) => { t.bind(); bind(0, src.tex); P.down.set({ uT: 0, uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); full(); src = t; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.bl.length - 1; i > 0; i--) { const t = T.bl[i - 1]; t.bind(); bind(0, T.bl[i].tex); P.up.set({ uT: 0, uPx: [1 / T.bl[i].w, 1 / T.bl[i].h] }); full(); } gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.W, this.H); bind(0, T.main.tex); bind(1, T.bl[0].tex); bind(2, T.ao2 ? T.ao2.tex : this.tCont); P.post.set({ uT: 0, uBl: 1, uAO: 2, uHasAO: T.ao ? 1 : 0, uExp: L.exp, uTime: this.time, uBloom: L.bloom * .34 }); full();
  }
  start() { if (this.alive) return; this.alive = true; this.last = 0; this.box = null; const loop = now => { if (!this.alive) return; this.raf = requestAnimationFrame(loop); if (this.last) this.watch(now - this.last); this.tick(now); this.render(); this.after?.(); }; this.raf = requestAnimationFrame(loop); }
  stop() { this.alive = false; cancelAnimationFrame(this.raf); }
  /* keep it smooth: step quality down if frames are slow, and hand over to 2D if that is not enough */
  watch(ms) {
    if (this.fixed || document.hidden || ms > 1500) return; const f = this.frames; f.push(ms); if (f.length < 45) return; const med = [...f].sort((a, b) => a - b)[22]; this.frames = []; this.ms = med; if (med < 21) return;
    this.step = (this.step || 0) + 1; if (this.step === 1) this.q.dpr = Math.min(1, this.q.dpr); else if (this.step === 2) { this.q.ao = false; this.q.plant = 60; } else if (this.step === 3) { this.q.refl = false; this.q.near = false; this.q.lod *= .6; } else if (this.step === 4) { this.q.msaa = 0; this.q.dpr = .75; this.q.plant = 30; } else { if (med > 70) this.slow?.(); this.fixed = true; return; } this.resize();
  }

  /* ---------- stills, from the same scene ---------- */
  stillCam(kind, p) {
    const water = p.view === 'Lagoon' || p.view === 'Marina', out = (water ? -1 : 1) * p.geo.front, L = (x, y, h) => { const [a, b] = local(p, x, y); return [a, h, b]; };
    if (kind === 'street') return { eye: L(p.frontage_m * .50, p.geo.front * (p.depth_m / 2 + 11), 2.3), look: L(-p.frontage_m * .05, 0, 3.6), fov: 52, near: .8 };
    if (kind === 'plot') return { eye: L(0, out * (p.depth_m / 2 + (water ? 7 : -2)), 7.4), look: L(p.frontage_m * .3, out * (p.depth_m / 2 + 70), 3.2), fov: 56, near: 1 };
    if (kind === 'sheet') return { ...this.plotCam(p), d: p.district === 'TH' ? 120 : 165, p: .56, fov: 30, free: true };
    const c = this.plotCam(p); return { ...c, d: p.district === 'TH' ? 150 : 210, p: .4, fov: 40, free: true };
  }
  still(cam, light, w, h, mix = 0) {
    const keep = { cam: this.cam, L: this.L, shift: this.shift, mix: this.mix, wide: this.wide }; this.wide = S.sel ? 0 : 1; this.resize(w, h); this.cam = cam; this.shift = [0, 0]; this.mix = mix; if (light !== this.L.name || this.tw) { this.L = this.light(light); this.dirtyShadow = true; } this.dirtyRefl = true; this.nearKey = ''; this.render(); const url = this.canvas.toDataURL('image/jpeg', .86);
    if (keep.L !== this.L) this.dirtyShadow = true; Object.assign(this, keep); this.resize(); this.dirtyRefl = true; this.nearKey = ''; if (this.alive) this.render(); return url;
  }
  async shot(kind, p, light, w, h) { await new Promise(r => setTimeout(r, 30)); const sel = S.sel; S.sel = kind === 'plot' ? null : p.id; this.refresh(); this.setGhost(kind === 'plot' ? null : p); const u = this.still(this.stillCam(kind, p), light, w, h, kind === 'sheet' ? 1 : 0); S.sel = sel; this.refresh(); this.setGhost(sel && S.view === 'plan' ? S.byId.get(sel) : null); return u; }
}
