// Capture the real game's screens in one page: node game.cjs <outdir> <w> <h> <dpr> <hour> <steps...>
// step = name:panel[:wait]  (panel 'home' = no panel; 'breathe' = the breathing tab; 'out' = outside view)
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [out, w, h, dpr, hour, ...steps] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 200)));
  await p.addInitScript(() => {
    const s = { v: 2, name: 'Pip', onboarded: true, tutorial: { done: true, step: 99, gift: true }, coins: 1240, gems: 85, xp: 2600, level: 6, streak: 9 };
    try { if (!localStorage.getItem('hoot-hollow:save:v1')) localStorage.setItem('hoot-hollow:save:v1', JSON.stringify(s)); } catch {}
  });
  const t0 = Date.now();
  await p.goto(`http://localhost:5280/?q=medium${hour ? '&hour=' + hour : ''}`, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => !!window.hh, null, { timeout: 300000 }).catch(() => console.log('no hh'));
  console.log('hh', Date.now() - t0);
  for (let i = 0; i < 30; i++) {
    const showing = await p.evaluate(() => { const b = document.getElementById('boot'); return !!b && getComputedStyle(b).display !== 'none' && b.style.display !== 'none'; });
    if (!showing) break;
    if (i % 5 === 4) await p.mouse.click(+w / 2, +h / 2);
    await p.waitForTimeout(2000);
  }
  await p.evaluate(() => { const b = document.getElementById('boot'); if (b) b.style.display = 'none'; });
  await p.waitForTimeout(5000);
  for (const step of steps) {
    const [name, pan, wait = '9000'] = step.split(':');
    await p.evaluate(() => { window.hh.panel.value = null; window.hh.tab.value = 'home'; });
    await p.waitForTimeout(2500);
    if (pan === 'breathe') await p.evaluate(() => { window.hh.tab.value = 'breathe'; });
    else if (pan === 'out') await p.evaluate(() => { window.hh.scene.setOutside?.(true); });
    else if (pan !== 'home') await p.evaluate((x) => { window.hh.panel.value = x; }, pan);
    await p.waitForTimeout(+wait);
    await p.screenshot({ path: `${out}/${name}.png`, timeout: 180000 });
    if (pan === 'out') await p.evaluate(() => { window.hh.scene.setOutside?.(false); });
    console.log(name, Date.now() - t0);
  }
  await b.close();
})();
