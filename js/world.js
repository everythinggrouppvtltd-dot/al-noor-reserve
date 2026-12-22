/* The 3D community: camera, render passes, picking, stills. Geometry comes from build.js, which reads plots.json. */
import { S, matches, footprint, local, reduced } from './core.js';
import { M, V, lin, program, mesh, target, INST } from './gl.js';
import * as G from './build.js';
import * as SH from './shaders.js';

const D = Math.PI / 180;
const dir = (az, el) => { const a = (az - S.site.bearingUp) * D, c = Math.cos(el * D); return [Math.sin(a) * c, Math.sin(el * D), -Math.cos(a) * c]; };
const LIGHTS = {
  day: { sun: [226, 47], sunC: [3.5, 3.2, 2.75], zen: [.10, .25, .52], hor: [.60, .69, .75], amb: [.42, .52, .64], gnd: [.27, .23, .18], night: 0, exp: .62, bloom: .25, fog: 1 / 9000 },
  dusk: { sun: [258, 13.5], sunC: [4.4, 2.35, 1.05], zen: [.10, .17, .36], hor: [.86, .47, .27], amb: [.26, .29, .42], gnd: [.25, .17, .12], night: .34, exp: .82, bloom: .5, fog: 1 / 6800 },
  night: { sun: [30, 34], sunC: [.16, .21, .34], zen: [.006, .011, .026], hor: [.045, .05, .078], amb: [.030, .040, .070], gnd: [.030, .024, .020], night: 1, exp: 1.25, bloom: .75, fog: 1 / 5600 }
};
export const CAMS = {
  arrive: [{ t: [30, 0, -190], d: 820, yaw: -.62, p: .17 }, { t: [-30, 0, -80], d: 560, yaw: -.30, p: .40 }],
  water: [{ t: [-110, 0, -110], d: 330, yaw: -2.35, p: .25 }, { t: [-215, 4, -110], d: 215, yaw: -2.75, p: .20 }],
  districts: [{ t: [40, 0, 0], d: 600, yaw: .12, p: .98 }, { t: [60, 0, 0], d: 520, yaw: .3, p: .84 }],
  amenities: [{ t: [-318, 4, -66], d: 165, yaw: 1.15, p: .24 }, { t: [-326, 5, -68], d: 110, yaw: .72, p: .17 }],
  connect: [{ t: [120, 0, 40], d: 640, yaw: -1.05, p: .24 }, { t: [420, 0, -60], d: 700, yaw: -1.25, p: .17 }],
  invest: [{ t: [320, 0, -60], d: 300, yaw: .85, p: .33 }, { t: [312, 4, -78], d: 215, yaw: .5, p: .25 }]
};

