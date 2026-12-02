// [film21] Stills of the real game's screens on a paused clock: node stills.cjs <take.json> <outdir>
// take: { w, h, dpr, time, url, shots: [{ name, js?, tap?:[x,y], steps?: n, ms?: per step, shot?: false }] }
// Each shot runs its js (or tap), then advances the clock n steps of ms (each step runs the game's frame once and
// moves CSS animations on), then screenshots. The lived-in save comes from dev-filmsave.html.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = `http://127.0.0.1:${process.env.PORT ?? '5261'}/`;
(async () => {
  const [takeF, out] = process.argv.slice(2);
  const take = JSON.parse(fs.readFileSync(takeF, 'utf8'));
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const ctx = await b.newContext({ viewport: { width: take.w ?? 390, height: take.h ?? 844 }, deviceScaleFactor: take.dpr ?? 2, isMobile: take.mobile ?? true, hasTouch: take.mobile ?? true, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'Asia/Bangkok' });
  const t0 = Date.now();
  const log = (...a) => console.log(Math.round((Date.now() - t0) / 1000) + 's', ...a);
  const start = new Date(take.time ?? '2026-12-07T22:40:00+07:00');
  const sp = await ctx.newPage();
  await sp.goto(`${BASE}dev-filmsave.html?now=${start.getTime()}`, { waitUntil: 'load' });
  await sp.waitForFunction(() => window.__save, null, { timeout: 120000 });
  let save = await sp.evaluate(() => window.__save);
  if (take.saveMod) { const o = JSON.parse(save); new Function('s', take.saveMod)(o); save = JSON.stringify(o); }
  await sp.close();
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('film-seeded')) { localStorage.clear(); localStorage.setItem('hoot-hollow:save:v1', s); sessionStorage.setItem('film-seeded', '1'); } }, save);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log('PAGEERR', e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error') log('C', m.text().slice(0, 200)); });
  await p.clock.install({ time: start });
  await p.goto(BASE + (take.url ?? 'index.html'), { waitUntil: 'load', timeout: 300000 });
  await p.waitForFunction('!!window.hh', null, { timeout: 400000, polling: 500 });
  try { await p.waitForLoadState('networkidle', { timeout: 40000 }); } catch { /* */ }
  log('booted');
  if (take.css) await p.addStyleTag({ content: take.css });
  for (let k = 0; k < 5; k++) {
    const pnow = await p.evaluate(() => Date.now());
    try { await p.clock.pauseAt(pnow + 4000 * (k + 1)); break; } catch (e) { log('pauseAt retry'); }
  }
  await p.evaluate(() => {
    const q = []; let id = 1;
    window.requestAnimationFrame = (cb) => { q.push([id, cb]); return id++; };
    window.cancelAnimationFrame = (x) => { const i = q.findIndex((e) => e[0] === x); if (i >= 0) q.splice(i, 1); };
    const seen = new WeakMap();
    window.__prev = performance.now();
    window.__film = () => {
      const now = performance.now();
      for (const [, cb] of q.splice(0)) { try { cb(now); } catch (e) { console.error('[film] raf', e && e.message); } }
      for (const a of document.getAnimations()) {
        let s = seen.get(a); if (s === undefined) { s = window.__prev; seen.set(a, s); }
        const ct = (now - s) * (a.playbackRate || 1);
        let end = Infinity; try { end = a.effect.getComputedTiming().endTime; } catch { /* */ }
        if (isFinite(end) && ct >= end) { if (a.playState !== 'finished') { try { a.finish(); } catch { /* */ } } continue; }
        try { a.pause(); a.currentTime = ct; } catch { /* */ }
      }
      window.__prev = now;
    };
  });
  const step = async (ms) => { await p.clock.runFor(ms); await p.evaluate(() => window.__film()); };
  for (let i = 0; i < 3; i++) await step(300);
  log('settled');
  for (const s of take.shots) {
    try {
      if (s.js) { const r = await p.evaluate(s.js); if (r !== undefined) log(s.name, 'js', JSON.stringify(r).slice(0, 400)); }
      if (s.ff) { await p.clock.fastForward(s.ff); await p.evaluate(() => window.__film()); }
      if (s.tap) await p.mouse.click(s.tap[0], s.tap[1]);
      if (s.down) { await p.mouse.move(s.down[0], s.down[1]); await p.mouse.down(); }
      if (s.up) await p.mouse.up();
      for (let i = 0; i < (s.steps ?? 6); i++) await step(s.ms ?? 250);
      if (s.shot !== false) { await p.screenshot({ path: path.join(out, s.name + '.jpg'), type: 'jpeg', quality: 94, timeout: 300000 }); log('shot', s.name); }
    } catch (e) { log('ERR', s.name, e.message.slice(0, 200)); }
  }
  await b.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
