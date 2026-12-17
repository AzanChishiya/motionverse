/** Capture README screenshots from the production preview: node scripts/docs-screenshots.mjs [baseUrl] */
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://127.0.0.1:4173';
const out = 'docs/screenshots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });

await page.goto(`${base}/#/`);
await page.waitForTimeout(1800);
await page.screenshot({ path: `${out}/landing.png` });

await page.goto(`${base}/#/explore`);
await page.waitForSelector('.library-grid .card');
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/explorer.png` });

await page.goto(`${base}/#/playground`);
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/playground.png` });

await page.goto(`${base}/#/settings`);
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/settings.png` });

for (const [id, wait] of [['koi-pond', 1800], ['nebula-explorer', 1500], ['musical-particles', 1500], ['fireworks-symphony', 900]]) {
  await page.evaluate((pid) => { window.location.hash = `#/experience/${pid}`; }, id);
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: /continue with touch & mouse/i }).click().catch(() => {});
  }
  await page.waitForSelector('canvas[aria-label*="interactive 3D scene"]', { timeout: 15000 });
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/viewer-${id}.png` });
  console.log('captured', id);
}
await browser.close();
