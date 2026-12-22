/* The 2D masterplan: plain SVG drawn from plots.json. Also the automatic fallback when 3D is not available. */
import { S, corners, local, matches, t, L, district, reduced } from './core.js';
const pts = a => a.map(p => p.join(',')).join(' ');
const line = a => 'M' + a.map(p => p.join(' ')).join('L');
const NS = 'http://www.w3.org/2000/svg';

export function planMarkup({ print = false, only = null } = {}) {
  const { site } = S, P = S.plots;
  const C = print
    ? { land: '#efe8da', sea: '#cfdcdd', park: '#d5dcc3', road: '#fff', edge: '#8b7a55', text: '#1a1712', beach: '#f7eed9', site: '#e2d8c3' }
    : { land: 'var(--p-land)', sea: 'url(#sea)', park: 'var(--p-park)', road: 'var(--p-road)', edge: 'var(--gold)', text: 'var(--sand)', beach: 'var(--p-beach)', site: 'var(--p-site)' };
  const w = site.waters.map(w => w.circle ? `<circle cx="${w.circle[0]}" cy="${w.circle[1]}" r="${w.circle[2]}"/>` : `<polygon points="${pts(w.poly)}"/>`).join('');
  
  return `<defs><linearGradient id="sea" gradientUnits="userSpaceOnUse" x1="0" y1="-420" x2="0" y2="0"><stop offset="0" stop-color="#0b1c22"/><stop offset="1" stop-color="#17424a"/></linearGradient>
  <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.6" height="5" fill="#000" opacity=".28"/></pattern></defs>
  <rect x="-1600" y="-900" width="3200" height="2400" fill="${C.land}"/>
  <g fill="${C.beach}">${site.beaches.map(b => `<polygon points="${pts(b)}"/>`).join('')}<circle cx="${site.waters[1].circle[0]}" cy="${site.waters[1].circle[1]}" r="97"/></g>
  <g fill="${C.sea}">${w}</g>
  <g fill="${C.beach}">${site.islands.map(i => `<circle cx="${i[0]}" cy="${i[1]}" r="${i[2]}"/>`).join('')}</g>
  <g fill="${C.park}">${site.parks.map(p => `<polygon points="${pts(p.poly)}"/>`).join('')}</g>
  <g fill="none" stroke="${C.road}" stroke-linejoin="round" stroke-linecap="round">${site.roads.map(r => `<path d="${line(r.pts)}" stroke-width="${r.w}"/>`).join('')}</g>
  <g fill="${C.road}">${site.piers.map(p => `<rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}"/>`).join('')}</g>
  <g class="sites" fill="${C.site}" stroke="${C.edge}" stroke-width=".7" stroke-dasharray="3 2">${site.amenities.filter(a => a.w).map(a => `<rect x="${-a.w / 2}" y="${-a.h / 2}" width="${a.w}" height="${a.h}" transform="translate(${a.x} ${a.y}) rotate(${a.rot})"/>`).join('')}</g>
  <g class="plots">${P.map(p => {
    let rot = p.geo.rot; while (rot > 90) rot -= 180; while (rot <= -90) rot += 180;
    const c = pts(corners(p)), f = S.cfg.statusColors[p.status], fs = Math.min(7.4, p.frontage_m / 4.6, p.depth_m / 3.2);
    const vert = p.frontage_m < 24 && p.depth_m > p.frontage_m; if (vert) { rot += 90; if (rot > 90) rot -= 180; }
    return `<g class="pl" data-id="${p.id}" data-status="${p.status}"${only && only !== p.id ? ' opacity=".35"' : ''}><polygon class="fill" points="${c}" fill="${f}" fill-opacity="${print ? .75 : .82}" stroke="${only === p.id ? '#000' : print ? '#fff' : 'var(--ink)'}" stroke-width="${only === p.id ? 3 : .8}"/>${p.status === 'Reserved' ? `<polygon points="${c}" fill="url(#hatch)" pointer-events="none"/>` : ''}<text x="${p.geo.x}" y="${p.geo.y}" transform="rotate(${rot} ${p.geo.x} ${p.geo.y})" font-size="${vert ? 6 : fs}" text-anchor="middle" dominant-baseline="central" fill="#12100c">${p.id}</text></g>`;
  }).join('')}</g>
  <g class="names" fill="${C.text}">
  ${site.amenities.map(a => `<text class="am" x="${a.x}" y="${a.y + (a.id === 'beach' ? -6 : a.id === 'marina' ? -50 : 0)}" text-anchor="middle">${t(a.name)}</text>`).join('')}</g>`;
}
export const HOME = { x: -525, y: -305, w: 1050, h: 560 };

export class Plan2D {
  constructor(svg, { hover, pick }) {
    this.svg = svg; this.v = { ...HOME }; this.atHome = true; this.draw();
    new ResizeObserver(() => { if (!svg.clientWidth) return; if (this.atHome) { this.v = this.homeView(); } this.apply(); }).observe(svg);
    let down = null; const ptrs = new Map();
    svg.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, e); down = { x: e.clientX, y: e.clientY, v: { ...this.v }, moved: false, gap: 0 }; if (ptrs.size === 2) down.gap = this.gap(ptrs); });
    svg.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) { hover(e.target.closest?.('.pl')?.dataset.id || null, e); return; }
      ptrs.set(e.pointerId, e);
      const k = this.scale();
      if (ptrs.size === 2) { const g = this.gap(ptrs); this.zoom(down.gap / g, ...this.mid(ptrs)); down.gap = g; down.moved = true; return; }
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { if (!down.moved) try { svg.setPointerCapture(e.pointerId); } catch {} down.moved = true; }
      if (down.moved) { this.v.x = down.v.x - (e.clientX - down.x) * k; this.atHome = false; this.v.y = down.v.y - (e.clientY - down.y) * k; this.apply(); }
    });
    const up = e => { ptrs.delete(e.pointerId); if (down && ptrs.size) down = { ...down, x: [...ptrs.values()][0].clientX, y: [...ptrs.values()][0].clientY, v: { ...this.v }, moved: true }; };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('click', e => { if (down?.moved) return; const id = e.target.closest?.('.pl')?.dataset.id; pick(id || null); });
    svg.addEventListener('pointerleave', () => hover(null));
    svg.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * .0012), e.clientX, e.clientY); }, { passive: false });
  }
  gap(m) { const [a, b] = [...m.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1; }
  mid(m) { const [a, b] = [...m.values()]; return [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2]; }
  scale() { const r = this.svg.getBoundingClientRect(); return Math.max(this.v.w / (r.width || 1), this.v.h / (r.height || 1)); }
  draw() { this.svg.innerHTML = planMarkup(); this.nodes = new Map([...this.svg.querySelectorAll('.pl')].map(n => [n.dataset.id, n])); this.apply(); this.update(); }
  apply() { const v = this.v, mid = (a, l, lo, hi) => Math.max(lo, Math.min(hi, a + l / 2)) - l / 2; v.x = mid(v.x, v.w, -620, 560); v.y = mid(v.y, v.h, -420, 320); this.svg.setAttribute('viewBox', `${this.v.x} ${this.v.y} ${this.v.w} ${this.v.h}`); this.svg.classList.toggle('far', this.scale() > 1.25); }
  zoom(k, cx, cy) {
    const r = this.svg.getBoundingClientRect(), s = this.scale();
    cx ??= r.left + r.width / 2; cy ??= r.top + r.height / 2;
    const w = Math.max(110, Math.min(1900, this.v.w * k)), q = w / this.v.w; if (q === 1) return;
    const px = (cx - r.left - r.width / 2) * s, py = (cy - r.top - r.height / 2) * s, mx = this.v.x + this.v.w / 2 + px, my = this.v.y + this.v.h / 2 + py;
    this.atHome = false; this.v.w *= q; this.v.h *= q; this.v.x = mx - px * q - this.v.w / 2; this.v.y = my - py * q - this.v.h / 2; this.apply();
  }
  homeView() { // fit the whole site into the part of the screen the filter panel leaves free
    const r = this.svg.getBoundingClientRect(), side = innerWidth > 820 ? 324 : 0, bar = innerWidth > 820 ? 60 : 0, k = Math.max(HOME.w / (r.width - side), HOME.h / (r.height - bar)) * (side ? 1 : .8), rtl = document.documentElement.dir === 'rtl', w = r.width * k, h = r.height * k;
    return { x: HOME.x + HOME.w / 2 - w / 2 - (rtl ? -1 : 1) * side * k / 2, y: HOME.y + HOME.h / 2 - h / 2 - bar * k / 2, w, h };
  }
  home() { this.fly(this.homeView()); this.atHome = true; }
  focus(p, inset) { // keep the plot clear of the open panel
    const r = this.svg.getBoundingClientRect(), w = 330, h = w * .55, k = r.width ? Math.max(w / r.width, h / r.height) : 0;
    this.fly({ x: p.geo.x - w / 2 + (inset?.x || 0) * k / 2, y: p.geo.y - h / 2 + (inset?.y || 0) * k / 2, w, h });
  }
  fly(to) {
    this.atHome = false; cancelAnimationFrame(this.raf); if (reduced() || document.hidden) { this.v = to; return this.apply(); }
    const a = { ...this.v }, t0 = performance.now();
    const step = n => { const q = Math.min(1, (n - t0) / 900), e = 1 - (1 - q) ** 4; for (const k in a) this.v[k] = a[k] + (to[k] - a[k]) * e; this.apply(); if (q < 1) this.raf = requestAnimationFrame(step); };
    this.raf = requestAnimationFrame(step);
  }
  update(hov) {
    for (const [id, n] of this.nodes) {
      const p = S.byId.get(id);
      n.classList.toggle('dim', !matches(p)); n.classList.toggle('sel', S.sel === id); n.classList.toggle('hov', hov === id);
      n.classList.toggle('fav', S.shortlist.includes(id));
    }
  }
}
