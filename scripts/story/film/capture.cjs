// [film21] Film the real game, deterministically, frame by frame: node capture.cjs <take.json> <outdir> [only frames a-b]
// The page runs on Playwright's fake clock. After boot the clock is paused; each frame advances it by 1/30 s, runs the
// game's animation-frame callbacks once (they are queued, not run by the browser), steps every CSS animation and
// transition to the same virtual time (Web Animations API), and screenshots the page. Taps, holds and drags happen at
// the take's times, between frames, and are logged (with their screen position) to <outdir>/input.json so the film can
// show a soft ripple where a finger touched.
//
// take: { w, h, dpr, mobile, time: ISO start time, url: 'index.html?...', save: true (lived-in save from
//   dev-filmsave.html) | false, css: extra CSS, boot: [js...] (run after boot, clock still flowing), settle: seconds of
//   frames run before the first picture, frames: N, every: k (picture every k frames), quality: jpeg q,
//   events: [{ t, js | tap:[x,y] | down:[x,y] | up:true | drag:{ from:[x,y], to:[x,y], dur } | wheel:{x,y,dy} }] }
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const PORT = process.env.PORT ?? '5261';
const BASE = `http://127.0.0.1:${PORT}/`;

(async () => {
  const [takeF, out, range] = process.argv.slice(2);
  const take = JSON.parse(fs.readFileSync(takeF, 'utf8'));
  fs.mkdirSync(out, { recursive: true });
  const [fa, fb] = range ? range.split('-').map(Number) : [0, Infinity];
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const ctx = await b.newContext({
    viewport: { width: take.w ?? 390, height: take.h ?? 844 }, deviceScaleFactor: take.dpr ?? 2,
    isMobile: take.mobile ?? true, hasTouch: take.mobile ?? true, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'Asia/Bangkok',
  });
  const t0 = Date.now();
  const log = (...a) => console.log(Math.round((Date.now() - t0) / 1000) + 's', ...a);
  const start = new Date(take.time ?? '2026-12-07T22:40:00+07:00');
  // the lived-in save, dated to the take's day
  if (take.save !== false) {
    const sp = await ctx.newPage();
    await sp.goto(`${BASE}dev-filmsave.html?now=${start.getTime()}`, { waitUntil: 'load' });
    await sp.waitForFunction(() => window.__save, null, { timeout: 120000 });
    let save = await sp.evaluate(() => window.__save);
    if (take.saveMod) { const o = JSON.parse(save); new Function('s', take.saveMod)(o); save = JSON.stringify(o); }
    await sp.close();
    await ctx.addInitScript((s) => { if (!sessionStorage.getItem('film-seeded')) { localStorage.clear(); localStorage.setItem('hoot-hollow:save:v1', s); sessionStorage.setItem('film-seeded', '1'); } }, save);
  }
  if (take.init) await ctx.addInitScript(take.init);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log('PAGEERR', e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('[film]')) log('C', m.type(), m.text().slice(0, 300)); });
  await p.clock.install({ time: start });
  await p.goto(BASE + (take.url ?? 'index.html'), { waitUntil: 'load', timeout: 300000 });
  await p.waitForFunction(take.ready ?? '!!window.hh', null, { timeout: 400000, polling: 500 });
  try { await p.waitForLoadState('networkidle', { timeout: 60000 }); } catch { /* streaming */ }
  log('booted');
  if (take.css) await p.addStyleTag({ content: take.css });
  for (const js of take.boot ?? []) { await p.evaluate(js); await p.waitForTimeout(take.bootWait ?? 1500); }
  try { await p.waitForLoadState('networkidle', { timeout: 30000 }); } catch { /* */ }
  // pause the clock and take over the animation frames and the CSS animations
  for (let k = 0; k < 5; k++) {
    const pnow = await p.evaluate(() => Date.now());
    try { await p.clock.pauseAt(pnow + 4000 * (k + 1)); break; } catch (e) { log('pauseAt retry', e.message.slice(0, 80)); }
  }
  await p.evaluate(() => {
    const q = [];
    let id = 1;
    window.requestAnimationFrame = (cb) => { q.push([id, cb]); return id++; };
    window.cancelAnimationFrame = (x) => { const i = q.findIndex((e) => e[0] === x); if (i >= 0) q.splice(i, 1); };
    const seen = new WeakMap();
    window.__prev = performance.now();
    window.__film = (stepAnims) => {
      const now = performance.now();
      const run = q.splice(0);
      for (const [, cb] of run) { try { cb(now); } catch (e) { console.error('[film] raf', e && e.message); } }
      if (stepAnims) {
        for (const a of document.getAnimations()) {
          let s = seen.get(a);
          if (s === undefined) { s = window.__prev; seen.set(a, s); }
          const ct = (now - s) * (a.playbackRate || 1);
          let end = Infinity;
          try { end = a.effect.getComputedTiming().endTime; } catch { /* */ }
          if (isFinite(end) && ct >= end) { if (a.playState !== 'finished') { try { a.finish(); } catch { /* */ } } continue; }
          try { a.pause(); a.currentTime = ct; } catch { /* */ }
        }
      }
      window.__prev = now;
    };
  });
  const dt = 1000 / (take.fps ?? 30);
  const step = async (anims = true) => { await p.clock.runFor(dt); await p.evaluate((x) => window.__film(x), anims); };
  // settle: springs, textures, the camera
  const settle = Math.round((take.settle ?? 1) * (take.fps ?? 30));
  for (let i = 0; i < settle; i++) await step();
  for (const js of take.afterSettle ?? []) await p.evaluate(js);
  log('settled');
  const events = (take.events ?? []).map((e) => ({ ...e, f: Math.round(e.t * (take.fps ?? 30)) })).sort((a, c) => a.f - c.f);
  const input = [];
  const drags = [];
  const N = take.frames ?? 1, every = take.every ?? 1;
  for (let f = 0; f < N; f++) {
    for (const e of events.filter((x) => x.f === f)) {
      if (e.js) { const r = await p.evaluate(e.js); if (r !== undefined) log('js', JSON.stringify(r).slice(0, 300)); }
      if (e.tap) { await p.mouse.move(e.tap[0], e.tap[1]); await p.mouse.down(); await p.mouse.up(); input.push({ f, kind: 'tap', x: e.tap[0], y: e.tap[1] }); }
      if (e.down) { await p.mouse.move(e.down[0], e.down[1]); await p.mouse.down(); input.push({ f, kind: 'down', x: e.down[0], y: e.down[1] }); }
      if (e.up) { await p.mouse.up(); input.push({ f, kind: 'up' }); }
      if (e.drag) { const d = e.drag; await p.mouse.move(d.from[0], d.from[1]); await p.mouse.down(); drags.push({ ...d, f0: f, f1: f + Math.round(d.dur * (take.fps ?? 30)) }); input.push({ f, kind: 'down', x: d.from[0], y: d.from[1] }); }
      if (e.wheel) { await p.mouse.move(e.wheel.x, e.wheel.y); await p.mouse.wheel(0, e.wheel.dy); }
    }
    for (const d of drags) {
      if (f > d.f0 && f <= d.f1) {
        const k = (f - d.f0) / (d.f1 - d.f0), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const x = d.from[0] + (d.to[0] - d.from[0]) * e, y = d.from[1] + (d.to[1] - d.from[1]) * e;
        await p.mouse.move(x, y);
        input.push({ f, kind: 'move', x, y });
        if (f === d.f1) { await p.mouse.up(); input.push({ f, kind: 'up' }); }
      }
    }
    await step();
    if (f % every === 0 && f >= fa && f <= fb) {
      await p.screenshot({ path: path.join(out, `f${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: take.quality ?? 93, timeout: 300000 });
    }
    if (f % 30 === 0) log('frame', f);
  }
  fs.writeFileSync(path.join(out, 'input.json'), JSON.stringify({ w: take.w ?? 390, h: take.h ?? 844, dpr: take.dpr ?? 2, input }));
  log('done', N);
  await b.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
