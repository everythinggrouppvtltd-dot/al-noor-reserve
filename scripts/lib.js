/* Shared by the data scripts. */
const STATUSES = ['Available', 'Reserved', 'Sold'];
const CONDITIONS = ['Vacant & serviced', 'Infrastructure in progress', 'Under construction', 'Ready'];
const COLUMNS = ['id', 'status', 'condition', 'price_aed', 'handover', 'last_updated'];
const recalc = p => { p.aed_per_sqft = Math.round(p.price_aed / p.area_sqft); return p; };
const cell = v => /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
const toCsv = plots => [COLUMNS.join(','), ...plots.map(p => COLUMNS.map(c => cell(p[c])).join(','))].join('\n') + '\n';
function readCsv(text) {
  const rows = [[]]; let cur = '', q = false; text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { rows[rows.length - 1].push(cur); cur = ''; }
    else if (c === '\n') { rows[rows.length - 1].push(cur); cur = ''; rows.push([]); }
    else if (c !== '\r') cur += c;
  }
  rows[rows.length - 1].push(cur);
  const [head, ...body] = rows.filter(r => r.some(c => c.trim()));
  const keys = head.map(h => h.trim().toLowerCase());
  return body.map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()])));
}
module.exports = { STATUSES, CONDITIONS, COLUMNS, recalc, toCsv, readCsv };
