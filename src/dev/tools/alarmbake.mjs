// [alarm2] Bakes the alarm clock's 2D sprites: opens dev-alarmbake.html on a running dev server in headless Chromium and
// writes src/ui/px/alarmclock.ts and public/img/alarmclock.webp (needs playwright on the module path and python3 with
// Pillow for the WebP).
//
//   npx vite --port 5291 &   then   NODE_PATH=<dir holding playwright> node src/dev/tools/alarmbake.mjs [http://localhost:5291]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const base = process.argv[2] ?? 'http://localhost:5291';

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`${base}/dev-alarmbake.html`);
await page.waitForFunction(() => !!window.__alarm, null, { timeout: 300000 });
const { module, atlas } = await page.evaluate(() => window.__alarm);
await browser.close();

writeFileSync(here('../../ui/px/alarmclock.ts'), module);
const png = here('../../../public/img/alarmclock.png'), webp = here('../../../public/img/alarmclock.webp');
writeFileSync(png, Buffer.from(atlas.slice(atlas.indexOf(',') + 1), 'base64'));
execFileSync('python3', ['-I', '-c', 'import sys,os; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], "WEBP", quality=90, method=6); os.remove(sys.argv[1])', png, webp]);
console.log('wrote src/ui/px/alarmclock.ts and public/img/alarmclock.webp');
