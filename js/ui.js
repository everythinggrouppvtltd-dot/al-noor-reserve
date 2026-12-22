/* Filters, list, plot panel, dialogs and printable sheets. */
import * as C from './core.js';
import { S, t, L, esc, iso, $, $$, num, money, moneyRaw, short, area, perArea, perUnit, district, walk } from './core.js';
import { plotDrawing, massing, sunPath, sunText } from './draw.js';
import { planMarkup, HOME } from './plan2d.js';

export const hooks = { world: () => null, select() {}, layout() {}, ghost() {} };
let sort = { k: 'id', d: 1 };
const color = s => S.cfg.statusColors[s];
export const statusTag = s => `<span class="stat st-${s}"><i class="dot" style="--c:${color(s)}"></i>${t(s)}</span>`;
const heart = p => { const on = S.shortlist.includes(p.id); return `<button class="heart" data-act="fav" data-id="${p.id}" aria-pressed="${on}" aria-label="${esc(t('Shortlist {id}', { id: p.id }))}">${on ? '♥' : '♡'}</button>`; };

export function toast(s) { const n = $('#toast'); n.textContent = s; n.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => n.classList.remove('on'), 2600); }
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = document.createElement('textarea'); a.value = text; ($('dialog[open]') || document.body).append(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast(t('Link copied')); window.__copied = text;
}

/* ---------- filters ---------- */
export function renderFilters() {
  const f = S.filters, box = $('#filters');
  const counts = (k, v) => S.plots.filter(p => p[k] === v && C.matches(p, { ...f, [k]: null })).length;
  const group = (k, title, vals, lab) => `<fieldset><legend>${t(title)}</legend><div class="chips">${vals.map(v => `<label class="chip"><input type="checkbox" data-f="${k}" value="${esc(v)}" ${f[k]?.includes(v) ? 'checked' : ''}><span>${k === 'status' ? `<i class="dot ${v[0].toLowerCase()}" style="--c:${color(v)}"></i>` : ''}${esc(lab ? lab(v) : t(v))} <em>${counts(k, v)}</em></span></label>`).join('')}</div></fieldset>`;
  const range = (k, title, key, fmt) => { const [a, b] = C.extent(key), v = f[k] || [a, b], pc = x => (x - a) / (b - a) * 100 + '%';
    return `<fieldset><legend>${t(title)}<output class="num" id="o-${k}">${fmt(v)}</output></legend><div class="range" style="--a:${pc(v[0])};--b:${pc(v[1])}"><input type="range" data-r="${k}" data-i="0" min="${a}" max="${b}" step="any" value="${v[0]}" aria-label="${esc(t(title) + ', ' + t('minimum'))}"><input type="range" data-r="${k}" data-i="1" min="${a}" max="${b}" step="any" value="${v[1]}" aria-label="${esc(t(title) + ', ' + t('maximum'))}"></div></fieldset>`; };
  const keep = $('.f-body', box)?.scrollTop, foc = document.activeElement?.closest?.('#filters') && document.activeElement;
  const fk = foc && (foc.id ? '#' + foc.id : foc.dataset.f ? `[data-f="${foc.dataset.f}"][value="${CSS.escape(foc.value)}"]` : foc.dataset.act ? `[data-act="${foc.dataset.act}"]` : null);
  box.innerHTML = `<div class="f-head"><strong id="count"></strong><button class="x" data-act="closefilters" aria-label="${t('Close')}">×</button></div>
  <div class="f-body"><label class="field"><span>${t('Go to plot')}</span><input id="goto" list="ids" placeholder="LV-014" autocomplete="off" spellcheck="false" dir="ltr"></label><datalist id="ids">${S.plots.map(p => `<option>${p.id}</option>`).join('')}</datalist>
  ${f.ids ? `<fieldset><legend>${t('Hand-picked plots')}</legend><button class="btn" data-act="clearids">${t('{n} plots', { n: f.ids.length })} ×</button></fieldset>` : ''}
  ${group('status', 'Status', C.STATUSES)}${group('district', 'District', Object.keys(S.cfg.districts), v => L(district(v)))}
  ${range('price', 'Price', 'price_aed', fmtPrice)}${range('size', 'Plot size', 'area_sqft', fmtSize)}
  ${group('use', 'Use', C.uniq('use'))}${group('view', 'View', C.uniq('view'))}${group('condition', 'Condition', C.CONDITIONS)}
  <fieldset><legend>${t('Position')}</legend><label class="chip"><input type="checkbox" data-f="corner" ${f.corner ? 'checked' : ''}><span>${t('Corner plots only')}</span></label></fieldset></div>
  <div class="f-foot"><button class="btn" data-act="clear">${t('Clear all')}</button><button class="btn" data-act="share">${t('Copy link')}</button><button class="btn" data-act="pricelist">${t('Price list')}</button><button class="btn" data-act="csv">${t('CSV export')}</button></div>`;
  if (keep) $('.f-body', box).scrollTop = keep; if (fk) $(fk, box)?.focus({ preventScroll: true });
  renderCount();
}
const fmtPrice = v => `<bdi>${short(v[0])} – ${short(v[1]).replace(/^\w+ /, '')}</bdi>`;
const fmtSize = v => `<bdi>${v.map(x => num(S.units === 'm2' ? x / 10.7639 : x)).join(' – ')}</bdi> ${C.unit()}`;
export function renderChips() { // active filters, each removable on its own
  const f = S.filters, o = []; for (const k of C.LISTS) for (const v of f[k] || []) o.push([k, v, k === 'district' ? L(district(v)) : t(v)]);
  if (f.corner) o.push(['corner', '', t('Corner plots only')]); if (f.price) o.push(['price', '', f.price.map(v => short(v)).join(' – ').replace(/ – \w+ /, ' – ')]); if (f.size) o.push(['size', '', f.size.map(v => num(S.units === 'm2' ? v / 10.7639 : v)).join(' – ') + ' ' + C.unit()]); if (f.ids) o.push(['ids', '', t('Hand-picked plots')]);
  $('#chips').innerHTML = o.map(([k, v, l]) => `<button data-act="unfilter" data-k="${k}" data-v="${esc(v)}" aria-label="${esc(t('Remove filter: {f}', { f: l }))}"><bdi>${esc(l)}</bdi> ×</button>`).join('') + (o.length > 1 ? `<button data-act="clear">${t('Clear all')}</button>` : '');
}
export const countText = n => n === 1 ? t('1 plot matches') : t('{n} plots match', { n });
export function renderCount() {
  const r = C.result(), n = r.length;
  if ($('#count')) $('#count').textContent = countText(n);
  renderChips(); $('#openFilters b').textContent = n; $('#live').textContent = countText(n);
  $('#legend').innerHTML = C.STATUSES.map(s => `<span class="st-${s}"><i class="dot" style="--c:${color(s)}"></i>${t(s)} <b>${r.filter(p => p.status === s).length}</b></span>`).join('');
  $('#favn').textContent = S.shortlist.length;
}
export function bindFilters() {
  const box = $('#filters');
  box.addEventListener('change', e => {
    const n = e.target;
    if (n.dataset.f === 'corner') C.setFilter('corner', n.checked);
    else if (n.dataset.f) C.setFilter(n.dataset.f, $$(`[data-f="${n.dataset.f}"]:checked`, box).map(x => x.value));
    else if (n.id === 'goto') jump(n);
    else if (n.dataset.r) renderFilters();
  });
  const jump = n => { const id = n.value.trim().toUpperCase(); if (!id) return; if (S.byId.has(id)) { n.value = ''; hooks.select(id); } else toast(t('There is no plot {id}', { id })); };
  box.addEventListener('input', e => {
    const n = e.target, k = n.dataset.r; if (!k) return;
    const [i0, i1] = $$(`[data-r="${k}"]`, box), [lo, hi] = C.extent(k === 'price' ? 'price_aed' : 'area_sqft');
    if (+i0.value > +i1.value) n.value = n === i0 ? i1.value : i0.value;
    let a = +i0.value, b = +i1.value; const step = k === 'price' ? 10000 : 10;
    a = a <= lo ? lo : Math.floor(a / step) * step; b = b >= hi ? hi : Math.ceil(b / step) * step;
    n.parentNode.style.setProperty('--a', (a - lo) / (hi - lo) * 100 + '%'); n.parentNode.style.setProperty('--b', (b - lo) / (hi - lo) * 100 + '%');
    $('#o-' + k).innerHTML = (k === 'price' ? fmtPrice : fmtSize)([a, b]);
    drag = true; C.setFilter(k, a <= lo && b >= hi ? null : [a, b]); drag = false;
  });
}
export let drag = false;

