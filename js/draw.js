/* Small SVG drawings: dimensioned plot, massing, sun path, location map. */
import { S, t, L, num, footprint, esc } from './core.js';
const m = v => `${Number.isInteger(v) ? v : v.toFixed(1)} m`;

export function plotDrawing(p, paper) {
  const w = p.frontage_m, d = p.depth_m, s = p.setbacks_m, f = footprint(p), pad = 13, line = paper ? '#8b7a55' : 'var(--gold)', txt = paper ? '#1a1712' : 'var(--sand)', soft = paper ? '#9a8d74' : '#8d8269';
  // drawn with the road at the bottom, whatever way the plot faces
  const W = Math.max(w + pad * 2 + 6, 44), H = d + 18.5, x0 = (W - w) / 2, y0 = pad - 4, fs = W / 27;
  const fy = y0 + d - s.front - f.d, north = -(p.facing_deg + 180);
  const T = (x, y, str, a = 'middle', r = 0) => `<text x="${x}" y="${y}" text-anchor="${a}" ${r ? `transform="rotate(${r} ${x} ${y})"` : ''} style="font-size:${fs}px" fill="${txt}">${str}</text>`;
  const dim = (x1, y1, x2, y2) => { const v = x1 === x2, k = .9; return `<path d="M${x1} ${y1}L${x2} ${y2}M${v ? `${x1 - k} ${y1}h${2 * k}M${x2 - k} ${y2}h${2 * k}` : `${x1} ${y1 - k}v${2 * k}M${x2} ${y2 - k}v${2 * k}`}" stroke="${line}" stroke-width=".18"/>`; };
  return `<svg class="dr" viewBox="0 0 ${W} ${H}" direction="ltr" role="img" aria-label="${esc(t('Plot drawing: {w} frontage, {d} depth', { w: m(w), d: m(d) }))}">
  <rect x="0" y="${y0 + d + 1.2}" width="${W}" height="7" fill="${paper ? '#ece5d6' : '#241f17'}"/>${T(W / 2, y0 + d + 5.6, t('Road'))}
  <rect x="${x0}" y="${y0}" width="${w}" height="${d}" fill="${S.cfg.statusColors[p.status]}" fill-opacity=".13" stroke="${line}" stroke-width=".4"/>
  <rect x="${x0 + s.side}" y="${y0 + s.rear}" width="${w - 2 * s.side}" height="${d - s.front - s.rear}" fill="none" stroke="${soft}" stroke-width=".2" stroke-dasharray="1 .8"/>
  <rect x="${x0 + s.side}" y="${fy}" width="${f.w}" height="${f.d}" fill="${paper ? '#d9c493' : 'var(--gold)'}" fill-opacity=".24" stroke="${line}" stroke-width=".22"/>
  ${T(W / 2, fy + f.d / 2, p.height)}${T(W / 2, fy + f.d / 2 + fs * 1.3, `${num(p.footprint_m2)} m²`)}
  ${dim(x0, y0 - 2.4, x0 + w, y0 - 2.4)}${T(W / 2, y0 - 3.4, m(w))}
  ${dim(x0 - 2.6, y0, x0 - 2.6, y0 + d)}${T(x0 - 3.7, y0 + d / 2, m(d), 'middle', -90)}
  ${dim(x0 + w * .8, y0 + d - s.front, x0 + w * .8, y0 + d)}${T(x0 + w * .8 - 1, y0 + d - s.front / 2 + fs * .35, m(s.front), 'end')}
  ${dim(x0 + w * .8, y0, x0 + w * .8, y0 + s.rear)}${T(x0 + w * .8 - 1, y0 + s.rear / 2 + fs * .35, m(s.rear), 'end')}
  ${dim(x0 + w - s.side, y0 + d * .3, x0 + w, y0 + d * .3)}${T(x0 + w + .8, y0 + d * .3 + fs * .35, m(s.side), 'start')}
  <g transform="translate(${W - 5} 6) rotate(${north})"><path d="M0 -3.6L1.8 2.6L0 1.3L-1.8 2.6Z" fill="${line}"/></g>${T(W - 5, 12, t('N'))}</svg>`;
}

