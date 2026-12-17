import { expect, test } from '@playwright/test';
import { collectErrors, noHorizontalOverflow, SCENE_CANVAS } from './helpers';

/**
 * Mobile emulation (Chromium, Pixel 7 profile, touch enabled). This is not a physical device;
 * it checks responsive layout, touch input, PiP bounds and orientation changes.
 */
test.describe('mobile layout and touch', () => {
  test('landing and explorer fit the phone viewport without horizontal scroll', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Your hands are');
    const m1 = await noHorizontalOverflow(page);
    expect(m1.scrollWidth).toBeLessThanOrEqual(m1.innerWidth + 1);

    await page.getByRole('link', { name: /explore the library/i }).tap();
    await expect(page).toHaveURL(/#\/explore/);
    await expect(page.locator('.library-grid .card')).toHaveCount(52);
    const m2 = await noHorizontalOverflow(page);
    expect(m2.scrollWidth).toBeLessThanOrEqual(m2.innerWidth + 1);
    expect(errors).toEqual([]);
  });

  test('viewer: touch fallback, drag input, PiP controls and landscape orientation', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/#/experience/koi-pond');
    await page.getByRole('button', { name: /continue with touch & mouse/i }).tap();
    await expect(page.locator(SCENE_CANVAS)).toBeVisible();
    await expect(page.locator('.perf-chip')).toContainText(/fps/i);

    const vp = page.viewportSize();
    if (!vp) throw new Error('no viewport');
    const pip = page.getByRole('region', { name: /camera preview and tracking status/i });
    await expect(pip).toBeVisible();
    const box = await pip.boundingBox();
    if (!box) throw new Error('PiP has no box');
    // Camera preview sits fully inside the viewport and in the lower-right area by default.
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 1);
    expect(box.x + box.width / 2).toBeGreaterThan(vp.width / 2);
    expect(box.y + box.height / 2).toBeGreaterThan(vp.height / 2);

    // Swipe on the scene through real CDP touch events.
    const client = await page.context().newCDPSession(page);
    const cx = Math.round(vp.width * 0.4), cy = Math.round(vp.height * 0.45);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
    for (let i = 1; i <= 6; i++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + i * 12, y: cy + i * 4, id: 1 }] });
      await page.waitForTimeout(16);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(150);
    await expect(page.getByText(/stopped unexpectedly/i)).toHaveCount(0);

    // PiP: minimize, maximize, hide and show.
    await pip.getByRole('button', { name: /minimize camera preview/i }).tap();
    await expect(pip.locator('.pip-body')).toHaveCount(0);
    await pip.getByRole('button', { name: /maximize camera preview/i }).tap();
    await expect(pip.locator('.pip-body')).toHaveCount(1);
    await pip.getByRole('button', { name: /hide camera preview/i }).tap();
    await expect(pip).toBeHidden();
    await page.getByRole('button', { name: /show camera/i }).tap();
    await expect(pip).toBeVisible();

    // Landscape orientation: canvas resizes and PiP stays inside the viewport.
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await page.waitForTimeout(400);
    const lbox = await pip.boundingBox();
    if (!lbox) throw new Error('PiP missing in landscape');
    expect(lbox.x).toBeGreaterThanOrEqual(0);
    expect(lbox.y).toBeGreaterThanOrEqual(0);
    expect(lbox.x + lbox.width).toBeLessThanOrEqual(vp.height + 1);
    expect(lbox.y + lbox.height).toBeLessThanOrEqual(vp.width + 1);
    const canvasBox = await page.locator(SCENE_CANVAS).boundingBox();
    if (canvasBox) {
      expect(canvasBox.width).toBeGreaterThanOrEqual(vp.height - 2);
      expect(canvasBox.height).toBeGreaterThanOrEqual(vp.width - 2);
    }
    await expect(page.locator('.perf-chip')).toContainText(/fps/i);
    expect(errors).toEqual([]);
  });

  test('playground and calibration fit on a phone', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/#/playground');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('See what the tracker');
    const m = await noHorizontalOverflow(page);
    expect(m.scrollWidth).toBeLessThanOrEqual(m.innerWidth + 1);

    await page.getByRole('button', { name: /^calibration$/i }).tap();
    const wizard = page.getByRole('dialog', { name: /fit the tracker to your hand/i });
    await expect(wizard).toBeVisible();
    const wbox = await wizard.boundingBox();
    if (wbox) {
      expect(wbox.x).toBeGreaterThanOrEqual(-1);
      expect(wbox.x + wbox.width).toBeLessThanOrEqual((page.viewportSize()?.width ?? 0) + 1);
    }
    await page.getByRole('button', { name: /^close calibration$/i }).tap();
    await expect(wizard).toBeHidden();
    expect(errors).toEqual([]);
  });
});
