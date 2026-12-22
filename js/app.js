/* Wires everything together: loading, views, map gestures, story camera, sales-pitch edit mode. */
import * as C from './core.js';
import { S, t, L, $, $$, esc, iso, num, money, short, area, district, store, reduced, isPhone } from './core.js';
import * as UI from './ui.js';
import { Plan2D } from './plan2d.js';
import { locationMap } from './draw.js';

const body = document.body, q = new URLSearchParams(location.search);
let planLight = S.light, X = null, world = null, CAMS = null, plan2d = null, lastFocus = null;

/* ---------- load ---------- */
async function load() {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
  const [cfg, data] = await Promise.all([get('data/config.json'), get('data/plots.json')]);
  S.cfg = cfg; S.site = data.site; S.meta = data.meta; S.plots = data.plots.filter(p => cfg.districts[p.district]); S.byId = new Map(S.plots.map(p => [p.id, p]));
  const pick = (k, ok, d) => { const v = q.get(k) || store.get(k, null); return ok.includes(v) ? v : d; };
  S.cur = pick('cur', Object.keys(cfg.rates), cfg.currency); S.units = pick('units', ['sqft', 'm2'], cfg.units);
  S.shortlist = store.get('shortlist', []).filter(id => S.byId.has(id)); document.documentElement.style.setProperty('--gold', cfg.brand.accent);
}

/* ---------- static text ---------- */
function staticText() {
  for (const n of $$('[data-t]')) { n._en ??= n.textContent.trim(); n.textContent = t(n._en); }
  for (const n of $$('[data-aria]')) { n._al ??= n.getAttribute('aria-label'); n.setAttribute('aria-label', t(n._al)); }
  $$('[data-brand]').forEach(n => n.textContent = S.cfg.project.logo || S.cfg.project.name); $$('[data-disclaimer]').forEach(n => n.textContent = L(S.cfg, 'disclaimer'));
  $('#cur').value = S.cur; $('#units').value = S.units; $('#units').options[0].textContent = t('sq ft');
  document.title = `${L(S.cfg.project)} | ${t('Interactive masterplan (demo project)')}`;
  const w = $('#footWa'); w.textContent = `WhatsApp \u2066${S.cfg.contact.whatsapp}\u2069`; w.href = C.waLink(t('Hello, I would like to know more about {about}.', { about: L(S.cfg.project) })); $('#footMail').textContent = S.cfg.contact.email; $('#footMail').href = `mailto:${S.cfg.contact.email}`;
  $('#credit').textContent = S.cfg.credit.show ? L(S.cfg.credit, 'text') : '';
}
const FACTS = () => { const av = S.plots.filter(p => p.status === 'Available'); return {
  water: [S.plots.filter(p => p.view === 'Lagoon' || p.view === 'Marina').length, num], beach: [S.plots.filter(p => C.walk(p.beach_m) <= 2).length, num],
  from: [Math.min(...av.map(p => p.price_aed)), v => short(v)], avg: [av.reduce((a, p) => a + C.rateOf(p), 0) / (av.length || 1), v => `${S.cur} ${num(v * S.cfg.rates[S.cur])}`], avail: [av.length, num] }; };
function storyText() {
  const F = FACTS(), av = F.avail[0]; $('#availn').textContent = t('See {n} available plots', { n: av }); $('#avgLabel').textContent = t('average rate per {u}', { u: C.unit() });
  $$('[data-count]').forEach(n => { const [v, f] = F[n.dataset.count]; n.innerHTML = `<bdi>${f(v)}</bdi>`; });
  $('#districts').innerHTML = Object.keys(S.cfg.districts).map(k => { const d = district(k), P = S.plots.filter(p => p.district === k), a = P.filter(p => p.status === 'Available'); return `<button class="dist" data-act="district" data-d="${k}"><h3>${esc(L(d))}</h3><span class="num">${a.length ? `${t('from')} ${iso(short(Math.min(...a.map(p => p.price_aed))))}` : t('None available')}</span><p>${esc(L(d, 'text'))}</p></button>`; }).join('');
  const opts = S.plots.map(p => `<option value="${p.id}">${p.id}, ${esc(L(district(p.district)))}</option>`).join('');
  for (const id of ['walkPlot', 'galPlot']) { const n = $('#' + id), v = n.value || (id === 'galPlot' ? galDefault() : 'PG-003'); n.innerHTML = opts; n.value = v; }
  $('#location').innerHTML = locationMap(); walks();
}
const galDefault = () => (S.plots.find(p => p.view === 'Lagoon' && p.condition === 'Ready') || S.plots[0]).id;
function walks() {
  $('#walks').innerHTML = UI.walkList(S.byId.get($('#walkPlot').value) || S.plots[0]);
}