export function massing(p, n) {
  const w = p.frontage_m, d = p.depth_m, f = footprint(p), s = p.setbacks_m, fh = p.district === 'MC' ? 4 : 3.6, c = Math.cos(Math.PI / 6);
  const P = (x, y, z) => [(x - y) * c, (x + y) * .5 - z], str = a => a.map(q => P(...q).map(v => v.toFixed(2)).join(',')).join(' ');
  const x0 = s.side, x1 = x0 + f.w, y1 = d - s.front, y0 = y1 - f.d, H = n * fh, top = p.storeys * fh;
  const minX = -d * c - 3, maxX = w * c + 3, minY = Math.min(-3, (x0 + y0) * .5 - top - 5), maxY = (w + d) * .5 + 4, fs = (maxX - minX) / 26;
  let floors = ''; for (let i = 1; i < n; i++) floors += `<polyline points="${str([[x0, y1, i * fh], [x1, y1, i * fh], [x1, y0, i * fh]])}" fill="none" stroke="#14100a" stroke-width=".3"/>`;
  const ghost = n < p.storeys ? `<polygon points="${str([[x0, y0, top], [x1, y0, top], [x1, y1, top], [x0, y1, top]])}" fill="none" stroke="var(--gold)" stroke-width=".2" stroke-dasharray="1 .8"/><path d="${[[x1, y1], [x0, y1], [x1, y0]].map(q => `M${P(...q, H).join(' ')}L${P(...q, top).join(' ')}`).join('')}" stroke="var(--gold)" stroke-width=".2" stroke-dasharray="1 .8"/>` : '';
  const a = P(x1, y1, H / 2);
  return `<svg class="dr" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" direction="ltr" role="img" aria-label="${esc(t('Building volume: {n} storeys', { n }))}">
  <polygon points="${str([[0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0]])}" fill="${S.cfg.statusColors[p.status]}" fill-opacity=".16" stroke="var(--gold)" stroke-width=".3"/>
  <polygon points="${str([[x0, y1, 0], [x1, y1, 0], [x1, y1, H], [x0, y1, H]])}" fill="#b89d68"/><polygon points="${str([[x1, y1, 0], [x1, y0, 0], [x1, y0, H], [x1, y1, H]])}" fill="#7c6843"/><polygon points="${str([[x0, y0, H], [x1, y0, H], [x1, y1, H], [x0, y1, H]])}" fill="#ecd9ae"/>${floors}${ghost}
  <text x="${maxX - 1}" y="${minY + fs * 1.5}" text-anchor="end" style="font-size:${fs}px">${(H).toFixed(1)} m</text></svg>`;
}

const LAT = 25.2 * Math.PI / 180;
function sun(decl, h) { // hour angle in radians -> azimuth (deg from north), altitude (deg)
  const de = decl * Math.PI / 180, alt = Math.asin(Math.sin(LAT) * Math.sin(de) + Math.cos(LAT) * Math.cos(de) * Math.cos(h));
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(LAT) - Math.tan(de) * Math.cos(LAT)) * 180 / Math.PI + 180;
  return [az, alt * 180 / Math.PI];
}
export function sunPath(p) {
  const R = 44, xy = (az, alt) => { const r = R * (1 - alt / 90), a = az * Math.PI / 180; return [(r * Math.sin(a)).toFixed(1), (-r * Math.cos(a)).toFixed(1)]; };
  const path = decl => { const o = []; for (let h = -110; h <= 110; h += 4) { const [az, alt] = sun(decl, h * Math.PI / 180); if (alt >= 0) o.push(xy(az, alt).join(' ')); } return 'M' + o.join('L'); };
  const k = 24 / p.depth_m, w = p.frontage_m * k, d = 24, rot = p.facing_deg + 180;
  const lab = (x, y, s, c = 'var(--sand)') => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" style="font-size:5px;fill:${c}">${s}</text>`;
  return `<svg class="dr" viewBox="-78 -54 156 108" direction="ltr" role="img" aria-label="${esc(t('Sun path over the plot'))}"><circle r="${R}" fill="#15120d" stroke="var(--hair)" stroke-width=".5"/><circle r="${R / 2}" fill="none" stroke="var(--hair)" stroke-width=".3"/>
  <g transform="rotate(${rot})"><rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" fill="${S.cfg.statusColors[p.status]}" fill-opacity=".25" stroke="var(--gold)" stroke-width=".5"/><path d="M${-w / 2} ${d / 2}h${w}" stroke="var(--sand)" stroke-width="1.6"/></g>
  <path d="${path(23.4)}" fill="none" stroke="#f0a45c" stroke-width="1.1"/><path d="${path(-23.4)}" fill="none" stroke="#8fb7d6" stroke-width="1.1"/>
  ${lab(0, -49, t('N'), 'var(--gold)')}${lab(49, 0, t('E'))}${lab(0, 49, t('S'))}${lab(-49, 0, t('W'))}
  ${lab(60, -44, t('June'), '#f0a45c')}${lab(60, 44, t('December'), '#8fb7d6')}</svg>`;
}
export function sunText(p) {
  const b = p.facing_deg, side = a => { const q = (a % 360 + 360) % 360; return q > 45 && q < 135 ? 'am' : q > 225 && q < 315 ? 'pm' : q >= 135 && q <= 225 ? 'south' : 'north'; };
  const txt = { am: 'morning sun', pm: 'afternoon and evening sun', south: 'sun for most of a winter day', north: 'shade for most of the year' };
  return t('The road side gets {a}. The rear gets {b}.', { a: t(txt[side(b)]), b: t(txt[side(b + 180)]) });
}

