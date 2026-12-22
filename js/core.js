/* State, data access, filters, URLs, formatting. Everything on the page reads from here. */

export const S = {           // live state
  cfg: null, site: null, meta: null, plots: [], byId: new Map(),
  view: 'story', pane: 'map', dim: '3d', light: 'dusk',
  filters: {}, sel: null, compare: [], shortlist: [],
  cur: 'AED', units: 'sqft',
  design: null, time: null   // an example home {id,k,n,w,pool} and the hour, when the visitor chose them
};
const subs = new Set();
export const on = fn => subs.add(fn);
export const emit = what => subs.forEach(f => f(what));

export const STATUSES = ['Available', 'Reserved', 'Sold'];
export const CONDITIONS = ['Vacant & serviced', 'Infrastructure in progress', 'Under construction', 'Ready'];

/* ---------- persistence (optional: private windows and embeds may refuse it) ---------- */
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('anr.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('anr.' + k, JSON.stringify(v)); } catch { /* keep going without it */ } }
};

/* ---------- text ---------- */
export const t = (s, v) => {
  let o = s;
  if (v) for (const k in v) o = o.replaceAll(`{${k}}`, v[k]);
  return o;
};
export const L = (o, k = 'name') => o[k];
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const iso = s => `<bdi>${esc(s)}</bdi>`;
export const district = code => S.cfg.districts[code] || { name: code };

/* ---------- numbers ---------- */
const nf = new Intl.NumberFormat('en-US');
export const num = n => nf.format(Math.round(n));
export const toCur = (aed, cur = S.cur) => Math.round(aed * S.cfg.rates[cur]);          // whole units of the shown currency
export const money = (aed, cur = S.cur) => `${cur} ${num(toCur(aed, cur))}`;
export const moneyRaw = (v, cur = S.cur) => `${cur} ${num(v)}`;
export const short = (aed, cur = S.cur) => {
  const v = aed * S.cfg.rates[cur];
  if (cur === 'INR') return v >= 1e7 ? `INR ${(v / 1e7).toFixed(2)} Cr` : `INR ${(v / 1e5).toFixed(1)} L`;
  return v >= 1e6 ? `${cur} ${(v / 1e6).toFixed(2)}M` : `${cur} ${Math.round(v / 1e3)}K`;
};
export const areaVal = p => S.units === 'm2' ? p.area_m2 : p.area_sqft;
export const unit = () => S.units === 'm2' ? 'm²' : t('sq ft');
export const area = p => `${num(areaVal(p))} ${unit()}`;
export const gfa = p => `${num(S.units === 'm2' ? p.max_gfa_m2 : p.max_gfa_sqft)} ${unit()}`;
export const rateOf = p => S.units === 'm2' ? p.price_aed / p.area_m2 : p.aed_per_sqft;
export const perArea = p => `${S.cur} ${num(rateOf(p) * S.cfg.rates[S.cur])}`;
export const perUnit = () => `/ ${unit()}`;
export const walk = m => Math.max(1, Math.round(m / 80));
export const planText = p => { const q = p.payment_plan; return `${q.booking} / ${q.construction} / ${q.handover}`; };
export const isoDate = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };

/* ---------- filters: one function decides what matches, everywhere ---------- */
export const LISTS = ['district', 'use', 'status', 'view', 'condition'];
export function matches(p, f = S.filters) {
  for (const k of LISTS) if (f[k]?.length && !f[k].includes(p[k])) return false;
  if (f.ids?.length && !f.ids.includes(p.id)) return false;
  if (f.corner && !p.corner) return false;
  if (f.size && (p.area_sqft < f.size[0] || p.area_sqft > f.size[1])) return false;
  if (f.price && (p.price_aed < f.price[0] || p.price_aed > f.price[1])) return false;
  return true;
}
export const result = () => S.plots.filter(p => matches(p));
export const active = () => Object.keys(S.filters).length;
export const uniq = k => [...new Set(S.plots.map(p => p[k]))];
export const extent = k => [Math.min(...S.plots.map(p => p[k])), Math.max(...S.plots.map(p => p[k]))];
export function setFilter(k, v) {
  const f = { ...S.filters };
  if (v == null || v === false || (Array.isArray(v) && !v.length)) delete f[k]; else f[k] = v;
  S.filters = f; writeUrl(); emit('filters');
}
export const filterString = (f = S.filters) => Object.entries(f).map(([k, v]) =>
  `${k}=${k === 'size' || k === 'price' ? v.join('-') : Array.isArray(v) ? v.map(encodeURIComponent).join(',') : 1}`).join('&');
export function parseFilter(str) {
  const f = {};
  for (const part of (str || '').split('&')) {
    const i = part.indexOf('='); if (i < 0) continue;
    const k = part.slice(0, i), v = part.slice(i + 1);
    if (k === 'corner') f.corner = true;
    else if (k === 'size' || k === 'price') { const m = v.split('-').map(Number); if (m.length === 2 && m.every(isFinite)) f[k] = m; }
    else if (LISTS.includes(k) || k === 'ids') {
      const ok = new Set(k === 'ids' ? S.byId.keys() : uniq(k));
      const vals = v.split(',').map(x => { try { return decodeURIComponent(x); } catch { return ''; } }).filter(x => ok.has(x));
      if (vals.length) f[k] = vals;
    }
  }
  return f;
}

/* ---------- URLs ----------
   #plan  #filter/<f>  #list/<f>  #plot/LV-014[/<f>]  #compare/A,B  #shortlist  (anything else: the story page) */