/* ---------- list ---------- */
const COLS = [['id', 'Plot'], ['status', 'Status'], ['area_sqft', 'Size', 1], ['price_aed', 'Price', 1], ['aed_per_sqft', 'Rate', 1], ['district', 'District'], ['height', 'Height'], ['view', 'View'], ['condition', 'Condition'], ['handover', 'Handover']];
const hq = h => h === 'Ready now' ? 0 : +h.slice(3) * 10 + +h[1];
export function sorted() {
  const v = p => sort.k === 'handover' ? hq(p.handover) : sort.k === 'status' ? C.STATUSES.indexOf(p.status) : p[sort.k];
  return C.result().sort((a, b) => { const x = v(a), y = v(b); return (x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : 1) * (x === y ? 1 : sort.d); });
}
export function renderList() {
  const rows = sorted(), box = $('#list');
  if (!rows.length) { box.innerHTML = `<div class="empty"><h3>${t('No plots match these filters')}</h3><p>${t('Widen the price or size range, or clear the filters to start again.')}</p><button class="btn gold" data-act="clear">${t('Clear all')}</button></div>`; return; }
  const foc = document.activeElement?.closest?.('#list') && document.activeElement, key = foc && (foc.dataset.sort ? `[data-sort=${foc.dataset.sort}]` : foc.dataset.id ? `[data-act="${foc.dataset.act}"][data-id="${foc.dataset.id}"]` : 0);
  box.innerHTML = `<table><thead><tr>${COLS.map(([k, n, r]) => `<th scope="col" class="${r ? 'r' : ''}" ${sort.k === k ? `aria-sort="${sort.d > 0 ? 'ascending' : 'descending'}"` : ''}><button data-sort="${k}">${t(n)}${k === 'aed_per_sqft' ? ` ${S.cur} ${perUnit()}` : ''} ${sort.k === k ? (sort.d > 0 ? '↑' : '↓') : ''}</button></th>`).join('')}<th><span class="vh">${t('Actions')}</span></th></tr></thead><tbody>${rows.map(p => `<tr data-row="${p.id}"><td><button class="idb" data-act="open" data-id="${p.id}">${p.id}</button></td><td class="tx">${statusTag(p.status)}</td><td class="r">${iso(area(p))}</td><td class="r">${iso(money(p.price_aed))}</td><td class="r">${iso(num(C.rateOf(p) * S.cfg.rates[S.cur]))}</td><td class="tx">${esc(L(district(p.district)))}</td><td>${iso(p.height)}</td><td class="tx">${t(p.view)}</td><td class="tx">${t(p.condition)}</td><td>${iso(t(p.handover))}</td><td class="r"><button class="btn sm" data-act="cmp" data-id="${p.id}" aria-pressed="${S.compare.includes(p.id)}">${t('Compare')}</button>${heart(p)}</td></tr>`).join('')}</tbody></table>`;
  if (key) $(key, box)?.focus({ preventScroll: true });
}
$('#list').addEventListener('click', e => {
  const s = e.target.closest('[data-sort]'); if (s) { const k = s.dataset.sort; sort = { k, d: sort.k === k ? -sort.d : 1 }; return renderList(); }
  if (e.target.closest('button')) return; const r = e.target.closest('[data-row]'); if (r) hooks.select(r.dataset.row);
});

