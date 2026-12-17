import { expect, type Page } from '@playwright/test';
import { PRESET_METADATA } from '../src/presets/metadata/presets';

export const PRESET_COUNT = PRESET_METADATA.length;
export const PRESETS_META = PRESET_METADATA.map((p) => ({ id: p.id, name: p.name, category: p.category }));

/**
 * Collect page errors and console errors. Software WebGL in headless Chrome prints GPU driver
 * performance notes; those are warnings, not app errors, and are filtered out by exact text.
 */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (/GL Driver Message|GPU stall due to ReadPixels/.test(text)) return;
    errors.push(`console.error: ${text}`);
  });
  return errors;
}

export const SCENE_CANVAS = 'canvas[aria-label*="interactive 3D scene"]';

export async function dismissConsentIfVisible(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog');
  const visible = await dialog.isVisible().catch(() => false);
  if (visible) {
    await page.getByRole('button', { name: /continue with touch & mouse/i }).click();
    await expect(dialog).toBeHidden();
  }
}

/** Open an experience directly by URL hash and dismiss the consent card with the touch fallback. */
export async function openExperience(page: Page, id: string): Promise<void> {
  await page.goto(`/#/experience/${id}`);
  await dismissConsentIfVisible(page);
  await expect(page.locator(SCENE_CANVAS)).toBeVisible();
  await expect(page.locator('.perf-chip')).toContainText(/fps/i);
}

/** Wait until the viewer's HUD shows live frames. */
export async function waitForViewerRunning(page: Page): Promise<void> {
  await expect(page.locator('.perf-chip')).toContainText(/fps/i, { timeout: 15_000 });
}

export async function noHorizontalOverflow(page: Page): Promise<{ scrollWidth: number; innerWidth: number }> {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
}
