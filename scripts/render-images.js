#!/usr/bin/env node
/* Re-renders the pictures in assets/ from the 3D scene (hero, sharing image, gallery). Optional: only needed after big
   changes to the plots or the project name. Needs Playwright (npm i playwright) and a running local server:
   node scripts/render-images.js http://localhost:8080/ */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const url = (process.argv[2] || 'http://localhost:8080/') + '?3d=1&fixed&q=high', out = path.join(__dirname, '..', 'assets');
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(url); await p.waitForFunction('window.__done', null, { timeout: 180000 }); await p.evaluate(() => { __world.stop(); __world.start = () => { }; });
  const save = (n, u) => { const d = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(path.join(out, n), d); console.log(n, Math.round(d.length / 1024) + ' KB'); };
  save('hero.jpg', await p.evaluate(async () => { const { CAMS } = await import(new URL('js/world.js', location.href).href), w = __world; w.resize(1600, 900); return w.still(w.norm({ ...CAMS.arrive[0], fov: 36 }), 'dusk', 1600, 900, .3); }));
  save('og.jpg', await p.evaluate(async () => {
    const { CAMS } = await import(new URL('js/world.js', location.href).href), w = __world; w.resize(1200, 630); const im = new Image(); im.src = w.still(w.norm({ ...CAMS.arrive[1], d: 620, p: .3, fov: 36 }), 'dusk', 1200, 630, .5); await im.decode(); await document.fonts.load('96px Italiana');
    const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const q = g.createLinearGradient(0, 230, 0, 630); q.addColorStop(0, 'rgba(8,7,6,0)'); q.addColorStop(1, 'rgba(8,7,6,.88)'); g.fillStyle = q; g.fillRect(0, 0, 1200, 630); g.fillStyle = '#efe5d0'; g.font = '112px Italiana'; g.fillText(__S.cfg.project.name, 56, 536); g.font = '25px Instrument'; g.fillText('Interactive masterplan. Demo project, all figures invented.', 62, 584); return c.toDataURL('image/jpeg', .86);
  }));
  const id = await p.evaluate(() => (__S.plots.find(p => p.view === 'Lagoon' && p.condition === 'Ready') || __S.plots[0]).id);
  for (const l of ['dusk', 'night']) for (const [k, w, h] of [['aerial', 1280, 760], ['street', 960, 540], ['plot', 960, 540]]) save(`gallery-${k}-${l}.jpg`, await p.evaluate(([k, l, w, h, id]) => __world.shot(k, __S.byId.get(id), l, w, h), [k, l, w, h, id]));
  await b.close();
})();