/* ---------- views ---------- */
function setView(v, { push = true, focus = true } = {}) {
  const changed = body.dataset.view !== v; S.view = v; body.dataset.view = v; $('#story').hidden = v !== 'story'; $('#plan').hidden = v !== 'plan'; body.classList.remove('menu', 'filt'); $('#openFilters').setAttribute('aria-expanded', 'false'); $('#menu').setAttribute('aria-expanded', 'false');
  if (v === 'story') { X?.exit(false); X?.menu(false); if (X) $('#tbar').hidden = true; S.sel = null; UI.renderPanel(); X?.selected(null); } else if (X && S.time != null) $('#tbar').hidden = false;
  if (v === 'plan' && changed) { scrollTo(0, 0); if (S.light !== planLight) { S.light = planLight; world?.setLight(planLight); } if (S.time != null) X?.time(S.time); } // the story changes the light; the plan keeps the visitor's own choice
  $$('#nav [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === (v === 'story' ? 'story' : S.pane === 'list' ? 'list' : 'plan')));
  sync(); if (changed && world) { world.box = null; if (v === 'plan') { world.follow = null; if (!S.sel) goHome(2200); } else { storyCam(); } }
  if (push) C.writeUrl(true); X?.firstVisit();
}
function sync() { // everything that depends on state but not on the plot data
  if (X?.mode && (S.pane === 'list' || S.dim === '2d')) return X.exit(false);
  const plan = S.view === 'plan'; body.dataset.dim = S.dim; $('#list').hidden = S.pane !== 'list'; if (plan && S.pane === 'list') UI.renderList();
  for (const [id, v] of [['pane', S.pane], ['dim', S.dim], ['light', S.light]]) $$(`#${id} button`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v && !(id === 'light' && S.time != null)));
  $('#legend').hidden = $('#zoom').hidden = S.pane === 'list'; compareBar();
  if (world) {
    if (plan) aim(); world.mixTo = plan ? X ? X.mix() : 1 : .3; world.refresh(); running();
  }
  $('#lightc').textContent = t({ day: 'Day', dusk: 'Dusk', night: 'Night' }[S.light]); plan2d?.update();
}
/* The free part of the window: whatever the header, bar, panel or filters leave open. The camera and the 2D plan aim there. */
function insets() {
  const W = innerWidth, H = innerHeight, head = $('#top').offsetHeight, i = { l: 0, r: 0, t: body.classList.contains('bare') ? 0 : head + 52, b: 0 }; if (body.classList.contains('bare')) return i; if (X?.mode) return ['walk', 'view', 'inside'].includes(X.mode) ? { l: 0, r: 0, t: 0, b: 0 } : { ...i, b: $('#xbar').offsetHeight + 24 };
  const n = $('#panel'); if (S.sel && !n.hidden) { if (UI.panelSize() === 's' || isPhone()) i.b = n.offsetHeight + (isPhone() ? 0 : 12); else i.r = n.offsetWidth + 12; } else if (isPhone()) i.b = 110;
  if (body.classList.contains('filt') && !isPhone()) i.l = $('#filters').offsetWidth + 12; return i;
}
function aim() { const i = insets(), W = innerWidth, H = innerHeight; if (world) { world.shiftTo = [(i.l - i.r) / W, (i.b - i.t) / H]; world.free = [Math.max(120, W - i.l - i.r) / W, Math.max(120, H - i.t - i.b) / H]; } if (plan2d) plan2d.inset = { ...i, t: Math.max(0, i.t - $('#top').offsetHeight) }; }
let atHome = true; const goHome = (ms = 1600) => { if (world) { aim(); world.fly(world.home(), ms); atHome = true; } };
function layout() { aim(); compareBar(); if (X?.mode) return; const p = S.byId.get(S.sel); if (p) { world?.fly(world.plotCam(p), 900); plan2d.focus(p); } else { if (atHome) goHome(900); if (plan2d.atHome) plan2d.home(); } }
function running() { if (!world) return; const covered = S.view === 'plan' ? S.dim === '2d' : scrollY > solidTop; if (document.hidden || covered || $('#dlg').open && $('#dlg').classList.contains('tall') || S.view === 'plan' && S.pane === 'list' && isPhone()) world.stop(); else world.start(); }
let solidTop = 1e9; const measure = () => { solidTop = $('#gallery').offsetTop + 40; };

function select(id, { push = true, focus = true } = {}) {
  X?.exit(false);
  if (id && !S.sel) lastFocus = document.activeElement; const was = S.sel; S.sel = id; if (id && S.view !== 'plan') setView('plan', { push: false });
  if (id && S.pane === 'list' && isPhone()) S.pane = 'map';
  if (id) toggleFilters(false, true); UI.renderPanel(focus && !!id); sync(); const p = S.byId.get(id); world?.setGhost(p || null); X?.selected(p);
  if (p) { stopTour(); atHome = false; world?.fly(world.plotCam(p), 1900); aim(); plan2d.focus(p); }
  else if (was && focus) { const b = S.pane === 'list' && $(`#list [data-act=open][data-id="${was}"]`); (b || (lastFocus?.isConnected && lastFocus !== body ? lastFocus : $('#maphit').offsetParent ? $('#maphit') : null))?.focus({ preventScroll: true }); }
  if (push) C.writeUrl(true);
}
Object.assign(UI.hooks, { world: () => world, select, layout, ghost: (p, n) => S.design?.id === p.id ? X.set({ n }) : world?.setGhost(p, n), acts: p => X ? X.plotActs(p) : [], designText: p => X ? t('I like the example design "{s}", {h}, {w} walls{o}.', { s: X.name(p), h: X.high(), w: X.wall(), o: /LV|PG/.test(p.district) && S.design.pool ? t(', with a pool') : '' }) : '' });
document.addEventListener('closepanel', () => select(null));