export function locationMap() {
  const site = [392, 214], D = S.cfg.drives;
  const lbl = (x, y, a, s, c = '') => `<text x="${x}" y="${y}" text-anchor="${a}" ${c}>${esc(s)}</text>`;
  return `<svg viewBox="150 60 700 400" direction="ltr" role="img" aria-label="${esc(D.map(d => `${L(d)}: ${t('{n} min', { n: d.minutes })}`).join(', '))}" style="font:17px var(--sans)" fill="var(--sand)">
  <rect x="150" y="60" width="700" height="400" fill="#1b1711"/><path d="M150 60H850V96C790 110 760 128 716 150C650 186 600 214 540 236C520 243 508 236 498 224C486 208 470 204 452 208C430 214 420 232 404 232C388 232 380 218 366 224C352 230 350 252 330 268C290 312 230 372 150 430Z" fill="#12323a"/>
  <g fill="none" stroke="#3a342a" stroke-width="5"><path d="M190 460C300 372 400 318 520 284S760 210 850 150"/><path d="M300 460C420 392 560 360 850 300"/><path d="M610 268L650 460M392 240L420 326"/></g>
  <g fill="none" stroke="var(--hair)"><path d="M394 214a26 26 0 0 0 52 0M400 214a20 20 0 0 0 40 0"/></g>
  ${D.map((d, i) => { // the last stop is labelled above its dot, the others to the right, so routes never cross a label
    const up = i === D.length - 1, x = up ? d.x : d.x + 14, an = up ? 'middle' : 'start', mx = (site[0] + d.x) / 2, my = (site[1] + d.y) / 2 + (up ? 78 : 44);
    return `<path class="route" d="M${site[0] + 14} 236Q${mx} ${my} ${d.x} ${d.y}"/><circle cx="${d.x}" cy="${d.y}" r="6" fill="var(--gold)"/><g style="paint-order:stroke" stroke="#14110c" stroke-width="5" stroke-linejoin="round">${lbl(x, up ? d.y - 38 : d.y + 4, an, L(d))}<text x="${x}" y="${up ? d.y - 16 : d.y + 26}" text-anchor="${an}" fill="var(--gold)" style="font-family:var(--mono)">${esc(t('{n} min', { n: d.minutes }))}</text></g>`; }).join('')}
  <circle cx="406" cy="236" r="9" fill="var(--sand)"/><circle cx="406" cy="236" r="15" fill="none" stroke="var(--sand)"/>${lbl(390, 180, 'middle', L(S.cfg.project), 'style="font:27px var(--serif)"')}
  ${lbl(236, 150, 'middle', t('Arabian Gulf'), 'fill="#8fb0b3"')}</svg>`;
}
