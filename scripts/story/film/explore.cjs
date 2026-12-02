// Explore the game in a phone viewport (real time, for looking around): node explore.cjs steps.json outdir [w h]
// steps: [{goto?, init?, js?, click?, tap?:[x,y], wait?:ms, waitFor?:js, shot?:name}]
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [stepsF, out, W = '390', H = '844'] = process.argv.slice(2);
  const steps = JSON.parse(fs.readFileSync(stepsF, 'utf8'));
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'Asia/Bangkok' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('[ex]')) console.log('C', m.type(), m.text().slice(0, 300)); });
  const t0 = Date.now();
  for (const s of steps) {
    try {
      if (s.goto) await p.goto('http://127.0.0.1:5261/' + s.goto, { waitUntil: 'load', timeout: 300000 });
      if (s.init) await p.evaluate(s.init);
      if (s.js) { const r = await p.evaluate(s.js); if (r !== undefined) console.log('R', JSON.stringify(r).slice(0, 3000)); }
      if (s.click) await p.click(s.click, { timeout: 20000 });
      if (s.tap) await p.mouse.click(s.tap[0], s.tap[1]);
      if (s.wait) await p.waitForTimeout(s.wait);
      if (s.waitFor) await p.waitForFunction(s.waitFor, null, { timeout: 300000 });
      if (s.shot) { await p.screenshot({ path: `${out}/${s.shot}.png`, timeout: 120000 }); console.log('shot', s.shot, Math.round((Date.now() - t0) / 1000)); }
    } catch (e) { console.log('STEPERR', JSON.stringify(s).slice(0, 100), e.message.slice(0, 300)); }
  }
  await b.close();
})();