function route() { // URL -> state
  const r = C.readUrl(); if ($('#dlg').open) $('#dlg').close();
  setView(S.view, { push: false }); UI.renderFilters(); if (S.view === 'plan') select(S.sel, { push: false, focus: !!S.sel }); if (r.light) { S.light = planLight = r.light; world?.setLight(r.light); sync(); } X?.restore();
  if (r.missing) UI.toast(t('There is no plot {id}', { id: r.missing })); if (r.route === 'compare') UI.compare(); if (r.route === 'shortlist') UI.shortlist();
}
C.on(what => { if (what === 'filters') { UI.drag ? UI.renderCount() : UI.renderFilters(); if (S.pane === 'list') UI.renderList(); world?.refresh(); plan2d?.update(); } });
function relabel() { staticText(); storyText(); UI.renderFilters(); if (S.sel) UI.renderPanel(); if (S.pane === 'list') UI.renderList(); plan2d.draw(); pins(); sync(); UI.refreshDialog(); measure(); }

/* ---------- compare / shortlist ---------- */
function compareBar() { const n = $('#cmpbar'); n.hidden = !S.compare.length || S.view !== 'plan'; n.innerHTML = `<span>${t('Compare')} <bdi class="num">${S.compare.join(', ')}</bdi></span><button class="btn gold sm" data-act="compare">${t('Open comparison')}</button><button class="x" data-act="cmpclear" aria-label="${t('Clear the comparison')}">×</button>`; }
function toggleCompare(id) { const i = S.compare.indexOf(id); if (i >= 0) S.compare.splice(i, 1); else if (S.compare.length >= 3) return UI.toast(t('You can compare up to three plots. Remove one first.')); else S.compare.push(id); compareBar(); $$(`[data-act=cmp][data-id="${id}"]`).forEach(b => b.hasAttribute('aria-pressed') && b.setAttribute('aria-pressed', S.compare.includes(id))); UI.refreshDialog(); }
function toggleFav(id) { const i = S.shortlist.indexOf(id), on = i < 0; on ? S.shortlist.push(id) : S.shortlist.splice(i, 1); store.set('shortlist', S.shortlist); $$(`[data-act=fav][data-id="${id}"]`).forEach(b => { b.setAttribute('aria-pressed', on); b.textContent = on ? '♥' : '♡'; }); $('#favn').textContent = S.shortlist.length; plan2d.update(); UI.refreshDialog(); }

