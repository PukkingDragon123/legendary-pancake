// Render dev-storyvideo.html frame by frame: node render.cjs <outdir> <from frame> <to frame (excl)> [times...]
// With times given (seconds), renders just those stills as t_<sec>.jpg.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [out, from = '0', to = '1800', ...times] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 200)); });
  await p.goto('http://localhost:5280/dev-storyvideo.html', { waitUntil: 'load', timeout: 300000 });
  await p.waitForFunction(() => window.__ready, null, { timeout: 300000 });
  if (times.length) {
    for (const t of times) { await p.evaluate((x) => window.seek(x), +t); await p.screenshot({ path: `${out}/t_${t}.jpg`, type: 'jpeg', quality: 88 }); }
  } else {
    const t0 = Date.now();
    for (let f = +from; f < +to; f += +(process.env.STEP ?? 1)) {
      await p.evaluate((x) => window.seek(x), f / 30);
      await p.screenshot({ path: `${out}/f${String(f).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93 });
      if (f % 100 === 0) console.log(f, Math.round((Date.now() - t0) / 1000) + 's');
    }
  }
  fs.writeFileSync(`${out}/sfx.json`, JSON.stringify(await p.evaluate(() => window.__sfx)));
  await b.close();
})();