/* ---------- plot panel ---------- */
let plan = null, planFor = null, storeys = 0;
const STAGES = ['Land secured', 'Infrastructure', 'Construction', 'Handover'];
const stage = p => ({ 'Infrastructure in progress': 1, 'Vacant & serviced': 2, 'Under construction': 2, Ready: 3 })[p.condition];
const spec = p => [
  ['Use', t(p.use), 1], ['Plot size', `${iso(area(p))}`], [S.units === 'm2' ? 'In sq ft' : 'In m²', iso(S.units === 'm2' ? num(p.area_sqft) + ' ' + t('sq ft') : num(p.area_m2) + ' m²')], ['Frontage × depth', iso(`${p.frontage_m} × ${p.depth_m} m`)],
  ['Corner plot', t(p.corner ? 'Yes' : 'No'), 1], ['Permitted height', iso(p.height)], ['Maximum GFA', iso(C.gfa(p))], ['Condition', t(p.condition), 1],
  ['Facing', t(p.facing), 1], ['View', t(p.view), 1], ['To the beach', `${iso(num(p.beach_m) + ' m')}, ${t('{n} min', { n: walk(p.beach_m) })}`], ['To the clubhouse', `${iso(num(p.clubhouse_m) + ' m')}, ${t('{n} min', { n: walk(p.clubhouse_m) })}`],
  ['Payment plan', iso(C.planText(p))], ['Handover', iso(t(p.handover))], ['Title', t(p.title), 1], ['Registration', t(p.registration), 1], ['Last updated', iso(C.isoDate(p.last_updated))]
];
const dl = (p, cls = 'spec') => `<dl class="${cls}">${spec(p).map(([k, v, x]) => `<div><dt>${t(k)}</dt><dd class="${x ? 'tx' : ''}">${v}</dd></div>`).join('')}</dl>`;

