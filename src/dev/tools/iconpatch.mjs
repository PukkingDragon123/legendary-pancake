// [alarm2] Re-bakes some icons and patches them into the atlas cell by cell, leaving every other icon as it is: opens
// /dev-iconbake.html?only=<regex> on a running dev server in headless Chromium, takes window.__cells and pastes each
// drawing into its cell of public/img/ui3d.webp (cells per src/ui/px/icons3d.ts). Needs playwright on the module path
// and python3 with Pillow.
//
//   npx vite --port 5291 &   then   NODE_PATH=<dir holding playwright> node src/dev/tools/iconpatch.mjs '^alarm$' [http://localhost:5291]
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

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`${base}/dev-iconbake.html?only=${encodeURIComponent(only)}`);
await page.waitForFunction(() => window.__done === true, null, { timeout: 600000 });
const cells = await page.evaluate(() => window.__cells ?? {});
await browser.close();

// the atlas index: { hd: [px, cells per row, y0], icons: { name: cell } }
const src = readFileSync(here('../../ui/px/icons3d.ts'), 'utf8');
const idx = JSON.parse(src.slice(src.indexOf('= {') + 2, src.lastIndexOf(';')));
const [n, cols, y0] = idx.hd, dir = mkdtempSync(join(tmpdir(), 'iconpatch-')), jobs = [];
for (const [name, url] of Object.entries(cells)) {
  const i = idx.icons[name];
  if (i === undefined) { console.warn('not in the atlas:', name); continue; }
  const f = join(dir, `${name}.png`);
  writeFileSync(f, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  jobs.push(`${f}:${(i % cols) * n}:${y0 + Math.floor(i / cols) * n}`);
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
a.save(sys.argv[1], 'WEBP', quality=92, method=6)
`, atlas, ...jobs]);
console.log('patched', jobs.length, 'icon(s) into public/img/ui3d.webp');