/* ---------- actions ---------- */
const showFilter = f => { S.filters = f; S.sel = null; S.pane = 'map'; $('#dlg').open && $('#dlg').close(); setView('plan'); UI.renderPanel(); UI.renderFilters(); world?.setGhost(null); goHome(); plan2d.home(); C.writeUrl(); };
const ACT = {
  enquire: () => UI.enquire('enquire'), visit: () => UI.enquire('visit'), callback: () => UI.enquire('callback'), enquireshort: () => UI.enquire('enquire', [...S.shortlist]),
  available: () => showFilter({ status: ['Available'] }), district: n => showFilter({ district: [n.dataset.d] }), shortlist: () => { body.classList.remove('menu'); UI.shortlist(); }, showshort: () => showFilter({ ids: [...S.shortlist] }),
  fav: n => toggleFav(n.dataset.id), cmp: n => toggleCompare(n.dataset.id), compare: () => UI.compare(), cmpclear: () => { S.compare = []; sync(); if (S.sel) UI.renderPanel(); },
  open: n => { $('#dlg').open && $('#dlg').close(); select(n.dataset.id); }, closepanel: () => select(null), closedlg: () => $('#dlg').close(), closefilters: () => toggleFilters(false),
  bare: () => bare(), full, more: n => { const r = n.nextElementSibling, on = r.hidden; $$('.rest').forEach(x => { x.hidden = true; x.closest('.cap').classList.remove('open'); x.previousElementSibling.setAttribute('aria-expanded', 'false'); x.previousElementSibling.textContent = t('Read more'); }); if (on) { r.hidden = false; n.closest('.cap').classList.add('open'); n.setAttribute('aria-expanded', 'true'); n.textContent = t('Show less'); r.querySelectorAll('[data-count]').forEach(storyFact); } storyCam(); measure(); },
  unfilter: n => { const { k, v } = n.dataset; C.setFilter(k, v ? S.filters[k].filter(x => x !== v) : null); $('#chips button, #openFilters')?.focus(); },
  clear: () => { S.filters = {}; C.writeUrl(); C.emit('filters'); }, clearids: () => C.setFilter('ids', null), similar: () => { const p = S.byId.get(S.sel); showFilter({ status: ['Available'], district: [p.district] }); },
  share: () => UI.copy(C.shareUrl(C.hash(true))), sharecmp: () => UI.copy(C.shareUrl('#compare/' + S.compare.join(','))), shareshort: () => UI.copy(C.shareUrl('#filter/ids=' + S.shortlist.join(','))),
  pricelist: () => UI.priceList(), sheet: () => UI.plotSheet(), print: () => print(), csv: () => UI.save(`${S.cfg.project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-plots.csv`, UI.csvText(), 'text/csv;charset=utf-8'),
  views: async n => { const p = S.byId.get(S.sel), box = $('#pviews'); n.textContent = t('Rendering…'); let h = ''; for (const k of ['aerial', 'plot', 'street']) h += `<img alt="${esc(t({ aerial: 'From the air', plot: 'The view from the plot', street: 'From the street' }[k]))}" src="${await world.shot(k, p, S.light, 960, 540)}">`; if (box.isConnected) box.innerHTML = h; }
};
document.addEventListener('click', e => {
  const n = e.target.closest('[data-act],[data-go]'); if (!n) { if (body.classList.contains('filt') && isPhone() && !e.target.closest('#filters,#openFilters')) toggleFilters(false); return; }
  if (n.dataset.go) { const g = n.dataset.go; if (g !== 'story') S.pane = g === 'list' ? 'list' : 'map'; if (g === 'story') { setView('story'); scrollTo({ top: 0 }); } else setView('plan'); } else ACT[n.dataset.act]?.(n);
});
function toggleFilters(on, quiet) { const was = body.classList.contains('filt'); if (was === on) return; if (on && S.sel) select(null, { focus: false }); body.classList.toggle('filt', on); $('#openFilters').setAttribute('aria-expanded', on); if (!quiet) { layout(); (on ? $('#filters .x') : $('#openFilters')).focus({ preventScroll: true }); } }
/* hide every label and panel, leaving only the scene */
function bare(on = !body.classList.contains('bare')) { body.classList.toggle('bare', on); body.classList.remove('menu'); $('#showText').hidden = !on; for (const n of $$('#top,#story,#panel,#filters,#maptools,#zoom,#mbar,#chips,#legend,#cmpbar,#xbar,#tbar,#spots')) n.inert = on; if (S.view === 'plan') layout(); else storyCam(); (on ? $('#showText') : $('#maphit').offsetParent ? $('#maphit') : body).focus?.({ preventScroll: true }); }
async function full() { body.classList.remove('menu'); try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch { UI.toast(t('Full screen is not available here.')); } }
$('#openFilters').onclick = () => toggleFilters(!body.classList.contains('filt')); if (!document.fullscreenEnabled) $$('[data-act=full]').forEach(n => n.hidden = true);
$('#filters').addEventListener('keydown', e => { if (e.key === 'Tab' && isPhone()) UI.trap(e, $('#filters')); });
$('#menu').onclick = () => $('#menu').setAttribute('aria-expanded', body.classList.toggle('menu'));
addEventListener('keydown', e => { if ($('#dlg').open) return; if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input:not([type=checkbox],[type=range]),select,textarea')) return bare(); if (e.key !== 'Escape') return; if (body.classList.contains('bare')) return bare(false); if (X && !$('#xmenu').hidden) return X.menu(false); if (X?.mode) return X.exit(); if (body.classList.contains('filt')) toggleFilters(false); else if (body.classList.contains('menu')) $('#menu').click(); else if (S.sel) select(null); });
$('.skip').onclick = e => { e.preventDefault(); S.pane = 'list'; setView('plan'); $('#list .idb, #list button')?.focus(); };
$('#pane').onclick = e => { const v = e.target.dataset.v; if (v) { S.pane = v; setView('plan'); } };
$('#dim').onclick = e => { const v = e.target.dataset.v; if (!v) return; if (v === '3d' && !world) return UI.toast(t('3D is not available on this device, so you are seeing the 2D plan.')); S.dim = v; sync(); if (S.sel) select(S.sel, { push: false, focus: false }); };
$('#light').onclick = e => { const v = e.target.dataset.v; if (v) { planLight = v; if (S.time != null) { S.light = v; X.clock(false); } S.light = v; world?.setLight(v); sync(); } };
$('#lightc').onclick = () => { const o = ['day', 'dusk', 'night']; const v = o[(o.indexOf(S.light) + 1) % 3]; if (S.time != null) { S.light = v; X.clock(false); } S.light = planLight = v; world?.setLight(v); sync(); };
$('#cur').onchange = e => { S.cur = e.target.value; store.set('cur', S.cur); relabel(); };
$('#units').onchange = e => { S.units = e.target.value; store.set('units', S.units); relabel(); };
$('#walkPlot').onchange = walks;
$('#dlg').addEventListener('close', running);
new MutationObserver(running).observe($('#dlg'), { attributes: true, attributeFilter: ['open'] });

/* ---------- hover, tooltip, map gestures ---------- */
let hovered = null;
function hover(id, e) {
  const tip = $('#tip'); if (id !== hovered) { hovered = id; if (world) { world.hov = id; world.refresh(); } plan2d.update(id); $('#maphit').classList.toggle('hot', !!id); }
  if (!id || !e || e.pointerType === 'touch') { tip.hidden = true; return; }
  const p = S.byId.get(id); if (tip.dataset.k !== id + S.cur + S.units) { tip.dataset.k = id + S.cur + S.units; tip.innerHTML = `<strong><bdi>${id}</bdi></strong><span class="s">${UI.statusTag(p.status)}</span><span>${iso(area(p))}</span><span class="num">${iso(money(p.price_aed))}</span>`; }
  tip.hidden = false; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.transform = `translate(${Math.min(innerWidth - w - 8, e.clientX + 16)}px,${Math.max(8, Math.min(innerHeight - h - 8, e.clientY - h - 12))}px)`;
}
function gestures(el) {
  const P = new Map(); let st = null; const cam = () => world.cam, clampT = c => { c.t = [Math.max(-560, Math.min(560, c.t[0])), c.t[1] * .9, Math.max(-330, Math.min(250, c.t[2]))]; c.d = Math.max(45, Math.min(1700, c.d)); c.p = Math.max(.14, Math.min(1.5, c.p)); world.moved = true; };
  const two = () => { const [a, b] = [...P.values()]; return { g: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const pan = (x0, y0, x1, y1) => { const c = cam(), k = 2 * c.d * Math.tan(18 * Math.PI / 180) / el.clientHeight, dx = -(x1 - x0) * k, dz = -(y1 - y0) * k / Math.max(.35, Math.sin(c.p)); c.t = [c.t[0] + dx * Math.cos(c.yaw) + dz * Math.sin(c.yaw), c.t[1], c.t[2] - dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)]; clampT(c); };
  const zoom = (k, x, y) => { const c = cam(), a = world.groundAt(x, y), d0 = c.d; c.d = Math.max(45, Math.min(1700, c.d * k)); const q = 1 - c.d / d0; if (a) c.t = [c.t[0] + (a[0] - c.t[0]) * q, c.t[1], c.t[2] + (a[1] - c.t[2]) * q]; clampT(c); };
  const free = () => { stopTour(); atHome = false; if (world.to) { world.to = null; } world.cam = { ...world.cam, free: true }; };
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('pointerdown', e => { if (!world) return; try { el.setPointerCapture(e.pointerId); } catch { } P.set(e.pointerId, { x: e.clientX, y: e.clientY }); st = { x: e.clientX, y: e.clientY, moved: P.size > 1, rot: e.button === 2 || e.shiftKey || e.ctrlKey, two: P.size === 2 ? two() : null }; });
  el.addEventListener('pointermove', e => {
    if (!world) return; const o = P.get(e.pointerId); if (!o) { if (!world.to && e.timeStamp - (hover.t || 0) > 30) { hover.t = e.timeStamp; hover(world.pick(e.clientX, e.clientY), e); } return; }
    const x0 = o.x, y0 = o.y; o.x = e.clientX; o.y = e.clientY; if (!st.moved && Math.hypot(o.x - st.x, o.y - st.y) < 6) return; if (!st.moved) { st.moved = true; free(); hover(null); }
    if (P.size === 2) { const n = two(), w = st.two || n; pan(w.x, w.y, n.x, n.y); zoom(w.g / Math.max(20, n.g), n.x, n.y); let a = n.a - w.a; if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; world.cam.yaw += a; st.two = n; }
    else if (st.rot) { world.cam.yaw -= (o.x - x0) * .0055; world.cam.p += (o.y - y0) * .0045; clampT(world.cam); } else pan(x0, y0, o.x, o.y);
  });
  const up = e => { const had = P.delete(e.pointerId); if (P.size) { st.two = null; st.moved = true; return; } if (had && st && !st.moved && e.type === 'pointerup') { if (X?.tap(e.clientX, e.clientY)) { st = null; return; } const id = world.pick(e.clientX, e.clientY); if (id) select(id, { focus: !e.pointerType || e.pointerType !== 'mouse' || true }); else if (S.sel) select(null); } st = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => hover(null));
  el.addEventListener('wheel', e => { e.preventDefault(); if (!world) return; free(); zoom(Math.exp(e.deltaY * .0011), e.clientX, e.clientY); }, { passive: false });
  const step = (z) => {
    if (S.dim === '2d' || !world) { if (z === 'home') plan2d.home(); else if (z === 'in') plan2d.zoom(.72); else if (z === 'out') plan2d.zoom(1.39); else { const k = plan2d.v.w * .12; plan2d.v.x += z === 'e' ? k : z === 'w' ? -k : 0; plan2d.v.y += z === 's' ? k : z === 'n' ? -k : 0; plan2d.apply(); } return; }
    if (z === 'home') { stopTour(); return goHome(); } const c = { ...world.cam, t: [...world.cam.t] }, s = c.d * .16, mv = (a, b) => { c.t[0] += a * Math.cos(c.yaw) + b * Math.sin(c.yaw); c.t[2] += -a * Math.sin(c.yaw) + b * Math.cos(c.yaw); }; stopTour();
    atHome = false; ({ in: () => c.d *= .72, out: () => c.d *= 1.39, left: () => c.yaw -= .45, right: () => c.yaw += .45, n: () => mv(0, -s), s: () => mv(0, s), e: () => mv(s, 0), w: () => mv(-s, 0) })[z]?.(); clampT(c); world.fly({ ...c, free: true }, 550);
  };
  $('#zoom').onclick = e => { const z = e.target.closest('[data-z]')?.dataset.z; if (z) step(z); };
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && X?.mode === 'measure') { const i = insets(); X.tap((i.l + innerWidth - i.r) / 2, (i.t + innerHeight - i.b) / 2); } const z = { ArrowUp: 'n', ArrowDown: 's', ArrowLeft: 'w', ArrowRight: 'e', '+': 'in', '=': 'in', '-': 'out', q: 'left', e: 'right', Home: 'home' }[e.key]; if (z) { e.preventDefault(); step(z); } });
}