/* Three sizes: 's' a slim bar, 'm' a side panel with tabs, 'l' everything at once. The choice is remembered. */
let size = ['s', 'm', 'l'].includes(C.store.get('panel', 's')) ? C.store.get('panel', 's') : 's', tab = 'overview';
export const panelSize = () => size;
export function setSize(z) { if (z === size && S.sel) return; size = z; C.store.set('panel', z); renderPanel(true); hooks.layout(); }
const TABS = { overview: 'Overview', build: 'Build', payment: 'Payment', location: 'Location' };
export function distances(p) { // on foot, along streets: about a quarter longer than the straight line
  const A = Object.fromEntries(S.site.amenities.map(a => [a.id, a])), far = a => Math.max(40, Math.round(Math.hypot(a.x - p.geo.x, a.y - p.geo.y) * 1.28 / 10) * 10);
  return [['Clubhouse', p.clubhouse_m], ['Beach', p.beach_m], ...['marina', 'park', 'school', 'mosque'].filter(k => A[k]).map(k => [A[k].name, far(A[k])])];
}
export function walkList(p) { const l = distances(p), mx = Math.max(...l.map(x => x[1])); return l.map(([n, m]) => `<li><span>${t(n)}</span><i style="--w:${Math.max(3, m / mx * 100)}%"></i><span class="num">${t('{n} min', { n: walk(m) })}</span></li>`).join(''); }
const SECT = {
  overview: p => `<div class="price"><span class="num" id="pprice">${iso(money(p.price_aed))}</span>${statusTag(p.status)}<span class="num">${iso(perArea(p) + ' ' + perUnit())}</span></div>
  ${p.status !== 'Available' ? `<p class="fine">${t(p.status === 'Sold' ? 'This plot is sold.' : 'This plot is reserved and may come back.')} <button class="btn" data-act="similar">${t('Show similar available plots')}</button></p>` : ''}
  <ul class="hl">${p.highlights.map(h => `<li>${t(h)}</li>`).join('')}</ul>
  ${hooks.world() ? `<div class="acts xa">${hooks.acts(p).map(([x, s]) => `<button class="btn" data-x="${x}">${t(s)}</button>`).join('')}</div>` : ''}
  <div class="acts"><button class="btn" data-act="share">${t('Copy link')}</button><button class="btn" data-act="cmp" data-id="${p.id}" aria-pressed="${S.compare.includes(p.id)}">${t('Compare')}</button><button class="btn" data-act="sheet">${t('Plot sheet')}</button><button class="btn" data-act="callback">${t('Call me back')}</button></div>
  <section>${dl(p)}</section>`,
  build: p => `<section id="mass"></section><section><h3>${t('Plot drawing')}</h3>${plotDrawing(p)}<p class="fine">${t('Dashed line: setbacks. Filled area: largest building footprint.')}</p></section>
  <section><h3>${t('Sun and orientation')}</h3>${sunPath(p)}<p class="fine">${sunText(p)} ${t('The thick edge is the road side.')}</p></section>`,
  payment: p => { const st = stage(p); return `<section id="calc"></section><section><h3>${t('Condition and handover')}</h3><ol class="tl">${STAGES.map((s, i) => `<li class="${i < st ? 'done' : i === st ? 'now' : ''}"><b>${t(s)}</b>${i < st ? t('Done') : i === st ? (st === 3 ? t('Ready now') : p.condition === 'Vacant & serviced' ? t('Ready to build') : t('Now')) : i === 3 ? iso(p.handover) : ''}</li>`).join('')}</ol></section>`; },
  location: p => `<section><h3>${t('On foot from this plot')}</h3><ul class="walks">${walkList(p)}</ul></section>
  ${hooks.world() ? `<section><h3>${t('Views from this plot')}</h3><div class="views" id="pviews"><button class="btn" data-act="views">${t('Show the views')}</button></div></section>` : ''}`
};
export function renderPanel(first) {
  const box = $('#panel'), p = S.byId.get(S.sel);
  document.body.classList.toggle('has-panel', !!p); document.body.dataset.panel = p ? size : '';
  if (!p) { box.hidden = true; return; }
  if (planFor !== p.id) { plan = { ...p.payment_plan }; planFor = p.id; storeys = p.storeys; tab = 'overview'; }
  const top = $('.p-body', box)?.scrollTop || 0, was = box.dataset.id + box.dataset.size + box.dataset.tab; box.hidden = false; Object.assign(box.dataset, { id: p.id, size, tab }); const same = was === p.id + size + tab;
  const close = `<button class="x" data-act="closepanel" aria-label="${t('Close')}">×</button>`, sz = (z, label, d) => `<button class="x sz" data-size="${z}" aria-label="${t(label)}" title="${t(label)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`;
  if (size === 's') box.innerHTML = `<h2 class="pid" id="pid" tabindex="-1"><bdi>${p.id}</bdi></h2><span class="b-st">${statusTag(p.status)}</span><span class="num b-pr" id="pprice">${iso(money(p.price_aed))}</span><span class="b-sz">${iso(area(p))}<small>${esc(L(district(p.district)))}</small></span>${heart(p)}<button class="btn" data-size="m">${t('Details')}</button>${hooks.world() ? (([x, s]) => `<button class="btn b-x" data-x="${x}">${t(s)}</button>`)(hooks.acts(p)[0]) : ''}<button class="btn gold" data-act="enquire">${t('Enquire')}</button>${close}`;
  else {
    box.innerHTML = `<button class="grab" aria-label="${t('Drag down for a smaller view')}"></button><div class="p-head"><div><h2 class="pid" id="pid" tabindex="-1"><bdi>${p.id}</bdi></h2><p>${esc(L(district(p.district)))}, ${t(p.view)}</p></div><div class="p-ctl">${heart(p)}${sz('s', 'Show only the short bar', 'M5 17h14')}${size === 'm' ? sz('l', 'Show everything', 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7') : sz('m', 'Back to the side panel', 'M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7')}${close}</div></div>
    ${size === 'm' ? `<div class="tabs" role="tablist">${Object.entries(TABS).map(([k, n]) => `<button role="tab" id="tab-${k}" data-tab="${k}" aria-selected="${tab === k}" tabindex="${tab === k ? 0 : -1}" aria-controls="ptab">${t(n)}</button>`).join('')}</div>` : ''}
    <div class="p-body" ${size === 'm' ? `id="ptab" role="tabpanel" aria-labelledby="tab-${tab}"` : ''}>${size === 'm' ? SECT[tab](p) : Object.keys(TABS).map(k => `<div class="col">${SECT[k](p)}</div>`).join('')}<p class="fine">${esc(L(S.cfg, 'disclaimer'))}</p></div>
    <div class="p-foot"><button class="btn gold" data-act="enquire">${t('Enquire')}</button><button class="btn" data-act="visit">${t('Book a site visit')}</button></div>`;
    renderMass(); renderCalc();
  }
  if (first) $('#pid').focus({ preventScroll: true }); else if (same && $('.p-body', box)) $('.p-body', box).scrollTop = top;
}
function renderMass() {
  if (!$('#mass')) return; const p = S.byId.get(S.sel), g = Math.round((S.units === 'm2' ? p.max_gfa_m2 : p.max_gfa_sqft) * storeys / p.storeys);
  $('#mass').innerHTML = `<h3>${t('What you can build')}</h3><div class="storeys" role="group" aria-label="${t('Storeys')}">${Array.from({ length: p.storeys }, (_, i) => `<button class="btn" data-st="${i + 1}" aria-pressed="${storeys === i + 1}" dir="ltr">${i ? 'G+' + i : 'G'}</button>`).join('')}</div>${massing(p, storeys)}<p class="fine">${t('Up to {g} of floor area at this height. Indicative volume, subject to approval.', { g: `${iso(num(g))} ${C.unit()}` })}</p>`;
}
function renderCalc(keep) {
  if (!$('#calc')) return;
  const p = S.byId.get(S.sel), { total, rows } = C.schedule(p, plan), names = { booking: 'Booking', construction: 'Construction', handover: 'Handover' };
  const table = `<table class="sched"><tbody>${rows.map(r => `<tr><td class="tx">${t(r.label, { n: r.n })}</td><td class="tx">${iso(C.monthYear(r.date))}</td><td class="r" data-amt="${r.amount}">${iso(num(r.amount))}</td></tr>`).join('')}</tbody><tfoot><tr><td class="tx">${t('Total')}</td><td>${plan.booking + plan.construction + plan.handover}%</td><td class="r" id="ctotal" data-total="${total}">${iso(moneyRaw(rows.reduce((a, r) => a + r.amount, 0)))}</td></tr></tfoot></table>`;
  if (keep) { $('#csched').innerHTML = table; for (const k in plan) for (const n of $$(`[data-c=${k}]`)) if (n !== keep) n.value = plan[k]; return; }
  $('#calc').innerHTML = `<h3>${t('Payment plan calculator')}</h3><div class="calc">${Object.keys(names).map(k => `<div class="ln"><span id="c-${k}">${t(names[k])}</span><input type="range" min="0" max="100" step="5" value="${plan[k]}" data-c="${k}" aria-labelledby="c-${k}"><input type="number" min="0" max="100" value="${plan[k]}" data-c="${k}" aria-label="${t(names[k])} %"></div>`).join('')}</div><div id="csched">${table}</div>
  <p class="fine">${t('Listed plan: {p}. Registration fees are not included. Illustrative, not financial advice.', { p: iso(C.planText(p)) })}${S.cur !== 'AED' ? ' ' + t('Converted at a fixed demo rate.') : ''}</p>`;
}
export function setPlan(k, v) { // the other two give way so the plan always totals 100
  v = Math.max(0, Math.min(100, Math.round(v) || 0)); const o = k === 'handover' ? ['construction', 'booking'] : k === 'construction' ? ['handover', 'booking'] : ['handover', 'construction'];
  plan[k] = v; plan[o[0]] = 100 - v - plan[o[1]]; if (plan[o[0]] < 0) { plan[o[1]] += plan[o[0]]; plan[o[0]] = 0; }
}
$('#panel').addEventListener('input', e => { const k = e.target.dataset.c; if (k) { setPlan(k, +e.target.value); renderCalc(e.target); } });
$('#panel').addEventListener('change', e => { if (e.target.dataset.c) e.target.value = plan[e.target.dataset.c]; });
$('#panel').addEventListener('click', e => { const n = e.target.closest('[data-st]'); if (n) { storeys = +n.dataset.st; renderMass(); $(`[data-st="${storeys}"]`).focus(); hooks.ghost(S.byId.get(S.sel), storeys); } });
$('#panel').addEventListener('click', e => { const z = e.target.closest('[data-size]'), b = e.target.closest('[data-tab]'); if (z && z !== $('#panel')) setSize(z.dataset.size); else if (b && b !== $('#panel')) { tab = b.dataset.tab; renderPanel(); $('#tab-' + tab).focus(); } });
{ // phone: drag the handle up for more, down for less
  let y = null; const box = $('#panel'), step = d => { const o = ['s', 'm', 'l'], i = o.indexOf(size) + d; if (i < 0) document.dispatchEvent(new CustomEvent('closepanel')); else if (o[i]) setSize(o[i]); };
  box.addEventListener('pointerdown', e => { if (e.target.closest('.grab') || size === 's' && C.isPhone() && !e.target.closest('button')) { y = e.clientY; try { box.setPointerCapture(e.pointerId); } catch { } } });
  box.addEventListener('pointerup', e => { if (y == null) return; const d = e.clientY - y; y = null; if (d > 30) step(-1); else if (d < -30) step(1); else if (size === 's') setSize('m'); });
  box.addEventListener('pointercancel', () => { y = null; });
  box.addEventListener('keydown', e => {
    if (e.target.closest('.grab') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); step(-1); }
    if (e.target.dataset.tab && /^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) { e.preventDefault(); const k = Object.keys(TABS), i = k.indexOf(tab); tab = e.key === 'Home' ? k[0] : e.key === 'End' ? k.at(-1) : k[(i + (e.key === 'ArrowRight' ? 1 : k.length - 1)) % k.length]; renderPanel(); $('#tab-' + tab).focus(); }
    if (e.key === 'Tab' && C.isPhone() && size === 'l') trap(e, box);
  });
}
export function trap(e, box) {
  const f = $$('button,a[href],input,select,summary', box).filter(n => n.offsetParent && !n.disabled); if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
}

