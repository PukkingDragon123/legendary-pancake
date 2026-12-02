// Film the 3D plates in dev-storyscene.html: node plates.cjs <outdir> <w> <h> <shot[:frames[:pre]]>...
// frames = 1: a still after `pre` seconds of settling; frames > 1: a sequence at 30 fps (jpg per frame)
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [out, w, h, ...shots] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +w, height: +h }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 200)); });
  const t0 = Date.now();
  await p.goto(`http://127.0.0.1:5261/dev-storyscene.html?open=1&q=${process.env.Q ?? "high"}`, { waitUntil: 'load', timeout: 300000 });
  await p.waitForFunction(() => window.__ready, null, { timeout: 400000 });
  console.log('ready', Date.now() - t0);
  for (const s of shots) {
    const [id, n = '1', pre = '1.2'] = s.split(':');
    await p.evaluate((x) => window.shot(x), id);
    // settle: springs, sky, particles and textures
    await p.evaluate((x) => { for (let i = 0; i < x * 30; i++) window.frame(1 / 30, false); }, +pre);
    await p.waitForTimeout(800);
    if (+n === 1) {
      await p.evaluate(() => window.frame(1 / 30, true));
      await p.screenshot({ path: `${out}/${id}.png`, timeout: 180000 });
      console.log(id, Date.now() - t0);
      continue;
    }
    fs.mkdirSync(`${out}/${id}`, { recursive: true });
    for (let i = 0; i < +n; i++) {
      await p.evaluate(() => window.frame(1 / 30, true));
      await p.screenshot({ path: `${out}/${id}/f${String(i).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 92, timeout: 180000 });
    }
    console.log(id, n, Date.now() - t0);
  }
  await b.close();
})();
