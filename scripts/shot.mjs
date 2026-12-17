/** Take viewer screenshots for selected preset ids: node scripts/shot.mjs id1,id2 [baseUrl] */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const ids = (process.argv[2] ?? '').split(',').filter(Boolean);
const base = process.argv[3] ?? 'http://127.0.0.1:4173';
const outDir = 'qa/visual-after';
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const t = m.text();
  if (!/GL Driver Message|GPU stall due to ReadPixels/.test(t)) errors.push(t.slice(0, 300));
});
await page.goto(`${base}/#/explore`);
await page.waitForSelector('.library-grid .card');
for (const id of ids) {
  await page.evaluate((pid) => { window.location.hash = `#/experience/${pid}`; }, id);
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: /continue with touch & mouse/i }).click().catch(() => {});
  }
  await page.waitForSelector('canvas[aria-label*="interactive 3D scene"]', { timeout: 15000 });
  await page.waitForTimeout(Number(process.env.SHOT_WAIT ?? 2200));
  await page.screenshot({ path: `${outDir}/${id}.png` });
  console.log('shot', id);
}
if (errors.length) console.log('errors:', errors);
await browser.close();
