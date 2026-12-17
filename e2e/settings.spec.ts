import { expect, test } from '@playwright/test';
import { collectErrors } from './helpers';

const STORAGE_KEY = 'motionverse-settings-v1';

test.describe('settings persistence', () => {
  test('preferences are stored in localStorage and survive a reload', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/#/settings');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Make it fit');

    // Tracking quality → High
    const tracking = page.getByRole('group', { name: 'Tracking quality' });
    await tracking.getByRole('button', { name: 'High' }).click();
    await expect(tracking.getByRole('button', { name: 'High' })).toHaveAttribute('aria-pressed', 'true');

    // Graphics quality → Medium
    const graphics = page.getByRole('group', { name: 'Graphics quality' });
    await graphics.getByRole('button', { name: 'Medium' }).click();

    // Switch controls
    await page.getByRole('switch', { name: 'Reduced motion' }).click();
    await page.getByRole('switch', { name: 'Sound enabled' }).click();
    await expect(page.getByRole('switch', { name: 'Sound enabled' })).toHaveAttribute('aria-checked', 'true');

    // Sliders
    const slider = page.getByRole('slider', { name: /gesture sensitivity/i });
    await slider.fill('1.5');
    await expect(slider).toHaveValue('1.5');

    // Stored under the documented key.
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
    expect(stored).toBeTruthy();
    const state = stored.state ?? stored;
    expect(state.trackingQuality).toBe('high');
    expect(state.graphics).toBe('medium');
    expect(state.reducedMotion).toBe(true);
    expect(state.soundEnabled).toBe(true);
    expect(state.calibration.sensitivity).toBeCloseTo(1.5, 5);

    // Reload: everything is restored from storage.
    await page.reload();
    await expect(page.getByRole('group', { name: 'Tracking quality' }).getByRole('button', { name: 'High' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('group', { name: 'Graphics quality' }).getByRole('button', { name: 'Medium' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('switch', { name: 'Reduced motion' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('switch', { name: 'Sound enabled' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('slider', { name: /gesture sensitivity/i })).toHaveValue('1.5');

    // Restore defaults puts everything back.
    await page.getByRole('button', { name: /restore default settings/i }).click();
    await expect(page.getByRole('group', { name: 'Tracking quality' }).getByRole('button', { name: 'Balanced' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('switch', { name: 'Sound enabled' })).toHaveAttribute('aria-checked', 'false');
    expect(errors).toEqual([]);
  });

  test('in-viewer settings drawer changes apply to the running experience', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/#/experience/galaxy-creator');
    await page.getByRole('button', { name: /continue with touch & mouse/i }).click();
    await expect(page.locator('canvas[aria-label*="interactive 3D scene"]')).toBeVisible();
    await page.getByRole('button', { name: /open settings/i }).click();
    const drawer = page.locator('.drawer');
    await expect(drawer).toHaveClass(/is-open/);
    await drawer.getByRole('switch', { name: 'Sound enabled' }).click();
    await expect(drawer.getByRole('switch', { name: 'Sound enabled' })).toHaveAttribute('aria-checked', 'true');
    // Graphics change reloads the current preset in place.
    await drawer.getByRole('group', { name: 'Graphics quality' }).getByRole('button', { name: 'Low' }).click();
    await page.waitForTimeout(600);
    await expect(page.locator('canvas[aria-label*="interactive 3D scene"]')).toBeVisible();
    await expect(page.locator('.perf-chip')).toContainText(/low/i);
    expect(errors).toEqual([]);
  });
});
