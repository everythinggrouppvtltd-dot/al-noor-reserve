/* A very small WebGL2 layer: matrices, programs, meshes, instancing, render targets. No dependencies. */
export const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(fov, asp, n, f, sx = 0, sy = 0) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, -sx, -sy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  ortho(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]); },
  look(e, c, up = [0, 1, 0]) { const z = V.norm(V.sub(e, c)), x = V.norm(V.cross(up, z)), y = V.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]); },
  inv(m) { // general 4x4 inverse
    const a = [...m], o = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    for (let i = 0; i < 4; i++) {
      let p = i; for (let r = i + 1; r < 4; r++) if (Math.abs(a[i * 4 + r]) > Math.abs(a[i * 4 + p])) p = r;
      for (let c = 0; c < 4; c++) { [a[c * 4 + i], a[c * 4 + p]] = [a[c * 4 + p], a[c * 4 + i]];[o[c * 4 + i], o[c * 4 + p]] = [o[c * 4 + p], o[c * 4 + i]]; }
      const d = a[i * 4 + i]; for (let c = 0; c < 4; c++) { a[c * 4 + i] /= d; o[c * 4 + i] /= d; }
      for (let r = 0; r < 4; r++) if (r !== i) { const f = a[i * 4 + r]; for (let c = 0; c < 4; c++) { a[c * 4 + r] -= f * a[c * 4 + i]; o[c * 4 + r] -= f * o[c * 4 + i]; } }
    }
    return new Float32Array(o);
  },
  point(m, x, y, z) { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w, w]; }
};
export const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }
};
export const lin = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2); };

export function program(gl, vs, fs, attrs = {}) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n' + src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) + src.split('\n').map((l, i) => `${i + 3}: ${l}`).join('\n').slice(0, 400));
    gl.attachShader(p, s);
  }
  for (const k in attrs) gl.bindAttribLocation(p, attrs[k], k);
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = [gl.getUniformLocation(p, a.name), a.type]; }
  return {
    p, u, set(o) {
      gl.useProgram(p);
      for (const k in o) {
        const q = u[k]; if (!q) continue; const [l, t] = q, v = o[k];
        if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v);
        else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v); else gl.uniform1i(l, v);
      }
      return this;
    }
  };
}
/* mesh: interleaved position(3) normal(3) colour(3); instances: position(3) scale(3) rotation(1) colour(3) material(1) */
export const INST = 11;
export function mesh(gl, verts, inst, stride = INST) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.DYNAMIC_DRAW);
  let o = 0; for (const [loc, n] of [[3, 3], [4, 3], [5, 1], [6, 3], [7, 1]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, o); gl.vertexAttribDivisor(loc, 1); o += n * 4; }
  gl.bindVertexArray(null);
  return { n: verts.length / 9, count: inst.length / stride, draw() { if (!this.count) return; gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.n, this.count); },
    update(a) { gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW); this.count = a.length / stride; } };
}
export function target(gl, w, h, { fmt = gl.RGBA16F, depth = false, samples = 0 } = {}) {
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); let tex = null; const rbs = [];
  if (samples) { const r = gl.createRenderbuffer(); rbs.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r); }
  else { tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); }
  if (depth) { const r = gl.createRenderbuffer(); rbs.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  return { fb, tex, w, h, ok, bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); }, free() { gl.deleteFramebuffer(fb); if (tex) gl.deleteTexture(tex); rbs.forEach(r => gl.deleteRenderbuffer(r)); } };
}

/* ---------- primitive shapes, all as triangle soup with flat normals ---------- */
export function soup() {
  const v = []; const W = [1, 1, 1];
  const tri = (a, b, c, col = W, n) => { n = n || V.norm(V.cross(V.sub(b, a), V.sub(c, a))); const cs = Array.isArray(col[0]) ? col : [col, col, col], ns = Array.isArray(n[0]) ? n : [n, n, n];[a, b, c].forEach((p, i) => v.push(...p, ...ns[i], ...cs[i])); };
  const quad = (a, b, c, d, col, n) => { const cs = col && Array.isArray(col[0]) ? col : null; tri(a, b, c, cs ? [cs[0], cs[1], cs[2]] : col, n); tri(a, c, d, cs ? [cs[0], cs[2], cs[3]] : col, n); };
  const box = (cx, y0, cz, w, h, d, col) => { const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h;
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col); quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col); quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col); };
  return { v, tri, quad, box };
}
export function lathe(profile, n, smooth = true) { // profile: [radius, y] from bottom to top
  const s = soup(), P = (r, y, i) => [r * Math.sin(i / n * 2 * Math.PI), y, r * Math.cos(i / n * 2 * Math.PI)];
  for (let k = 0; k < profile.length - 1; k++) { const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], N = i => { const a = i / n * 2 * Math.PI, l = Math.hypot(y1 - y0, r1 - r0) || 1; return [Math.sin(a) * (y1 - y0) / l, (r0 - r1) / l, Math.cos(a) * (y1 - y0) / l]; };
    for (let i = 0; i < n; i++) { const a = P(r0, y0, i), b = P(r0, y0, i + 1), c = P(r1, y1, i + 1), d = P(r1, y1, i), na = N(smooth ? i : i + .5), nb = N(smooth ? i + 1 : i + .5); if (r0) s.tri(a, b, c, undefined, [na, nb, nb]); if (r1) s.tri(a, c, d, undefined, [na, nb, na]); } }
  return s.v;
}
