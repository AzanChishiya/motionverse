/**
 * Visual audit helper: screenshots every preset in a real Chromium browser and computes simple
 * image statistics (mean luminance, contrast, distinct colour buckets) to spot blank, too dark or
 * nearly identical scenes. Writes PNGs + stats to qa/visual/ (gitignored).
 *
 * Usage: node scripts/visual-audit.mjs [baseUrl]
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://127.0.0.1:4173';
const outDir = 'qa/visual';
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const t = m.text();
  if (/GL Driver Message|GPU stall due to ReadPixels/.test(t)) return;
  errors.push(`console: ${t}`);
});

await page.goto(`${base}/#/explore`);
await page.waitForSelector('.library-grid .card');
const ids = await page.evaluate(() =>
  [...new Set([...document.querySelectorAll('a[href*="#/experience/"]')].map((a) => a.getAttribute('href').split('/experience/')[1]))],
);
const names = await page.evaluate(() =>
  [...document.querySelectorAll('a[href*="#/experience/"]')].map((a) => (a.textContent ?? '').split('\n').map((s) => s.trim()).filter(Boolean)[0] ?? ''),
);
const PRESET_METADATA = ids.map((id, i) => ({ id, name: names[i] ?? id, category: '' }));
console.log('found presets:', PRESET_METADATA.length);

const stats = [];
const sheetPages = [];
for (let i = 0; i < PRESET_METADATA.length; i++) {
  const preset = PRESET_METADATA[i];
  await page.evaluate((pid) => { window.location.hash = `#/experience/${pid}`; }, preset.id);
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: /continue with touch & mouse/i }).click().catch(() => {});
  }
  await page.waitForSelector('canvas[aria-label*="interactive 3D scene"]', { timeout: 15000 });
  await page.waitForSelector('.perf-chip:has-text("fps")', { timeout: 15000 });
  await page.waitForTimeout(900);
  // Hide HUD + PiP + hint so the frame shows only the scene.
  await page.evaluate(() => {
    for (const sel of ['.viewer-top', '.hud-chip', '.perf-chip', '.controls-hint', '.pip', '.show-pip-btn', '.consent-card', '.quality-toast']) {
      document.querySelectorAll(sel).forEach((el) => { el.style.visibility = 'hidden'; });
    }
  });
  const buf = await page.screenshot({ type: 'png' });
  const file = `${outDir}/${String(i + 1).padStart(2, '0')}-${preset.id}.png`;
  writeFileSync(file, buf);

  // Compute image stats inside the browser using a 2D canvas.
  const b64 = buf.toString('base64');
  const st = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 120; c.height = 75;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, 120, 75);
    const { data: px } = ctx.getImageData(0, 0, 120, 75);
    let sum = 0, sum2 = 0;
    const buckets = new Set();
    for (let p = 0; p < px.length; p += 4) {
      const lum = 0.2126 * px[p] + 0.7152 * px[p + 1] + 0.0722 * px[p + 2];
      sum += lum; sum2 += lum * lum;
      buckets.add(`${px[p] >> 4},${px[p + 1] >> 4},${px[p + 2] >> 4}`);
    }
    const n = px.length / 4;
    const mean = sum / n;
    return { meanLum: +mean.toFixed(1), contrast: +Math.sqrt(Math.max(0, sum2 / n - mean * mean)).toFixed(1), colourBuckets: buckets.size };
  }, b64);
  const perf = (await page.locator('.perf-chip').textContent().catch(() => '')) ?? '';
  stats.push({ id: preset.id, name: preset.name, category: preset.category, ...st, perf: perf.replace(/\s+/g, ' ').trim(), bytes: buf.length });
  void sheetPages;
}
writeFileSync(`${outDir}/stats.json`, JSON.stringify(stats, null, 2));

// Contact sheets: 13 presets per sheet (4 sheets), each cell 320x200.
const sheetCount = Math.ceil(stats.length / 13);
for (let s = 0; s < sheetCount; s++) {
  const chunk = stats.slice(s * 13, s * 13 + 13);
  const cells = chunk.map((st) => {
    const b64 = readFileSync(`${outDir}/${String(stats.indexOf(st) + 1).padStart(2, '0')}-${st.id}.png`).toString('base64');
    return `<figure><img src="data:image/png;base64,${b64}"><figcaption>${stats.indexOf(st) + 1}. ${st.name} · lum ${st.meanLum} · contrast ${st.contrast}</figcaption></figure>`;
  }).join('');
  const sheet = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
  await sheet.setContent(`<style>body{margin:0;background:#111;color:#eee;font:13px sans-serif}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:8px}figure{margin:0}img{width:100%;display:block;border-radius:4px}figcaption{padding:4px 2px;font-size:12px}</style><div class="grid">${cells}</div>`);
  await sheet.screenshot({ path: `${outDir}/sheet-${s + 1}.png`, fullPage: true });
  await sheet.close();
}

await browser.close();
const sorted = [...stats].sort((a, b) => a.meanLum - b.meanLum);
console.log('presets captured:', stats.length, '| errors:', errors.length);
console.log('darkest:', sorted.slice(0, 5).map((s) => `${s.id}(${s.meanLum})`).join(', '));
console.log('flattest:', [...stats].sort((a, b) => a.contrast - b.contrast).slice(0, 5).map((s) => `${s.id}(${s.contrast})`).join(', '));
console.log('lowest colour variety:', [...stats].sort((a, b) => a.colourBuckets - b.colourBuckets).slice(0, 5).map((s) => `${s.id}(${s.colourBuckets})`).join(', '));
if (errors.length) console.log('errors:', errors.slice(0, 10));