/* ---------- dialogs ---------- */
export function dialog(title, body, { cls = '', tools = '' } = {}) {
  const d = $('#dlg'); d.className = cls;
  d.innerHTML = `<div class="d-head"><h2 id="dlgt" tabindex="-1">${title}</h2><div class="row">${tools}<button class="x" data-act="closedlg" aria-label="${t('Close')}">×</button></div></div><div class="d-body">${body}</div>`;
  if (!d.open) d.showModal(); d.scrollTop = 0; $('#dlgt').focus({ preventScroll: true }); return d;
}
let redo = null; export const refreshDialog = () => $('#dlg').open && redo && redo();
$('#dlg').addEventListener('close', () => { if ($('#dlg').open) return; redo = null; $('#dlg').innerHTML = ''; }); // may already have been reopened
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') { const r = e.target.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) e.target.close(); } });

export function compare() {
  redo = compare; const P = S.compare.map(id => S.byId.get(id));
  if (!P.length) return dialog(t('Compare plots'), `<div class="empty"><h3>${t('Nothing to compare yet')}</h3><p>${t('Press Compare on up to three plots, in the list or on a plot.')}</p></div>`);
  const best = (f, lo) => { const v = P.map(f), b = lo ? Math.min(...v) : Math.max(...v); return i => P.length > 1 && v[i] === b && new Set(v).size > 1; };
  const rows = [['Status', p => statusTag(p.status)], ['District', p => esc(L(district(p.district)))], ['Price', p => iso(money(p.price_aed)), best(p => p.price_aed, 1)], ['Rate', p => iso(perArea(p) + ' ' + perUnit()), best(p => p.aed_per_sqft, 1)], ['Plot size', p => iso(area(p)), best(p => p.area_m2)],
    ['Frontage × depth', p => iso(`${p.frontage_m} × ${p.depth_m} m`)], ['Corner plot', p => t(p.corner ? 'Yes' : 'No')], ['Permitted height', p => iso(p.height)], ['Maximum GFA', p => iso(C.gfa(p)), best(p => p.max_gfa_m2)], ['View', p => t(p.view)], ['Facing', p => t(p.facing)], ['To the beach', p => t('{n} min', { n: walk(p.beach_m) }), best(p => p.beach_m, 1)], ['To the clubhouse', p => t('{n} min', { n: walk(p.clubhouse_m) }), best(p => p.clubhouse_m, 1)], ['Condition', p => t(p.condition)], ['Payment plan', p => iso(C.planText(p))], ['Handover', p => iso(t(p.handover))]];
  dialog(t('Compare plots'), `<div class="scroll"><table class="cmp"><thead><tr><th></th>${P.map(p => `<th><button class="idb" data-act="open" data-id="${p.id}">${p.id}</button> <button class="x" data-act="cmp" data-id="${p.id}" aria-label="${esc(t('Remove {id}', { id: p.id }))}">×</button></th>`).join('')}</tr></thead><tbody>${rows.map(([k, f, b]) => `<tr><th scope="row">${t(k)}</th>${P.map((p, i) => `<td class="${b?.(i) ? 'best' : ''}">${f(p)}</td>`).join('')}</tr>`).join('')}<tr><th></th>${P.map(p => `<td>${plotDrawing(p)}</td>`).join('')}</tr></tbody></table></div><p class="fine">${t('Gold marks the best figure in a row.')}</p>`, { cls: 'tall', tools: `<button class="btn" data-act="sharecmp">${t('Copy link')}</button>` });
}
export function shortlist() {
  redo = shortlist; const P = S.shortlist.map(id => S.byId.get(id)).filter(Boolean);
  dialog(t('Shortlist'), P.length ? `<div class="scroll"><table><tbody>${P.map(p => `<tr><td><button class="idb" data-act="open" data-id="${p.id}">${p.id}</button></td><td class="tx">${statusTag(p.status)}</td><td>${iso(area(p))}</td><td class="r">${iso(money(p.price_aed))}</td><td class="r"><button class="btn sm" data-act="cmp" data-id="${p.id}" aria-pressed="${S.compare.includes(p.id)}">${t('Compare')}</button>${heart(p)}</td></tr>`).join('')}</tbody></table></div><div class="row"><button class="btn gold" data-act="enquireshort">${t('Enquire about these')}</button><button class="btn" data-act="showshort">${t('Show on the map')}</button></div>` : `<div class="empty"><h3>${t('Your shortlist is empty')}</h3><p>${t('Press the heart on any plot to keep it here on this device.')}</p></div>`, { tools: P.length ? `<button class="btn" data-act="shareshort">${t('Copy link')}</button>` : '' });
}

