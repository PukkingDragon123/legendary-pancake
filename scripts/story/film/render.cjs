// [film21] Render dev-film21.html frame by frame: node render.cjs <outdir> <from frame> <to frame (excl)> [step]
// PAGES=n renders with n pages of one browser in parallel (frames dealt out in blocks).
// Stills: node render.cjs <outdir> t 12.5 30 ... (seconds) -> t_<sec>.jpg
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [out, from = '0', to = '4500', step = '1', ...rest] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async () => {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    p.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 300)));
    p.on('console', (m) => { if (m.type() === 'error') console.log('C', m.text().slice(0, 300)); });
    await p.goto(`http://127.0.0.1:${process.env.PORT ?? '5261'}/dev-film21.html`, { waitUntil: 'load', timeout: 300000 });
    await p.waitForFunction(() => window.__ready, null, { timeout: 300000 });
    return p;
  };
  const t0 = Date.now();
  if (from === 't') {
    const p = await open();
    for (const t of [to, step, ...rest]) {
      await p.evaluate((x) => window.seek(x), +t);
      await p.screenshot({ path: `${out}/t_${t}.jpg`, type: 'jpeg', quality: 90 });
      console.log('t', t, Math.round((Date.now() - t0) / 1000) + 's');
    }
    fs.writeFileSync(`${out}/sfx.json`, JSON.stringify(await p.evaluate(() => window.__sfx)));
  } else {
    const n = +(process.env.PAGES ?? 1);
    const frames = [];
    if (process.env.FRAMES) { for (const r of process.env.FRAMES.split(',')) { const [ab, st = '1'] = r.split(':'); const [x, y] = ab.split('-').map(Number); for (let f = x; f <= y; f += +st) frames.push(f); } }
    else for (let f = +from; f < +to; f += +step) frames.push(f);
    if (process.env.REVERSE) frames.reverse();
    const pages = await Promise.all(Array.from({ length: n }, open));
    fs.writeFileSync(`${out}/sfx.json`, JSON.stringify(await pages[0].evaluate(() => window.__sfx)));
    // contiguous blocks per page keep texture caches warm
    const per = Math.ceil(frames.length / n);
    let done = 0;
    await Promise.all(pages.map(async (p, i) => {
      for (const f of frames.slice(i * per, (i + 1) * per)) {
        const file = `${out}/f${String(f).padStart(5, '0')}.jpg`;
        if (fs.existsSync(file) && !process.env.FORCE) { done++; continue; }
        await p.evaluate((x) => window.seek(x), f / 30);
        await p.screenshot({ path: file, type: 'jpeg', quality: 93 });
        if (++done % 60 === 0) console.log(done, '/', frames.length, Math.round((Date.now() - t0) / 1000) + 's');
      }
    }));
  }
  await b.close();
})();
