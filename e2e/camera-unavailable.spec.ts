import { expect, test } from '@playwright/test';
import { collectErrors, SCENE_CANVAS } from './helpers';

/**
 * Runs in the default `chromium` project without any camera device. Headless Chromium rejects
 * getUserMedia (no camera found / permission unavailable), which exercises the real error path.
 */
test.describe('camera unavailable', () => {
  test('viewer reports the camera error, keeps the scene running and lets the user hide the preview', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/#/experience/galaxy-creator');
    await page.getByRole('button', { name: /enable camera & track hands/i }).click();

    const pip = page.getByRole('region', { name: /camera preview and tracking status/i });
    await expect(pip.locator('.pip-status')).toContainText(/no camera found|camera permission denied|camera unavailable/i, { timeout: 15_000 });
    await expect(pip.getByRole('alert')).toBeVisible();
    await expect(pip.getByRole('button', { name: /try again/i })).toBeVisible();

    // Scene is still alive with touch controls.
    await expect(page.locator(SCENE_CANVAS)).toBeVisible();
    await expect(page.locator('.perf-chip')).toContainText(/fps/i);

    await pip.getByRole('button', { name: /use touch controls/i }).click();
    await expect(pip).toBeHidden();
    await expect(page.getByRole('button', { name: /show camera/i })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('playground reports the error and offers a retry', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/#/playground');
    await page.getByRole('button', { name: /enable camera & start tracking/i }).click();
    await expect(page.locator('.pg-status')).toContainText(/no camera found|camera permission denied|camera unavailable/i, { timeout: 15_000 });
    await expect(page.getByRole('region', { name: /live camera with hand skeleton/i })).toContainText(/found|denied|unavailable/i);
    await expect(page.getByRole('button', { name: /try again/i })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
