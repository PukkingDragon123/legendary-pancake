// Print the presentation to PDF: node deliverables/presentation/build-pdf.cjs (Chromium via Playwright)
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, 'index.html'), { waitUntil: 'load' });
  await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
  await p.pdf({ path: path.join(__dirname, '..', 'HootHollow_Presentation.pdf'), width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true });
  await b.close();
})();
