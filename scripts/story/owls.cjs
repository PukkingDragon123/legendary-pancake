// Film owl sprite sequences in dev-owlstudio.html: node owls.cjs <jobs.json> <outdir> [size]
// job: { name, spec, frames, dt, warm, replay: [[frameIndex, action]...], fmt: 'webp'|'png' }
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [jobsFile, out, size = '480', only = ''] = process.argv.slice(2);
  const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8')).filter((j) => !only || only.split(',').includes(j.name));
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +size, height: +size } });
  p.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 200)));
  p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 200)); });
  await p.goto(`http://localhost:5280/dev-owlstudio.html?size=${size}`, { waitUntil: 'load', timeout: 240000 });
  await p.waitForFunction(() => window.__ready, null, { timeout: 240000 });
  for (const j of jobs) {
    const dir = `${out}/${j.name}`;
    fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    const info = await p.evaluate((s) => window.setup(s), j.spec);
    // warm-up: let periodic motions (wingbeats, breathing) reach their steady swing
    if (j.warm) await p.evaluate(([n, dt]) => { for (let i = 0; i < n; i++) window.frame(dt, undefined, 'none'); }, [Math.round(j.warm / (j.dt ?? 1 / 30)), j.dt ?? 1 / 30]);
    const replay = new Map((j.replay ?? []).map(([i, a]) => [i, a]));
    for (let i = 0; i < (j.frames ?? 1); i++) {
      const url = await p.evaluate(([dt, a, fmt]) => window.frame(dt, a || undefined, fmt), [i === 0 && !j.warm ? 0.0001 : (j.dt ?? 1 / 30), replay.get(i) ?? null, j.fmt ?? 'webp']);
      const ext = (j.fmt ?? 'webp') === 'png' ? 'png' : 'webp';
      fs.writeFileSync(`${dir}/f${String(i).padStart(3, '0')}.${ext}`, Buffer.from(url.split(',')[1], 'base64'));
    }
    fs.writeFileSync(`${dir}/info.json`, JSON.stringify({ ...info, frames: j.frames ?? 1, size: +size }));
    console.log(j.name, j.frames ?? 1, Date.now() - t0, 'ms');
  }
  await b.close();
})();