export class World {
  static supported() { try { const c = document.createElement('canvas'), g = c.getContext('webgl2', { failIfMajorPerformanceCaveat: !/[?&]3d=1/.test(location.search) }); const ok = !!(g && g.getExtension('EXT_color_buffer_float') || g && g.getExtension('EXT_color_buffer_half_float')); g?.getExtension('WEBGL_lose_context')?.loseContext(); return ok; } catch { return false; } }
  constructor(canvas, phone) {
    this.canvas = canvas; this.lo = phone; const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 not available'); gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
    this.q = phone ? { ground: 2048, shadow: 2048, msaa: 2, refl: false, dens: .42, dpr: 1.25 } : { ground: 4096, shadow: 4096, msaa: 4, refl: true, dens: 1, dpr: 1.5 };
    const mx = gl.getParameter(gl.MAX_TEXTURE_SIZE); this.q.ground = Math.min(this.q.ground, mx); this.q.shadow = Math.min(this.q.shadow, mx); this.q.msaa = Math.min(this.q.msaa, gl.getParameter(gl.MAX_SAMPLES));
    this.cam = { ...CAMS.arrive[0], fov: 36 }; this.to = null; this.shift = [0, 0]; this.shiftTo = [0, 0]; this.mix = 0; this.mixTo = 0; this.L = this.light('dusk'); this.time = 0; this.dirtyShadow = true; this.dirtyRefl = true; this.hov = null; this.ghostN = 0; this.frames = []; this.listeners = []; this.alive = false;
    this.programs(); this.scene(); this.resize();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.stop(); this.lost?.(); });
  }
  light(n) { const l = LIGHTS[n]; return { ...l, sun: dir(...l.sun), name: n }; }
  programs() {
    const gl = this.gl; this.P = { solid: program(gl, SH.solidVS, SH.solidFS), depth: program(gl, SH.depthVS, SH.depthFS), ground: program(gl, SH.groundVS, SH.groundFS), water: program(gl, SH.waterVS, SH.waterFS), sky: program(gl, SH.FULL, SH.skyFS), plot: program(gl, SH.plotVS, SH.plotFS), ghost: program(gl, SH.solidVS, SH.ghostFS), glow: program(gl, SH.glowVS, SH.glowFS), down: program(gl, SH.FULL, SH.downFS), up: program(gl, SH.FULL, SH.upFS), post: program(gl, SH.FULL, SH.postFS) };
    this.empty = gl.createVertexArray();
  }
  tex(src, { fmt, mips = true, repeat = false } = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (src.o) gl.texImage2D(gl.TEXTURE_2D, 0, src.f || gl.R8, src.w, src.h, 0, src.f ? gl.RGBA : gl.RED, gl.UNSIGNED_BYTE, src.o); else gl.texImage2D(gl.TEXTURE_2D, 0, fmt || gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D); const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a && mips) gl.texParameterf(gl.TEXTURE_2D, a.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(this.lo ? 4 : 8, gl.getParameter(a.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return t;
  }
  scene() {
    const gl = this.gl, q = this.q, T = G.terrain(); this.ground = this.indexed(T.v, T.i); this.sea = this.indexed(new Float32Array([-9000, -.7, -9000, 9000, -.7, -9000, 9000, -.7, 320, -9000, -.7, 320]), new Uint32Array([0, 2, 1, 0, 3, 2]));
    const pop = G.populate(q.dens); this.heights = pop.heights; const I = pop.I;
    this.meshes = { box: mesh(gl, G.prims.box(), I.box), cyl: mesh(gl, G.prims.cyl(), I.cyl), dome: mesh(gl, G.prims.dome(), I.dome), cone: mesh(gl, G.prims.cone(), I.cone), palm: mesh(gl, G.palm(), I.palm), tree: mesh(gl, G.tree(), I.tree), yacht: mesh(gl, G.yacht(), I.yacht), car: mesh(gl, G.car(), I.car) };
    this.ghost = mesh(gl, G.prims.box(), []);
    this.tMap = this.tex(G.paintGround(q.ground), { fmt: gl.SRGB8_ALPHA8 }); this.tGlow = this.tex(G.paintGlow(pop.lamps, q.ground / 4)); this.tSdf = this.tex(G.sdfData(this.lo ? 384 : 560), { mips: false });
    // tiling ripples
    const n = 256, H = new Float32Array(n * n), waves = []; let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const k = 1 + Math.floor(r() * r() * 15), a = r() * 6.283; waves.push([Math.round(k * Math.cos(a)), Math.round(k * Math.sin(a)), r() * 6.283, 1 / (k + 1)]); }
    const cs = Array.from({ length: n }, (_, i) => Math.cos(i / n * 2 * Math.PI)); for (const [a, b, p, w] of waves) { const o = Math.round(p / 6.283 * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] += w * cs[((a * x + b * y + o) % n + n) % n]; }
    const N = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, dx = H[y * n + (x + 1) % n] - H[i], dy = H[(y + 1) % n * n + x] - H[i]; N[i * 4] = 128 + dx * 330; N[i * 4 + 1] = 128 + dy * 330; N[i * 4 + 3] = 255; } this.tNrm = this.tex({ o: N, w: n, h: n, f: gl.RGBA8 }, { repeat: true });
    // plot number atlas
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#fff'; g.font = '25px "DM Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; S.plots.forEach((p, i) => g.fillText(p.id, (i % 8 + .5) * 128, (Math.floor(i / 8) + .5) * 32 + 1, 122)); this.tAtlas = this.tex(c);
    // plot overlay
    const vao = this.pVao = gl.createVertexArray(); gl.bindVertexArray(vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, 0, -.5, .5, 0, -.5, .5, 0, .5, -.5, 0, -.5, .5, 0, .5, -.5, 0, .5]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.pBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf); let o = 0; for (const [l, k] of [[3, 3], [4, 3], [5, 1], [6, 3], [7, 1], [8, 4], [9, 1]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, 64, o); gl.vertexAttribDivisor(l, 1); o += k * 4; }
    // lamp halos
    this.gVao = gl.createVertexArray(); gl.bindVertexArray(this.gVao); const gb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pop.lamps.flatMap(l => [l[0] + (l[3] ? 0 : Math.cos(l[2]) * 1.6), l[3] ? 3.3 : 6.8, l[1] + (l[3] ? 0 : Math.sin(l[2]) * 1.6), l[3] ? 3 : 6.5])), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); this.nGlow = pop.lamps.length; gl.bindVertexArray(null);
    // shadow map
    const z = q.shadow, st = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, st); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, z, z); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.tSh = st; this.fSh = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSh); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.refresh(); this.tris = Object.values(this.meshes).reduce((a, m) => a + m.n / 3 * m.count, 0) + T.i.length / 3;
  }
  indexed(v, i) { const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); gl.bindVertexArray(null); return { draw() { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, i.length, gl.UNSIGNED_INT, 0); } }; }

  /* plot overlay: one row per plot, re-uploaded when filters, hover or selection change */
  refresh(only) {
    const o = []; S.plots.forEach((p, i) => { const m = matches(p), sel = S.sel === p.id, hv = this.hov === p.id; let r = p.geo.rot; while (r > 180) r -= 360; while (r <= -180) r += 360; const flip = Math.abs(r) > 91; o.push(p.geo.x, .14, p.geo.y, p.frontage_m, 1, p.depth_m, p.geo.rot * D, ...lin(S.cfg.statusColors[p.status]), i, m || sel ? 1 : .16, sel ? 1 : hv ? .6 : 0, p.status === 'Available' && m && !reduced() ? 1 : 0, p.status === 'Reserved' ? 1 : p.status === 'Sold' ? 2 : 0, p.geo.front * (flip ? 2 : 1)); });
    const gl = this.gl; gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(o), gl.DYNAMIC_DRAW);
  }
  setGhost(p, n) {
    const o = []; if (p && p.condition !== 'Ready') { const f = footprint(p), H = p.district === 'MC' ? 4 : 3.6, c = lin(S.cfg.brand.accent); const [x, z] = local(p, 0, f.y); for (let i = 0; i < (n || p.storeys); i++) o.push(x, .2 + i * H, z, f.w - i * .02, H - .12, f.d - i * .02, p.geo.rot * D, ...c, 0); } this.ghost.update(o); this.ghostN = o.length;
  }
  resize(w, h, dpr) {
    const r = this.canvas.getBoundingClientRect(), gl = this.gl; dpr = dpr || Math.min(devicePixelRatio || 1, this.q.dpr); this.W = Math.max(2, Math.round((w || r.width || innerWidth) * (w ? 1 : dpr))); this.H = Math.max(2, Math.round((h || r.height || innerHeight) * (h ? 1 : dpr))); this.canvas.width = this.W; this.canvas.height = this.H;
    this.T && [this.T.ms, this.T.main, this.T.refl, ...this.T.bl].forEach(t => t && t.free()); const bl = []; let bw = this.W, bh = this.H; for (let i = 0; i < (this.lo ? 4 : 5); i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); bl.push(target(gl, bw, bh)); }
    const ms = this.q.msaa > 1 ? target(gl, this.W, this.H, { samples: this.q.msaa, depth: true }) : null; this.T = { ms: ms?.ok ? ms : null, main: target(gl, this.W, this.H, { depth: !ms?.ok }), refl: this.q.refl ? target(gl, this.W >> 1, this.H >> 1, { depth: true }) : null, bl }; this.dirtyRefl = true;
  }

  /* ---------- camera ---------- */
  aspectK() { return Math.max(1, Math.min(2.1, 1.3 / (this.W / this.H))); }
  eye(c) { if (c.eye) return { e: c.eye, t: c.look }; const d = c.d; return { e: [c.t[0] + d * Math.sin(c.yaw) * Math.cos(c.p), Math.max(1.6, c.t[1] + d * Math.sin(c.p)), c.t[2] + d * Math.cos(c.yaw) * Math.cos(c.p)], t: c.t }; }
  matrices(c = this.cam) { const { e, t } = this.eye(c), fov = (c.fov || 36) * D; const v = M.look(e, t), p = M.persp(fov, this.W / this.H, c.near || 1.5, 12000, this.shift[0], this.shift[1]); return { e, v, p, vp: M.mul(p, v) }; }
  norm(c) { return { fov: 36, ...c, d: c.free ? c.d : c.d * this.aspectK(), free: true }; } // story views are framed for landscape; pull back on tall screens
  fly(c, ms = 1600) {
    const from = { ...this.cam }, to = this.norm(c); let dy = (to.yaw - from.yaw) % (2 * Math.PI); if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI; to.yaw = from.yaw + dy;
    if (reduced() || !ms) { this.cam = to; this.to = null; this.moved = true; } else this.to = { from, to, t0: performance.now(), ms };
  }
  home() { const a = this.W / this.H, half = Math.tan(18 * D); const free = 1 - Math.abs(this.shiftTo[0]); const d = Math.max(980 / (2 * half * a * Math.min(1, free)), 560); return { t: [0, 0, 0], d: Math.min(1650, d), yaw: 0, p: 1.0, free: true }; }
  plotCam(p) { let y = -p.geo.rot * D; if (p.geo.front < 0) y += Math.PI; const base = Math.max(-.9, Math.min(.9, Math.atan2(Math.sin(y), Math.cos(y)))); return { t: [p.geo.x, 3, p.geo.y], d: (p.district === 'TH' ? 130 : 175) * Math.min(1.5, this.aspectK()), yaw: base * .6 + .25, p: .62, free: true }; }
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
  tick(now) {
    const dt = Math.min(.1, (now - (this.last || now)) / 1000); this.last = now; if (!reduced()) this.time += dt; let move = false;
    if (this.to) { const { from, to, t0, ms } = this.to, q = Math.min(1, (now - t0) / ms), e = q < .5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2, L = (a, b) => a + (b - a) * e; this.cam = { ...to, t: from.t.map((v, i) => L(v, to.t[i])), d: Math.exp(L(Math.log(from.d), Math.log(to.d))), yaw: L(from.yaw, to.yaw), p: L(from.p, to.p) }; move = true; if (q >= 1) { this.cam = { ...to }; this.to = null; } }
    else if (this.follow) { const k = reduced() ? 1 : 1 - Math.exp(-dt * 3.2), f = this.norm(this.follow), c = this.cam, n = { ...f, t: c.t.map((v, i) => v + (f.t[i] - v) * k), d: c.d + (f.d - c.d) * k, yaw: c.yaw + (f.yaw - c.yaw) * k, p: c.p + (f.p - c.p) * k }; if (Math.abs(n.d - c.d) + Math.abs(n.yaw - c.yaw) * 100 + Math.abs(n.t[0] - c.t[0]) + Math.abs(n.p - c.p) * 100 > .002) move = true; this.cam = n; }
    else if (this.auto) { this.cam.yaw += dt * this.auto; move = true; }
    const ks = reduced() ? 1 : 1 - Math.exp(-dt * 4); for (const i of [0, 1]) { const d = this.shiftTo[i] - this.shift[i]; if (Math.abs(d) > .0005) { this.shift[i] += d * ks; move = true; } } this.mix += (this.mixTo - this.mix) * ks;
    if (this.tw) { const { a, b, t0, ms } = this.tw, q = Math.min(1, (now - t0) / ms), e = q * q * (3 - 2 * q), o = { name: b.name }; for (const k in a) if (k !== 'name') o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * e) : a[k] + (b[k] - a[k]) * e; o.sun = V.norm(o.sun); this.L = o; this.dirtyShadow = this.dirtyRefl = true; if (q >= 1) { this.L = b; this.tw = null; } }
    if (move || this.moved) this.dirtyRefl = true; this.moved = false;
  }

  /* ---------- drawing ---------- */
  solids(prog, u) { prog.set(u); for (const k in this.meshes) this.meshes[k].draw(); }
  shadowPass() {
    const gl = this.gl, sun = this.L.sun, v = M.look([sun[0] * 900, sun[1] * 900, sun[2] * 900 - 30], [0, 0, -30]); let l = 1e9, r = -1e9, b = 1e9, t = -1e9; for (const x of [-500, 500]) for (const z of [-250, 225]) for (const y of [0, 30]) { const q = M.point(v, x, y, z); l = Math.min(l, q[0]); r = Math.max(r, q[0]); b = Math.min(b, q[1]); t = Math.max(t, q[1]); }
    this.shM = M.mul(M.ortho(l, r, b, t, 200, 1700), v); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSh); gl.viewport(0, 0, this.q.shadow, this.q.shadow); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); this.solids(this.P.depth, { uVP: this.shM, uSway: 0 }); gl.disable(gl.POLYGON_OFFSET_FILL); this.dirtyShadow = false;
  }
  render() {
    const gl = this.gl, L = this.L, T = this.T, P = this.P; if (this.dirtyShadow) this.shadowPass(); const m = this.matrices(); this.vp = m.vp;
    const bind = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
    bind(0, this.tSh); const u = { uSun: L.sun, uSunC: L.sunC, uZen: L.zen, uHor: L.hor, uAmb: L.amb, uGnd: L.gnd, uNight: L.night, uFog: L.fog, uTime: this.time, uSway: this.time, uSh: 0, uShM: this.shM, uShPx: 1 / this.q.shadow, uClip: 0, uFocus: Math.max(0, (this.mix - .3) / .7) * (1 - L.night * .5), uB: [G.B.x, G.B.y, G.B.w, G.B.h] };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
    const sky = (vp, e) => { gl.depthMask(false); P.sky.set({ ...u, uInv: M.inv(vp), uEye: e }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); };
    const useR = !!T.refl; if (useR && this.dirtyRefl) { // mirrored in the water plane y = -0.7
      const mir = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, -1.4, 0, 1]), vp = M.mul(m.vp, mir), e = [m.e[0], -1.4 - m.e[1], m.e[2]]; T.refl.bind(); gl.clear(gl.DEPTH_BUFFER_BIT); bind(0, this.tSh); sky(vp, e); this.solids(P.solid, { ...u, uVP: vp, uEye: e, uClip: 1 }); this.dirtyRefl = false; }
    const main = T.ms || T.main; main.bind(); gl.clear(gl.DEPTH_BUFFER_BIT); u.uEye = m.e; u.uVP = m.vp;
    this.solids(P.solid, u);
    bind(1, this.tMap); bind(2, this.tGlow); P.ground.set({ ...u, uMap: 1, uGlow: 2 }); this.ground.draw(); sky(m.vp, m.e);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); bind(3, this.tSdf); bind(4, this.tNrm); bind(5, useR ? T.refl.tex : this.tNrm); P.water.set({ ...u, uSdf: 3, uNrm: 4, uRefl: 5, uRes: [this.W, this.H], uHasR: useR ? 1 : 0 }); this.sea.draw();
    if (this.mix > .01) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4); bind(1, this.tAtlas); P.plot.set({ ...u, uAtlas: 1, uMix: this.mix }); gl.bindVertexArray(this.pVao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, S.plots.length); if (this.mix > .5) { gl.depthFunc(gl.GREATER); P.plot.set({ uMix: this.mix * .55 }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, S.plots.length); gl.depthFunc(gl.LEQUAL); } gl.disable(gl.POLYGON_OFFSET_FILL); }
    if (this.ghostN) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); P.ghost.set({ ...u, uSway: 0 }); this.ghost.draw(); }
    if (L.night > .05) { gl.blendFunc(gl.ONE, gl.ONE); P.glow.set({ uVP: m.vp, uPx: this.H * 1.1, uNight: L.night }); gl.bindVertexArray(this.gVao); gl.drawArrays(gl.POINTS, 0, this.nGlow); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty);
    if (T.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.main.fb); gl.blitFramebuffer(0, 0, this.W, this.H, 0, 0, this.W, this.H, gl.COLOR_BUFFER_BIT, gl.NEAREST); }
    let src = T.main; T.bl.forEach((t, i) => { t.bind(); bind(0, src.tex); P.down.set({ uT: 0, uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); gl.drawArrays(gl.TRIANGLES, 0, 3); src = t; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.bl.length - 1; i > 0; i--) { const t = T.bl[i - 1]; t.bind(); bind(0, T.bl[i].tex); P.up.set({ uT: 0, uPx: [1 / T.bl[i].w, 1 / T.bl[i].h] }); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.W, this.H); bind(0, T.main.tex); bind(1, T.bl[0].tex); P.post.set({ uT: 0, uBl: 1, uExp: L.exp, uTime: this.time, uBloom: L.bloom * .34 }); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  start() { if (this.alive) return; this.alive = true; this.last = 0; this.box = null; const loop = now => { if (!this.alive) return; this.raf = requestAnimationFrame(loop); if (this.last) this.watch(now - this.last); this.tick(now); this.render(); this.after?.(); }; this.raf = requestAnimationFrame(loop); }
  stop() { this.alive = false; cancelAnimationFrame(this.raf); }
  /* keep it smooth: step quality down if frames are slow, and hand over to 2D if that is not enough */
  watch(ms) {
    if (this.fixed || document.hidden || ms > 1500) return; const f = this.frames; f.push(ms); if (f.length < 45) return; const med = [...f].sort((a, b) => a - b)[22]; this.frames = []; this.ms = med; if (med < 24) return;
    this.step = (this.step || 0) + 1; if (this.step === 1) this.q.dpr = 1; else if (this.step === 2) this.q.refl = false; else if (this.step === 3) { this.q.msaa = 0; this.q.dpr = .75; } else { if (med > 70) this.slow?.(); this.fixed = true; return; } this.resize();
  }

  /* ---------- stills, from the same scene ---------- */
  stillCam(kind, p) {
    const water = p.view === 'Lagoon' || p.view === 'Marina', out = (water ? -1 : 1) * p.geo.front, L = (x, y, h) => { const [a, b] = local(p, x, y); return [a, h, b]; };
    if (kind === 'street') return { eye: L(p.frontage_m * .62, p.geo.front * (p.depth_m / 2 + 11), 2.3), look: L(-p.frontage_m * .05, 0, 3.6), fov: 52, near: 4 };
    if (kind === 'plot') return { eye: L(0, out * (p.depth_m / 2 + (water ? 7 : -2)), 7.4), look: L(p.frontage_m * .3, out * (p.depth_m / 2 + 70), 3.2), fov: 56, near: 1 };
    if (kind === 'sheet') return { ...this.plotCam(p), d: p.district === 'TH' ? 120 : 165, p: .56, fov: 30, free: true };
    const c = this.plotCam(p); return { ...c, d: p.district === 'TH' ? 150 : 210, p: .4, fov: 40, free: true };
  }
  still(cam, light, w, h, mix = 0) {
    const keep = { cam: this.cam, L: this.L, shift: this.shift, mix: this.mix }; this.resize(w, h); this.cam = cam; this.shift = [0, 0]; this.mix = mix; if (light !== this.L.name || this.tw) { this.L = this.light(light); this.dirtyShadow = true; } this.dirtyRefl = true; this.render(); const url = this.canvas.toDataURL('image/jpeg', .86);
    if (keep.L !== this.L) this.dirtyShadow = true; Object.assign(this, keep); this.resize(); this.dirtyRefl = true; if (this.alive) this.render(); return url;
  }
  async shot(kind, p, light, w, h) { await new Promise(r => setTimeout(r, 30)); const sel = S.sel; S.sel = kind === 'plot' ? null : p.id; this.refresh(); this.setGhost(kind === 'plot' ? null : p); const u = this.still(this.stillCam(kind, p), light, w, h, kind === 'sheet' ? 1 : 0); S.sel = sel; this.refresh(); this.setGhost(sel && S.view === 'plan' ? S.byId.get(sel) : null); return u; }
}
