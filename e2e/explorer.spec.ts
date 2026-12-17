import { expect, test } from '@playwright/test';
import { collectErrors, PRESET_COUNT, PRESETS_META } from './helpers';

test.describe('experience explorer', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/explore');
    await expect(page.locator('.library-grid .card')).toHaveCount(PRESET_COUNT);
  });

  test('lists all 52 presets with unique links', async ({ page }) => {
    const errors = collectErrors(page);
    const links = await page.locator('.library-grid .card-title a').evaluateAll((els) =>
      els.map((el) => ({ href: el.getAttribute('href'), name: el.textContent?.trim() })),
    );
    expect(links).toHaveLength(PRESET_COUNT);
    expect(new Set(links.map((l) => l.href)).size).toBe(PRESET_COUNT);
    for (const meta of PRESETS_META) {
      expect(links.some((l) => l.href === `#/experience/${meta.id}` && l.name === meta.name)).toBe(true);
    }
    // Category chips show the true distribution: 11 / 10 / 11 / 8 / 7 / 5.
    const chips = await page.locator('[aria-label="Filter by collection"] .chip').allTextContents();
    expect(chips.map((c) => c.replace(/\s+/g, ' ').trim())).toEqual([
      `All ${PRESET_COUNT}`, 'Nature 11', 'Cosmic 10', 'Abstract 11', 'Magic 8', 'Creative 7', 'Seasonal 5',
    ]);
    expect(errors).toEqual([]);
  });

  test('search and category filters narrow the library', async ({ page }) => {
    const errors = collectErrors(page);
    const search = page.getByRole('searchbox', { name: /search experiences/i });
    await search.fill('koi');
    const koiCount = await page.locator('.library-grid .card').count();
    expect(koiCount).toBeGreaterThanOrEqual(1);
    expect(koiCount).toBeLessThan(10);
    await expect(page.locator('.library-grid .card-title', { hasText: /^Koi Pond$/ })).toBeVisible();
    await expect(page.locator('.count-line')).toHaveText(koiCount === 1 ? '1 experience' : `${koiCount} experiences`);

    await search.fill('zzzz-no-such-world');
    await expect(page.locator('.empty-state')).toBeVisible();
    await page.getByRole('button', { name: /clear search/i }).click();
    await expect(page.locator('.library-grid .card')).toHaveCount(PRESET_COUNT);

    await page.getByRole('button', { name: /^Seasonal/ }).click();
    await expect(page.locator('.library-grid .card')).toHaveCount(5);
    await expect(page.locator('.count-line')).toHaveText('5 experiences');

    await page.getByRole('button', { name: /^Cosmic/ }).click();
    await expect(page.locator('.library-grid .card')).toHaveCount(10);

    // Category deep link via query param selects the right filter.
    await page.goto('/#/explore?cat=magic');
    await expect(page.locator('.library-grid .card')).toHaveCount(8);
    expect(errors).toEqual([]);
  });

  test('favorites and recently used persist in localStorage', async ({ page }) => {
    const errors = collectErrors(page);
    const fav = page.getByRole('button', { name: /^Add .* to favorites$/ }).first();
    const label = await fav.getAttribute('aria-label');
    const name = label?.replace(/^Add /, '').replace(/ to favorites$/, '') ?? '';
    await fav.click();
    await page.getByRole('button', { name: /^Favorites/ }).click();
    await expect(page.locator('.library-grid .card')).toHaveCount(1);
    await expect(page.locator('.library-grid .card-title')).toHaveText(name);

    // Reload: favorite survives from localStorage.
    await page.reload();
    await page.getByRole('button', { name: /^Favorites/ }).click();
    await expect(page.locator('.library-grid .card')).toHaveCount(1);

    // Open an experience, return to the explorer: it appears under Recently used.
    await page.goto('/#/experience/koi-pond');
    await page.getByRole('button', { name: /continue with touch & mouse/i }).click();
    await expect(page.locator('canvas[aria-label*="interactive 3D scene"]')).toBeVisible();
    await page.goto('/#/explore');
    await page.getByRole('button', { name: /^Recently used/ }).click();
    await expect(page.locator('.library-grid .card')).toHaveCount(1);
    await expect(page.locator('.library-grid .card-title')).toHaveText('Koi Pond');
    expect(errors).toEqual([]);
  });
});