/* ---------- 3D labels ---------- */
let pinList = [];
function pins() {
  const C0 = { LV: [-335, 2, -118], PG: [-78, 6, 44], TH: [-112, 4, 168], MC: [320, 6, -122] }; const cen = k => { const P = S.plots.filter(p => p.district === k); return [P.reduce((a, p) => a + p.geo.x, 0) / P.length, 24, P.reduce((a, p) => a + p.geo.y, 0) / P.length]; };
  pinList = [...Object.keys(S.cfg.districts).map(k => ({ p: C0[k] || cen(k), s: L(district(k)), c: 'd' })), ...S.site.amenities.filter(a => ['school', 'mosque', 'gate', ...(world ? [] : ['clubhouse', 'beach'])].includes(a.id)).map(a => ({ p: [a.x, a.id === 'mosque' ? 36 : 15, a.y + (a.id === 'clubhouse' ? 26 : 0)], s: t(a.name), c: 'a' }))];
  $('#pins').innerHTML = pinList.map(p => `<span class="${p.c}">${esc(p.s)}</span>`).join(''); $$('#pins span').forEach((n, i) => pinList[i].n = n);
}
function movePins() {
  X?.place();
  const show = S.view === 'plan' && S.dim === '3d' && S.pane === 'map' && !X?.mode; for (const p of pinList) { const q = show && world.project(...p.p); const ok = q && q[2] > 60 && (p.c === 'd' ? q[2] > 260 : q[2] < (isPhone() ? 700 : 1500)) && !(S.sel && p.c === 'd'); p.n.style.opacity = ok ? 1 : 0; if (ok) p.n.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-50%)`; }
}

/* ---------- story: scroll moves one camera ---------- */
function storyCam() {
  if (S.view !== 'story') return; for (const c of $$('.cap')) { const off = innerHeight - c.getBoundingClientRect().bottom, o = Math.max(0, Math.min(1, 1 - off / 190)); c.style.opacity = o; c.style.visibility = o ? '' : 'hidden'; } // a caption fades as the next one arrives
  if (!world) return; const Y = scrollY + innerHeight * .5, secs = $$('#story [data-cam]'); let i = secs.findIndex(s => s.offsetTop + s.offsetHeight > Y); if (i < 0) i = secs.length - 1;
  const s = secs[i], k = Math.max(0, Math.min(1, (Y - s.offsetTop) / s.offsetHeight)), [a, b] = CAMS[s.dataset.cam === 'arrive' && isPhone() ? 'arriveTall' : s.dataset.cam], first = i === 0 ? Math.max(0, (k - innerHeight * .5 / s.offsetHeight) / (1 - innerHeight * .5 / s.offsetHeight)) : k;
  const e = reduced() ? 0 : first, m = (x, y) => x + (y - x) * e; let f = { t: a.t.map((v, j) => m(v, b.t[j])), d: m(a.d, b.d), yaw: m(a.yaw, b.yaw), p: m(a.p, b.p) };
  if (!reduced() && k > .82 && i < secs.length - 1) { const n = CAMS[secs[i + 1].dataset.cam][0], u = (k - .82) / .18, w = u * u * (3 - 2 * u) * .5; f = blend(f, n, w); } if (!reduced() && k < .18 && i > 0) { const n = CAMS[secs[i - 1].dataset.cam][1], u = 1 - k / .18, w = u * u * (3 - 2 * u) * .5; f = blend(f, n, w); }
  world.follow = f; const li = { connect: 'dusk', invest: 'night', amenities: 'dusk' }[s.dataset.cam] || 'dusk'; if (S.light !== li) { S.light = li; world.setLight(li); }
  world.mixTo = s.dataset.cam === 'districts' ? 1 : .3;
  const cap = s.querySelector('.cap.open,.cap,.hero-in > .low'); world.free = [1, 1]; world.shiftTo = [0, body.classList.contains('bare') ? 0 : Math.min(.5, (cap?.classList.contains('open') ? .42 : isPhone() ? .26 : .10))];
}
const blend = (a, b, w) => ({ t: a.t.map((v, i) => v + (b.t[i] - v) * w), d: a.d + (b.d - a.d) * w, yaw: a.yaw + (b.yaw - a.yaw) * w, p: a.p + (b.p - a.p) * w });
addEventListener('scroll', () => { if (S.view !== 'story') return; body.classList.toggle('scrolled', scrollY > innerHeight * .9); storyCam(); running(); }, { passive: true });
function counters() { // count up once, when a fact scrolls in
  if (reduced() || !('IntersectionObserver' in window)) return; const F = FACTS(); const io = new IntersectionObserver(es => es.forEach(x => { if (!x.isIntersecting) return; io.unobserve(x.target); const [v, f] = FACTS()[x.target.dataset.count], t0 = performance.now(); const go = n => { const q = Math.min(1, (n - t0) / 1300), e = 1 - (1 - q) ** 4; x.target.innerHTML = `<bdi>${f(v * e)}</bdi>`; if (q < 1) requestAnimationFrame(go); else storyFact(x.target); }; requestAnimationFrame(go); }), { threshold: .8 }); $$('[data-count]').forEach(n => io.observe(n));
}
const storyFact = n => { const [v, f] = FACTS()[n.dataset.count]; n.innerHTML = `<bdi>${f(v)}</bdi>`; };

/* ---------- gallery ---------- */
let galLight = 'dusk', galRun = 0;
async function gallery() {
  const id = $('#galPlot').value, run = ++galRun, stock = id === galDefault();
  for (const n of $$('#shots figure')) { const im = $('img', n), k = n.dataset.shot; im.alt = `${id}: ${t({ aerial: 'From the air', street: 'From the street', plot: 'The view from the plot' }[k])}`; if (stock || !world) { im.src = `assets/gallery-${k}-${galLight}.jpg`; continue; } im.style.opacity = .35; const u = await world.shot(k, S.byId.get(id), galLight, k === 'aerial' ? 1280 : 960, k === 'aerial' ? 760 : 540); if (run !== galRun) return; im.src = u; im.style.opacity = 1; }
  if (!world && !stock) UI.toast(t('These pictures show {id}. Live pictures need 3D.', { id: galDefault() }));
}
$('#galPlot').onchange = gallery; $('#galLight').onclick = e => { const v = e.target.dataset.v; if (!v) return; galLight = v; $$('#galLight button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); gallery(); };

/* ---------- tour and sound ---------- */
const stopTour = () => X?.touched();
let ac = null; $('#sound').hidden = false; $('#sound').onclick = () => { // soft surf, made from filtered noise
  const b = $('#sound'), on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); if (!ac) { ac = new AudioContext(); const n = ac.sampleRate * 6, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.2; } const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620; const g = ac.createGain(); g.gain.value = .16; const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = .11; og.gain.value = .09; o.connect(og).connect(g.gain); s.connect(f).connect(g).connect(ac.destination); s.start(); o.start(); } on ? ac.resume() : ac.suspend(); };

/* ---------- ?edit: rebrand live in a sales meeting ---------- */
function editMode() {
  const f = document.createElement('form'); f.id = 'edit'; f.innerHTML = `<label class="field"><span>${t('Project name')}</span><input name="name" value="${esc(S.cfg.project.name)}"></label><label class="field"><span>${t('Colour')}</span><input name="col" type="color" value="${S.cfg.brand.accent}"></label><label class="field"><span>${t('Currency')}</span><select name="cur">${Object.keys(S.cfg.rates).map(c => `<option ${c === S.cur ? 'selected' : ''}>${c}</option>`).join('')}</select></label><button type="button" class="btn" id="savecfg">${t('Download config.json')}</button><button type="button" class="x" aria-label="${t('Close')}">×</button>`; body.append(f);
  f.addEventListener('submit', e => e.preventDefault());
  f.addEventListener('input', e => { const { name, col, cur } = f.elements, old = S.cfg.project.name, nw = name.value.trim() || old; if (e.target === name && nw !== old) { for (const k of ['disclaimer']) S.cfg[k] = S.cfg[k].replaceAll(old, nw); Object.assign(S.cfg.project, { name: nw, logo: nw }); } if (e.target === col) { S.cfg.brand.accent = col.value; document.documentElement.style.setProperty('--gold', col.value); if (S.sel) world?.setGhost(S.byId.get(S.sel)); } if (e.target === cur) { S.cur = S.cfg.currency = cur.value; } relabel(); });
  $('#savecfg').onclick = () => UI.save('config.json', JSON.stringify(S.cfg, null, 2), 'application/json'); $('.x', f).onclick = () => f.remove();
}

/* ---------- ?fps: live frame rate, quality level and graphics card ---------- */
function fpsMeter() { const n = document.createElement('div'); n.id = 'fps'; document.body.append(n); let c = 0, t0 = performance.now(); const go = t => { if (world?.alive) c++; else { c = 0; t0 = t; } if (t - t0 > 1000) { n.textContent = `${Math.round(c * 1000 / (t - t0))} fps, quality ${world.lo ? 'phone' : world.mid ? 'laptop' : 'high'}${world.step ? ' -' + world.step : ''}, ${world.W}×${world.H}, ${world.gpu.replace(/^ANGLE \((.*?), (.*?)(\(0x.*| Direct3D.*|, .*)$/, '$2').slice(0, 44)}`; c = 0; t0 = t; } requestAnimationFrame(go); }; requestAnimationFrame(go); }

/* ---------- start ---------- */
async function start3d() {
  if (q.get('3d') === '0') return; const { World, CAMS: K } = await import('./world.js'); if (!World.supported()) return; CAMS = K; try { await document.fonts.load('25px "DM Mono"'); } catch { }
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); const small = isPhone() || (navigator.deviceMemory || 8) < 4, w = new World($('#gl'), small, await World.load(small)); if (q.has('fixed')) w.fixed = true;
  w.after = movePins; w.lost = () => { world = null; to2d(); }; w.slow = () => { if (S.view === 'plan') { S.dim = '2d'; sync(); UI.toast(t('Switched to the 2D plan to keep things quick. Use 3D to switch back.')); } };
  world = w; w.setLight(S.light, true); const { Explore } = await import('./explore.js');
  X = new Explore({ world: w, sync, goHome, aim, toast: UI.toast, panel: () => { if (S.sel) UI.renderPanel(); }, deselect: () => { const m = X.mode; X.mode = ''; select(null, { focus: false }); X.mode = m; }, url: () => C.writeUrl(), lit: () => { $$('#light button').forEach(b => b.setAttribute('aria-pressed', 'false')); $('#lightc').textContent = t({ day: 'Day', dusk: 'Dusk', night: 'Night' }[S.light]); } }); window.__X = X; pins();
}
const to2d = () => { S.dim = '2d'; document.documentElement.classList.remove('gl'); sync(); };
(async () => {
  try { await load(); } catch (e) { console.error(e); $('#loader span').textContent = location.protocol === 'file:' ? 'Open this site through a web server, not as a file. The README shows how.' : 'The plot data did not load. Refresh the page to try again.'; return; }
  staticText(); storyText(); UI.bindFilters(); UI.renderFilters(); S.dim = '2d'; plan2d = new Plan2D($('#svgplan'), { hover, pick: id => select(id) }); gestures($('#maphit')); pins(); measure();
  if (/^#(plan|filter|list|plot|compare|shortlist)/.test(location.hash)) { route(); body.classList.remove('booting'); } else setView('story', { push: false }); // deep links skip the arrival: the 2D plan is usable at once
  window.__interactive = performance.now();
  try { await start3d(); } catch (e) { console.warn('3D is off:', e.message); world = null; }
  if (world) {
    S.dim = '3d'; if (S.view === 'plan') { sync(); world.cam = { ...world.home() }; world.shift = [...world.shiftTo]; world.mix = 1; if (S.sel) { world.setGhost(S.byId.get(S.sel)); world.cam = world.plotCam(S.byId.get(S.sel)); UI.renderPanel(); } X.restore(); X.refreshSpots(); X.firstVisit(); } else { storyCam(); world.cam = world.norm({ ...world.follow, fov: 36 }); if (!reduced()) { world.cam.d *= 1.35; world.cam.p += .1; } }
    world.moved = true; world.render(); document.documentElement.classList.add('gl'); sync(); if (S.view === 'story') storyCam();
  } else to2d();
  window.__ready3d = !!world; window.__world = world; window.__S = S; window.__UI = UI; window.__C = C; body.classList.remove('booting'); counters(); gallery(); if (q.has('edit')) editMode();
  if (world && (q.has('fps') || document.documentElement.hasAttribute('data-fps'))) fpsMeter();
  window.__done = performance.now();
})();
addEventListener('popstate', route); addEventListener('hashchange', () => { if (location.hash !== C.hash()) route(); });
document.addEventListener('visibilitychange', running);
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { measure(); if (world) { world.box = null; world.resize(); sync(); storyCam(); if (!world.alive) world.render(); } }, 120); });
