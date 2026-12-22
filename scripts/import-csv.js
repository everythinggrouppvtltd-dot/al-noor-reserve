#!/usr/bin/env node
/* Updates data/plots.json from a CSV:  node scripts/import-csv.js [file.csv]   (default data/statuses.csv)
   Needs an "id" column. Any of status, condition, price_aed, handover, last_updated may follow; blanks are left alone.
   If any row is wrong nothing is written. The CSV exported by the website can be edited and imported too. */
const fs = require('fs'), path = require('path');
const { STATUSES, CONDITIONS, recalc, readCsv, toCsv } = require('./lib.js');
const dir = path.join(__dirname, '..', 'data'), dataFile = path.join(dir, 'plots.json');
const file = path.resolve(process.argv[2] || path.join(dir, 'statuses.csv'));
const data = JSON.parse(fs.readFileSync(dataFile, 'utf8')), byId = new Map(data.plots.map(p => [p.id, p]));
const today = new Date().toISOString().slice(0, 10), errors = [], changes = [];
const match = (list, v) => list.find(x => x.toLowerCase() === v.toLowerCase());
const rows = readCsv(fs.readFileSync(file, 'utf8'));
if (!rows.length || !('id' in rows[0])) { console.error('No rows found, or the "id" column is missing.'); process.exit(1); }
rows.forEach((r, i) => {
  const line = i + 2, p = byId.get((r.id || '').toUpperCase());
  if (!p) return errors.push(`Line ${line}: there is no plot "${r.id}".`);
  const next = {};
  if (r.status) (next.status = match(STATUSES, r.status)) || errors.push(`Line ${line}: status "${r.status}" should be ${STATUSES.join(', ')}.`);
  if (r.condition) (next.condition = match(CONDITIONS, r.condition)) || errors.push(`Line ${line}: condition "${r.condition}" should be ${CONDITIONS.join(', ')}.`);
  if (r.price_aed) { const v = Number(r.price_aed.replace(/[, ]/g, '')); v > 0 ? next.price_aed = Math.round(v) : errors.push(`Line ${line}: price "${r.price_aed}" is not a number.`); }
  if (r.handover) /^(Q[1-4] 20\d\d|Ready now)$/i.test(r.handover) ? next.handover = r.handover[0].toUpperCase() + r.handover.slice(1) : errors.push(`Line ${line}: handover "${r.handover}" should look like Q2 2028, or Ready now.`);
  const diff = Object.keys(next).filter(k => next[k] !== undefined && next[k] !== p[k]);
  if (!diff.length) return;
  if (r.last_updated && r.last_updated !== p.last_updated && !/^\d{4}-\d\d-\d\d$/.test(r.last_updated)) errors.push(`Line ${line}: last_updated should look like 2026-12-31.`);
  changes.push([p, next, diff, r.last_updated && r.last_updated !== p.last_updated ? r.last_updated : today]);
});
if (errors.length) { console.error(errors.join('\n') + '\nNothing was changed.'); process.exit(1); }
for (const [p, next, diff, date] of changes) {
  console.log(p.id, diff.map(k => `${k}: ${p[k]} -> ${next[k]}`).join('; '));
  Object.assign(p, next, { last_updated: date }); recalc(p);
}
if (changes.length) {
  data.meta.updated = today;
  fs.writeFileSync(dataFile, `{\n"meta": ${JSON.stringify(data.meta)},\n"site": ${JSON.stringify(data.site)},\n"plots": [\n${data.plots.map(p => JSON.stringify(p)).join(',\n')}\n]\n}\n`);
  fs.writeFileSync(path.join(dir, 'statuses.csv'), toCsv(data.plots));
}
console.log(`${changes.length} plot(s) updated.`);