/* ---------- leads: everything opens in WhatsApp or mail, nothing is sent from here ---------- */
const lead = { name: '', phone: '', date: '', slot: '', plot: '' };
const TITLES = { enquire: 'Enquire', visit: 'Book a site visit', callback: 'Request a call back' };
export function enquire(kind = 'enquire', ids = null) {
  redo = null; const list = ids || (S.sel ? [S.sel] : null); lead.plot = list ? list.join(', ') : '';
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  if (!lead.date) lead.date = day(1); if (!lead.slot) lead.slot = S.cfg.siteVisitSlots[0];
  const slots = kind === 'enquire' ? '' : `<div class="field"><span>${t(kind === 'visit' ? 'Time slot' : 'Best time to call')}</span><div class="slots">${S.cfg.siteVisitSlots.map(s => `<label class="chip"><input type="radio" name="slot" value="${s}" ${lead.slot === s ? 'checked' : ''}><span class="num">${s}</span></label>`).join('')}</div></div>`;
  const d = dialog(t(TITLES[kind]), `<form class="d-body" style="padding:0" novalidate>
  ${ids && ids.length > 1 ? `<p>${t('About')}: <bdi class="num">${ids.join(', ')}</bdi></p>` : `<label class="field"><span>${t('Plot')}</span><select name="plot"><option value="">${t('The project in general')}</option>${S.plots.map(p => `<option value="${p.id}" ${lead.plot === p.id ? 'selected' : ''}>${p.id}, ${esc(L(district(p.district)))} (${t(p.status)})</option>`).join('')}</select></label>`}
  <label class="field"><span>${t('Your name')}</span><input name="name" autocomplete="name" value="${esc(lead.name)}" required aria-describedby="nerr"></label><p class="err" id="nerr" hidden>${t('Add your name so the agent knows who is writing.')}</p>
  ${kind === 'callback' ? `<label class="field"><span>${t('Phone number')}</span><input name="phone" type="tel" autocomplete="tel" dir="ltr" value="${esc(lead.phone)}" aria-describedby="perr"></label><p class="err" id="perr" hidden>${t('Add the number the agent should call.')}</p>` : ''}
  ${kind === 'visit' ? `<label class="field"><span>${t('Date')}</span><input name="date" type="date" min="${day(1)}" max="${day(90)}" value="${lead.date}"></label><p class="err" id="derr" hidden>${t('Pick a date from tomorrow up to three months ahead.')}</p>` : ''}${slots}
  <div class="field"><span>${t('Message')}</span><p class="preview" id="msg" dir="auto"></p></div>
  <div class="row"><a class="btn gold" id="wa" target="_blank" rel="noopener">${t('Open in WhatsApp')}</a><a class="btn" id="mail">${t('Use email instead')}</a></div>
  <p class="fine">${t('Nothing is sent from this page. Your app opens with the message ready, and you press send.')}</p></form>`, { cls: 'narrow' });
  const form = $('form', d);
  const build = () => {
    for (const n of form.elements) if (n.name && (n.type !== 'radio' || n.checked)) lead[n.name] = n.value.trim();
    const p = S.byId.get(lead.plot), who = lead.name || '…', proj = L(S.cfg.project);
    const about = p ? t('plot {id} ({d}, {a}, {p})', { id: p.id, d: L(district(p.district)), a: area(p), p: money(p.price_aed) }) : lead.plot ? t('plots {id}', { id: lead.plot }) : t('the project');
    const when = lead.date ? C.isoDate(lead.date) : '';
    const text = [t('Hello, my name is {who}. I am looking at {proj}.', { who, proj }), kind === 'enquire' ? t('I would like to know more about {about}.', { about }) : kind === 'visit' ? t('I would like to book a site visit for {about} on {when} at {slot}.', { about, when, slot: lead.slot }) : t('Please call me back about {about} on {phone}, around {slot}.', { about, phone: lead.phone || '…', slot: lead.slot }), p && S.design?.id === p.id ? hooks.designText(p) : '', p ? C.shareUrl('#plot/' + p.id + (p.id === S.sel && C.extras() ? '/' + C.extras() : '')) : lead.plot ? C.shareUrl('#filter/ids=' + lead.plot.replaceAll(', ', ',')) : ''].filter(Boolean).join('\n');
    $('#msg').textContent = text; $('#wa').href = C.waLink(text); $('#mail').href = C.mailLink(`${t(TITLES[kind])}: ${lead.plot || proj}`, text);
  };
  const check = e => {
    build(); const D = form.elements.date, bad = [[!lead.name, 'nerr', 'name'], [kind === 'callback' && lead.phone.replace(/\D/g, '').length < 6, 'perr', 'phone'], [D && (!D.value || !D.validity.valid), 'derr', 'date']];
    let first = null; for (const [b, id, n] of bad) { const el = $('#' + id); if (el) el.hidden = !b; if (form.elements[n]) form.elements[n].setAttribute('aria-invalid', !!b); if (b) first ||= form.elements[n]; }
    if (first) { e.preventDefault(); first.focus(); }
  };
  form.addEventListener('input', build); form.addEventListener('submit', e => { e.preventDefault(); $('#wa').click(); });
  $('#wa').addEventListener('click', check); $('#mail').addEventListener('click', check); build();
}

