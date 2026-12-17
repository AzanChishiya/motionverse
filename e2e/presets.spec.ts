import { expect, test } from '@playwright/test';
import { collectErrors, dismissConsentIfVisible, PRESETS_META, SCENE_CANVAS } from './helpers';

test.describe('all presets in a real browser', () => {
  test('every one of the 52 presets loads, renders frames and reports no errors', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectErrors(page);
    await page.goto('/#/explore');

    const failures: string[] = [];
    for (const preset of PRESETS_META) {
      try {
        await page.evaluate((pid) => { window.location.hash = `#/experience/${pid}`; }, preset.id);
        await dismissConsentIfVisible(page);
        await expect(page.locator(SCENE_CANVAS)).toBeVisible({ timeout: 10_000 });
        await expect(page.locator('.perf-chip')).toContainText(/fps/i, { timeout: 10_000 });
        // Two animation frames at ~30 fps prove the loop keeps running after mount.
        await page.waitForTimeout(120);
        await expect(page.getByText(/stopped unexpectedly/i)).toHaveCount(0);
        const title = (await page.locator('.top-title h1').textContent())?.trim() ?? '';
        if (title !== preset.name) failures.push(`${preset.id}: title "${title}" != "${preset.name}"`);
        const canvas = await page.locator(SCENE_CANVAS).evaluate((c) => {
          const el = c as HTMLCanvasElement;
          return { w: el.width, h: el.height };
        });
        if (canvas.w < 50 || canvas.h < 50) failures.push(`${preset.id}: canvas too small ${canvas.w}x${canvas.h}`);
      } catch (err) {
        failures.push(`${preset.id}: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
      }
    }
    console.log(`[e2e] presets rendered: ${PRESETS_META.length - failures.length}/${PRESETS_META.length}`);
    if (failures.length > 0) console.log('[e2e] preset failures:', failures);
    expect(failures).toEqual([]);
    expect(errors).toEqual([]);
  });
});
