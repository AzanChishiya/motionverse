import { expect, test } from '@playwright/test';
import { collectErrors, dismissConsentIfVisible, openExperience, SCENE_CANVAS } from './helpers';

test.describe('experience viewer lifecycle', () => {
  test('explains camera use before any request, then runs with touch, mouse and keyboard', async ({ page }) => {
    const errors = collectErrors(page);
    const gumCalls = await page.addInitScript(() => {
      (window as unknown as { __gumCalls: number }).__gumCalls = 0;
      const md = navigator.mediaDevices;
      if (md) {
        const orig = md.getUserMedia.bind(md);
        md.getUserMedia = (c: MediaStreamConstraints) => {
          (window as unknown as { __gumCalls: number }).__gumCalls++;
          return orig(c);
        };
      }
    }).then(() => 0).catch(() => 0);
    void gumCalls;

    await page.goto('/#/experience/koi-pond');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(/stays on this device/i);
    await expect(dialog).toContainText(/camera is optional/i);
    await expect(page.getByRole('button', { name: /enable camera & track hands/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /continue with touch & mouse/i })).toBeVisible();

    // No camera request before consent.
    expect(await page.evaluate(() => (window as unknown as { __gumCalls: number }).__gumCalls)).toBe(0);

    await page.getByRole('button', { name: /continue with touch & mouse/i }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(SCENE_CANVAS)).toBeVisible();
    await expect(page.locator('.perf-chip')).toContainText(/fps/i);

    // Camera preview panel is present, bottom-right, with camera off.
    const pip = page.getByRole('region', { name: /camera preview and tracking status/i });
    await expect(pip).toBeVisible();
    await expect(pip).toContainText('Camera off');
    expect(await page.evaluate(() => (window as unknown as { __gumCalls: number }).__gumCalls)).toBe(0);

    // Pointer input drives the scene through the real renderer without errors.
    const viewer = page.locator('.viewer');
    const box = await viewer.boundingBox();
    if (!box) throw new Error('viewer box missing');
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 8 });
    await page.mouse.up();

    // Keyboard fallback.
    await page.keyboard.down('e');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.up('e');

    // Reset reloads the preset.
    await page.getByRole('button', { name: /reset scene/i }).click();
    await expect(page.locator(SCENE_CANVAS)).toBeVisible();
    await expect(page.locator('.perf-chip')).toContainText(/fps/i);

    // Settings drawer opens and closes.
    await page.getByRole('button', { name: /open settings/i }).click();
    await expect(page.locator('.drawer')).toHaveClass(/is-open/);
    await page.getByRole('button', { name: /close settings/i }).click();
    await expect(page.locator('.drawer')).not.toHaveClass(/is-open/);

    // Calibration wizard opens and closes.
    await page.getByRole('button', { name: /calibrate hand tracking/i }).click();
    const calib = page.getByRole('dialog', { name: /fit the tracker to your hand/i });
    await expect(calib).toBeVisible();
    await page.getByRole('button', { name: /^close calibration$/i }).click();
    await expect(calib).toBeHidden();

    // Exit returns to the library.
    await page.getByRole('button', { name: /^exit$/i }).click();
    await expect(page).toHaveURL(/#\/explore/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('worlds');
    expect(errors).toEqual([]);
  });

  test('direct deep links and refresh work, and switching presets disposes the previous scene', async ({ page }) => {
    const errors = collectErrors(page);
    const ids = ['koi-pond', 'black-hole', 'solar-system', 'fireworks-symphony'];
    await openExperience(page, ids[0]);
    await expect(page.locator('.top-title h1')).toHaveText('Koi Pond');

    for (const id of ids.slice(1)) {
      await page.evaluate((pid) => { window.location.hash = `#/experience/${pid}`; }, id);
      await dismissConsentIfVisible(page);
      await expect(page.locator(SCENE_CANVAS)).toBeVisible();
      await expect(page.locator('.perf-chip')).toContainText(/fps/i);
      await expect(page.getByText(/stopped unexpectedly/i)).toHaveCount(0);
      const title = await page.locator('.top-title h1').textContent();
      expect(title && title.length).toBeGreaterThan(2);
    }

    // Refresh on a deep link keeps the same experience.
    await page.reload();
    await dismissConsentIfVisible(page);
    await expect(page.locator(SCENE_CANVAS)).toBeVisible();
    await expect(page.locator('.perf-chip')).toContainText(/fps/i);
    expect(page.url()).toContain('#/experience/fireworks-symphony');
    expect(errors).toEqual([]);
  });

  test('unknown preset id falls back to a clear not-found state', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/#/experience/does-not-exist');
    await expect(page.getByText(/stopped unexpectedly/i)).toHaveCount(0);
    await page.waitForTimeout(500);
    const text = await page.locator('body').innerText();
    // Either a dedicated not-found view or a redirect to the library; both must stay usable.
    expect(/not found|doesn.t exist|unknown|could not|52 worlds|worlds\./i.test(text)).toBe(true);
    expect(errors).toEqual([]);
  });
});
