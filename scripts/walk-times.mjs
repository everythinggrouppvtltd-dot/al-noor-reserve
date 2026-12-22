/* Recalculates beach_m and clubhouse_m in data/plots.json from the streets, so the listed minutes match the routes drawn on the map.
   Run after make-plots.js or after moving roads:  node scripts/walk-times.mjs */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), file = path.join(root, 'data/plots.json'), tmp = fs.mkdtempSync(path.join(root, '.wt-'));
try {
  fs.cpSync(path.join(root, 'js'), tmp, { recursive: true }); fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"module"}');
  const mod = n => import(pathToFileURL(path.join(tmp, n))), { S } = await mod('core.js'), { route } = await mod('explore.js'), raw = fs.readFileSync(file, 'utf8'), data = JSON.parse(raw); S.site = data.site; S.plots = data.plots; S.byId = new Map(S.plots.map(p => [p.id, p]));
  for (const p of data.plots) {
    const b = route(p, 'beach'), c = route(p, 'clubhouse'); if (!b || !c) throw new Error('no route from ' + p.id); p.beach_m = Math.round(b.m / 10) * 10; p.clubhouse_m = Math.round(c.m / 10) * 10;
    const h = p.highlights.filter(s => !(s === 'Under two minutes to the sand' && p.beach_m > 120) && !(s === 'Short walk to the clubhouse' && p.clubhouse_m > 250)), more = [p.beach_m <= 120 && 'Under two minutes to the sand', p.clubhouse_m <= 250 && 'Short walk to the clubhouse', 'Quiet internal road', 'Serviced plot, ready to connect'].filter(s => s && !h.includes(s)); while (h.length < Math.min(3, p.highlights.length) && more.length) h.push(more.shift()); p.highlights = h;
  }
  const { plots } = data, i = raw.indexOf('"plots":'), head = raw.slice(0, i); fs.writeFileSync(file, head + '"plots":' + raw.slice(i + 8, raw.indexOf('{', i)) + plots.map(p => JSON.stringify(p)).join(',\n') + raw.slice(raw.lastIndexOf('}', raw.lastIndexOf(']')) + 1));
  console.log(data.plots.map(p => `${p.id} ${p.beach_m}/${p.clubhouse_m}`).join('  '));
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