export const extras = (light) => [S.design && S.design.id === S.sel ? `design=${S.design.k}-${S.design.n}-${S.design.w}-${S.design.pool ? 1 : 0}` : '', S.time != null ? `time=${S.time}` : light && S.light !== 'dusk' ? `light=${S.light}` : ''].filter(Boolean).join('&');
function readExtras(str, r) {
  const d = /(?:^|[/&])design=(\d+)-(\d+)-(\d+)-([01])/.exec(str), h = /(?:^|[/&])time=([\d.]+)/.exec(str), l = /(?:^|[/&])light=(day|dusk|night)/.exec(str);
  S.design = d && S.sel ? { id: S.sel, k: +d[1], n: +d[2], w: +d[3], pool: d[4] === '1' } : null; S.time = h && +h[1] >= 6 && +h[1] <= 21 ? +h[1] : null; if (l) r.light = l[1];
}
export function hash(light) {
  const f = [filterString(), extras(light)].filter(Boolean).join('&');
  if (S.view !== 'plan') return '';
  if (S.sel) return `#plot/${S.sel}${f ? '/' + f : ''}`;
  if (S.pane === 'list') return `#list${f ? '/' + f : ''}`;
  return f ? (filterString() ? '#filter/' : '#plan/') + f : '#plan';
}
let quiet = false;
export function writeUrl(push = false) {
  if (quiet) return;
  const h = hash(), url = location.pathname + location.search + h;
  if (h === location.hash || (h === '' && !location.hash)) return;
  try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch { /* sandboxed */ }
}
export function shareUrl(h) {
  const q = new URLSearchParams();
  if (S.cur !== S.cfg.currency) q.set('cur', S.cur);
  if (S.units !== S.cfg.units) q.set('units', S.units);
  const s = q.toString();
  return location.origin + location.pathname + (s ? '?' + s : '') + h;
}
export function readUrl() {
  let h = location.hash.slice(1); const i = h.indexOf('/');
  const head = i < 0 ? h : h.slice(0, i), rest = i < 0 ? '' : h.slice(i + 1);
  quiet = true;
  const r = { route: head };
  if (['plan', 'filter', 'list', 'plot', 'compare', 'shortlist'].includes(head)) {
    S.view = 'plan'; S.sel = null; S.pane = head === 'list' ? 'list' : 'map';
    if (head === 'plot') {
      const j = rest.indexOf('/'), id = (j < 0 ? rest : rest.slice(0, j)).toUpperCase();
      S.sel = S.byId.has(id) ? id : null; r.missing = S.sel ? null : id;
      S.filters = parseFilter(j < 0 ? '' : rest.slice(j + 1));
    } else S.filters = head === 'compare' ? S.filters : parseFilter(rest);
    if (head === 'compare') { const ids = rest.split(',').filter(x => S.byId.has(x)).slice(0, 3); if (ids.length) S.compare = ids; }
    readExtras(rest, r);
  } else { S.view = 'story'; S.sel = null; }
  quiet = false;
  return r;
}

/* ---------- payment plan: whole units, always adds up exactly ---------- */
export function schedule(p, plan, cur = S.cur) {
  const total = toCur(p.price_aed, cur);
  const share = pct => Math.round(total * pct / 100);
  const b = share(plan.booking), c = plan.handover === 0 ? total - b : share(plan.construction), h = total - b - c;
  const now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), now.getDate()), hq = /Q(\d) (\d+)/.exec(p.handover);
  const soon = new Date(start.getFullYear(), start.getMonth() + 2, 15);
  let end = hq ? new Date(+hq[2], hq[1] * 3 - 1, 15) : soon; if (end < soon) end = soon;
  const months = Math.max(1, (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth());
  const n = plan.construction ? Math.max(1, Math.min(8, Math.floor((months - 1) / 3))) : 0;
  const rows = [];
  if (plan.booking) rows.push({ label: 'Booking', date: start, pct: plan.booking, amount: b });
  let left = c;
  for (let i = 0; i < n; i++) {
    const a = i === n - 1 ? left : Math.floor(c / n); left -= a;
    rows.push({ label: 'Construction instalment {n}', n: i + 1, date: new Date(start.getFullYear(), start.getMonth() + 3 * (i + 1), 15), pct: plan.construction / n, amount: a });
  }
  if (plan.handover) rows.push({ label: 'Handover', date: end, pct: plan.handover, amount: h });
  return { total, rows };
}
export const monthYear = d => d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

/* ---------- geometry shared by the 2D plan, the 3D world and the sheets ---------- */
export function local(p, x, y) { const a = p.geo.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [p.geo.x + x * c - y * s, p.geo.y + x * s + y * c]; }
export const corners = p => { const w = p.frontage_m / 2, d = p.depth_m / 2; return [local(p, -w, -d), local(p, w, -d), local(p, w, d), local(p, -w, d)]; };
/* buildable footprint in plot-local metres (centre x,y and size) */
export function footprint(p) {
  const s = p.setbacks_m, w = p.frontage_m - 2 * s.side, d = p.footprint_m2 / w;
  return { w, d, y: p.geo.front * (p.depth_m / 2 - s.front - d / 2) };
}

/* ---------- WhatsApp / mail ---------- */
export const waLink = text => `https://wa.me/${S.cfg.contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
export const mailLink = (subject, body) => `mailto:${S.cfg.contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isPhone = () => matchMedia('(max-width: 820px)').matches;
