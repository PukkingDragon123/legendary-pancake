// Screenshot dev pages: node pages.cjs <outdir> <w> <h> <dpr> name|path|wait ...
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [out, w, h, dpr, ...items] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const it of items) {
    const [name, path, wait = '15000'] = it.split('|');
    const t0 = Date.now();
    try {
      const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr, serviceWorkers: 'block' });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => console.log('PAGEERR', name, e.message.slice(0, 160)));
      await p.goto(`http://localhost:5280/${path}`, { waitUntil: 'load', timeout: 300000 });
      await p.waitForTimeout(+wait);
      await p.screenshot({ path: `${out}/${name}.png`, timeout: 240000 });
      await ctx.close();
      console.log(name, Date.now() - t0);
    } catch (e) { console.log('FAIL', name, String(e).slice(0, 200)); }
  }
  await b.close();
})();