/* ---------- printable sheets and CSV ---------- */
const printBtn = () => `<button class="btn gold" data-act="print">${t('Print or save PDF')}</button>`;
const contact = () => `<bdi>${esc(S.cfg.contact.whatsapp)}</bdi>, <bdi>${esc(S.cfg.contact.email)}</bdi>`;
const foot = () => `<footer><span>${esc(L(S.cfg, 'disclaimer'))} ${t('Not an offer or financial advice.')}</span>${S.cfg.credit.show ? `<span>${esc(L(S.cfg.credit, 'text'))}</span>` : ''}</footer>`;
const today = () => C.isoDate(new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10));
export function filterSummary() {
  const f = S.filters, o = [];
  for (const k of C.LISTS) if (f[k]) o.push(f[k].map(v => k === 'district' ? L(district(v)) : t(v)).join(', '));
  if (f.corner) o.push(t('Corner plots only')); if (f.price) o.push(f.price.map(v => short(v)).join(' – ')); if (f.size) o.push(f.size.map(v => num(S.units === 'm2' ? v / 10.7639 : v)).join(' – ') + ' ' + C.unit()); if (f.ids) o.push(t('Hand-picked plots'));
  return o.join('; ') || t('All plots');
}
export function priceList() {
  redo = priceList; const rows = sorted();
  dialog(t('Price list'), `<div class="scroll"><article class="paper" id="pl"><header><div><h2>${esc(L(S.cfg.project))}</h2><p>${t('Price list and availability')}, ${today()}</p></div><p style="text-align:end">${contact()}<br>${esc(filterSummary())}<br><b>${t('{n} plots', { n: rows.length })}</b></p></header>
  <table><thead><tr>${['Plot', 'District', 'Status', 'Size', 'Frontage × depth', 'Height', 'View', 'Price', 'Rate', 'Payment plan', 'Handover'].map((h, i) => `<th class="${[3, 7, 8].includes(i) ? 'r' : ''}">${t(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(p => `<tr><td>${p.id}</td><td class="tx">${esc(L(district(p.district)))}</td><td class="tx">${statusTag(p.status)}</td><td class="r">${iso(area(p))}</td><td>${iso(`${p.frontage_m} × ${p.depth_m} m`)}</td><td>${iso(p.height)}</td><td class="tx">${t(p.view)}</td><td class="r">${iso(money(p.price_aed))}</td><td class="r">${iso(perArea(p) + ' ' + perUnit())}</td><td>${iso(C.planText(p))}</td><td>${iso(t(p.handover))}</td></tr>`).join('')}</tbody></table>
  ${S.cur !== 'AED' ? `<p>${t('Converted at a fixed demo rate.')} <bdi>AED 1 = ${S.cur} ${S.cfg.rates[S.cur]}</bdi></p>` : ''}${foot()}</article></div>`, { cls: 'tall', tools: `<button class="btn" data-act="csv">${t('CSV export')}</button>${printBtn()}` });
}
export async function plotSheet() {
  const p = S.byId.get(S.sel); if (!p) return; redo = plotSheet;
  const { rows, total } = C.schedule(p, planFor === p.id ? plan : p.payment_plan), W = 230, g = p.geo;
  const map = `<svg class="key" viewBox="${g.x - W / 2} ${g.y - 40} ${W} 80" preserveAspectRatio="xMidYMid slice" direction="ltr" style="font-family:var(--mono)">${planMarkup({ print: true, only: p.id }).replaceAll('id="sea"', 'id="sea2"').replaceAll('hatch', 'hatch2')}</svg>`;
  dialog(t('Plot sheet'), `<div class="scroll"><article class="paper" id="ps"><header><div><h2 class="mono"><bdi>${p.id}</bdi></h2><p>${esc(L(S.cfg.project))}, ${esc(L(district(p.district)))}</p></div><p style="text-align:end"><b style="font-size:19px">${iso(money(p.price_aed))}</b><br>${iso(perArea(p) + ' ' + perUnit())}<br>${statusTag(p.status)}</p></header>
  <div class="ps">${hooks.world() ? `<img id="psimg" alt="${esc(t('The plot in the 3D model'))}" width="1200" height="430">` : map}
  <section><h3>${t('Details')}</h3>${dl(p, '')}</section><section><h3>${t('Plot drawing')}</h3>${plotDrawing(p, true)}</section>
  <section><h3>${t('Payment plan')}</h3><table><tbody>${rows.map(r => `<tr><td class="tx">${t(r.label, { n: r.n })}</td><td class="tx">${iso(C.monthYear(r.date))}</td><td class="r">${iso(num(r.amount))}</td></tr>`).join('')}<tr><td class="tx"><b>${t('Total')}</b></td><td></td><td class="r"><b>${iso(moneyRaw(total))}</b></td></tr></tbody></table></section>
  <section><h3>${t('Highlights')}</h3>${p.highlights.map(h => `<p>${t(h)}</p>`).join('')}<h3 style="margin-top:12px">${t('Contact')}</h3><p>${contact()}</p><p style="overflow-wrap:anywhere"><bdi>${esc(C.shareUrl('#plot/' + p.id))}</bdi></p></section></div>${foot()}</article></div>`, { cls: 'tall', tools: printBtn() });
  const im = $('#psimg'); if (im) im.src = await hooks.world().shot('sheet', p, 'day', 1200, 430);
}
export function csvText() {
  const cols = ['id', 'status', 'condition', 'district', 'use', 'area_sqft', 'area_m2', 'frontage_m', 'depth_m', 'corner', 'height', 'max_gfa_sqft', 'facing', 'view', 'price_aed', 'aed_per_sqft', 'payment_plan', 'handover', 'title', 'last_updated'];
  if (S.cur !== 'AED') cols.push('price_' + S.cur.toLowerCase());
  const cell = v => /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v;
  return '\uFEFF' + [cols.join(','), ...sorted().map(p => cols.map(c => cell(c === 'district' ? district(p.district).name : c === 'corner' ? (p.corner ? 'yes' : 'no') : c === 'payment_plan' ? C.planText(p) : c.startsWith('price_') && c !== 'price_aed' ? C.toCur(p.price_aed) : p[c])).join(','))].join('\r\n') + '\r\n';
}
export function save(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
export { HOME };
