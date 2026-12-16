// [alarm2] Re-bakes some icons and patches them into the atlas cell by cell, leaving every other icon as it is: opens
// /dev-iconbake.html?only=<regex> on a running dev server in headless Chromium, takes window.__cells and pastes each
// drawing into its cell of public/img/ui3d.webp (cells per src/ui/px/icons3d.ts). Needs playwright on the module path
// and python3 with Pillow.
// [icons10] `--all` bakes the whole family and writes src/ui/px/icons3d.ts, public/img/ui3d.webp and
// public/img/ui3d-shelf.webp (new icons get their cells this way).
//
//   npx vite --port 5291 &   then   NODE_PATH=<dir holding playwright> node src/dev/tools/iconpatch.mjs '^alarm$' [http://localhost:5291]
//                                    NODE_PATH=<dir holding playwright> node src/dev/tools/iconpatch.mjs --all [http://localhost:5291]
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const only = process.argv[2] ?? '^alarm$', base = process.argv[3] ?? 'http://localhost:5291';
const all = only === '--all';

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
page.on('pageerror', (e) => console.error('pageerror', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
page.setDefaultNavigationTimeout(300000);
await page.goto(all ? `${base}/dev-iconbake.html` : `${base}/dev-iconbake.html?only=${encodeURIComponent(only)}`);
await page.waitForFunction(() => window.__done === true, null, { timeout: 1800000, polling: 2000 });
const dir = mkdtempSync(join(tmpdir(), 'iconpatch-'));
const webp = (png, out, q) => execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
Image.open(sys.argv[1]).convert('RGBA').save(sys.argv[2], 'WEBP', quality=int(sys.argv[3]), method=6, alpha_quality=90)
`, png, out, String(q)]);
if (all) {
  const { mod, atlas, shelf } = await page.evaluate(() => ({ mod: window.__module, atlas: window.__atlas, shelf: window.__shelfAtlas }));
  await browser.close();
  writeFileSync(here('../../ui/px/icons3d.ts'), mod);
  for (const [url, out, q] of [[atlas, '../../../public/img/ui3d.webp', 88], [shelf, '../../../public/img/ui3d-shelf.webp', 90]]) {
    const f = join(dir, 'a.png');
    writeFileSync(f, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    webp(f, here(out), q);
  }
  console.log('wrote the icon atlas, the shelf atlas and src/ui/px/icons3d.ts');
  process.exit(0);
}
const cells = await page.evaluate(() => window.__cells ?? {});
const cellsXL = await page.evaluate(() => window.__cellsXL ?? {}); // [owl27] the big drawings too
await browser.close();

// the atlas index: { hd: [px, cells per row, y0], icons: { name: cell } }
const src = readFileSync(here('../../ui/px/icons3d.ts'), 'utf8');
const idx = JSON.parse(src.slice(src.indexOf('= {') + 2, src.lastIndexOf(';')));
const [n, cols, y0] = idx.hd, jobs = [];
for (const [name, url] of Object.entries(cells)) {
  const i = idx.icons[name];
  if (i === undefined) { console.warn('not in the atlas:', name); continue; }
  const f = join(dir, `${name}.png`);
  writeFileSync(f, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  jobs.push(`${f}:${(i % cols) * n}:${y0 + Math.floor(i / cols) * n}`);
}
// [owl27] the big drawings (xl: [px, per row, y], xlIcons: { name: cell })
if (idx.xl && idx.xlIcons) {
  const [xn, xcols, xy0] = idx.xl;
  for (const [name, url] of Object.entries(cellsXL)) {
    const i = idx.xlIcons[name];
    if (i === undefined) continue;
    const f = join(dir, `${name}.xl.png`);
    writeFileSync(f, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    jobs.push(`${f}:${(i % xcols) * xn}:${xy0 + Math.floor(i / xcols) * xn}`);
  }
}
const atlas = here('../../../public/img/ui3d.webp');
execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
a = Image.open(sys.argv[1]).convert('RGBA')
for j in sys.argv[2:]:
    f, x, y = j.rsplit(':', 2)
    im = Image.open(f).convert('RGBA')
    a.paste(im, (int(x), int(y)))
a.save(sys.argv[1], 'WEBP', quality=88, method=6, alpha_quality=90)
`, atlas, ...jobs]);
console.log('patched', jobs.length, 'icon(s) into public/img/ui3d.webp');
