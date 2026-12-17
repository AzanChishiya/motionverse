import { expect, test } from '@playwright/test';
import { collectErrors, SCENE_CANVAS } from './helpers';

/**
 * These tests run in the `chromium-camera` project with Chromium's built-in fake camera device
 * (a moving test pattern, not a real camera and not real hands). They exercise the REAL
 * MediaPipe WASM runtime, the REAL hand_landmarker.task model, delegation, the inference loop
 * and camera lifecycle. They are NOT real-hand or real-camera validation.
 */

async function installGumCounter(page: import('@playwright/test').Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as { __gumCalls: number }).__gumCalls = 0;
    const md = navigator.mediaDevices;
    if (md) {
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = (c: MediaStreamConstraints) => {
        (window as unknown as { __gumCalls: number }).__gumCalls++;
        return orig(c);
      };
    }
  });
}

test.describe('real MediaPipe pipeline with a synthetic (fake) camera stream', () => {
  test.setTimeout(180_000);

  test('playground: loads WASM + model, runs inference, reports delegate and stops tracks', async ({ page }) => {
    const errors = collectErrors(page);
    await installGumCounter(page);
    await page.goto('/#/playground');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('See what the tracker');

    // Camera is never requested before the explicit action.
    expect(await page.evaluate(() => (window as unknown as { __gumCalls: number }).__gumCalls)).toBe(0);
    await page.getByRole('button', { name: /enable camera & start tracking/i }).click();
    await expect(page.getByRole('button', { name: /turn camera off/i })).toBeVisible({ timeout: 10_000 });

    // Model + WASM load: wait for the live running state.
    await expect(page.locator('.pg-status')).toContainText(/tracker ready — show a hand|tracking \d+ hand/i, { timeout: 120_000 });
    expect(await page.evaluate(() => (window as unknown as { __gumCalls: number }).__gumCalls)).toBe(1);

    // The delegate badge reports which MediaPipe delegate actually initialized.
    const delegateBadge = page.locator('.pg-badge.tr');
    await expect(delegateBadge).toContainText(/MediaPipe · (GPU|CPU) delegate/i);
    const delegateText = (await delegateBadge.textContent()) ?? '';

    // The video element is playing the fake stream.
    const video = await page.locator('.pg-video-host video').evaluate((el) => {
      const v = el as HTMLVideoElement;
      return { w: v.videoWidth, h: v.videoHeight, rs: v.readyState, paused: v.paused, hasStream: !!v.srcObject };
    });
    expect(video.hasStream).toBe(true);
    expect(video.w).toBeGreaterThan(0);
    expect(video.h).toBeGreaterThan(0);
    expect(video.rs).toBeGreaterThanOrEqual(2);

    // Real inference loop: latency and detection rate are measured values, not placeholders.
    await expect.poll(async () => (await page.locator('dt:text("Inference latency") + dd').textContent()) ?? '', { timeout: 30_000 }).toMatch(/\d+(\.\d+)? ms/);
    const latency = await page.locator('dt:text("Inference latency") + dd').textContent();
    const rate = (await page.locator('dt:text("Detection rate") + dd').textContent()) ?? '';
    const latencyMs = Number((latency ?? '').replace(/[^0-9.]/g, ''));
    expect(latencyMs).toBeGreaterThan(0);
    expect(rate).toMatch(/\d+ \/s/);

    // The fake test pattern contains no hands, so no landmarks are fabricated.
    await expect(page.locator('dt:text("Hands tracked") + dd')).toHaveText('0');

    // Grab the live track, then stop through the UI: the track must end.
    await page.evaluate(() => {
      const v = document.querySelector('.pg-video-host video') as HTMLVideoElement;
      (window as unknown as { __track: MediaStreamTrack }).__track = v.srcObject!.getTracks()[0];
    });
    expect(await page.evaluate(() => (window as unknown as { __track: MediaStreamTrack }).__track.readyState)).toBe('live');
    await page.getByRole('button', { name: /turn camera off/i }).click();
    await expect(page.locator('.pg-status')).toContainText(/camera off/i);
    expect(await page.evaluate(() => (window as unknown as { __track: MediaStreamTrack }).__track.readyState)).toBe('ended');

    // A second start re-initializes cleanly.
    await page.getByRole('button', { name: /enable camera & start tracking/i }).click();
    await expect(page.locator('.pg-status')).toContainText(/tracker ready — show a hand|tracking \d+ hand/i, { timeout: 120_000 });
    expect(await page.evaluate(() => (window as unknown as { __gumCalls: number }).__gumCalls)).toBe(2);

    console.log(`[camera-e2e] MediaPipe delegate: ${delegateText.replace(/\s+/g, ' ').trim()} | latency ${latency} | rate ${rate}`);
    expect(errors).toEqual([]);
  });

  test('viewer: camera on/off and exit stop every media track', async ({ page }) => {
    const errors = collectErrors(page);
    await installGumCounter(page);
    await page.goto('/#/experience/koi-pond');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: /enable camera & track hands/i }).click();

    const pip = page.getByRole('region', { name: /camera preview and tracking status/i });
    await expect(pip).toBeVisible();
    await expect(pip.locator('.pip-status')).toContainText(/tracker ready — show a hand|tracking \d+ hand/i, { timeout: 120_000 });
    await expect(page.locator(SCENE_CANVAS)).toBeVisible();
    await expect(pip.locator('.pip-video-host video')).toHaveCount(1, { timeout: 15_000 });

    await page.evaluate(() => {
      const v = document.querySelector('.pip-video-host video') as HTMLVideoElement;
      (window as unknown as { __track1: MediaStreamTrack }).__track1 = v.srcObject!.getTracks()[0];
    });
    expect(await page.evaluate(() => (window as unknown as { __track1: MediaStreamTrack }).__track1.readyState)).toBe('live');

    // Camera off inside the PiP ends the track; the scene keeps running with touch controls.
    await pip.getByRole('button', { name: /turn camera off/i }).click();
    await expect(pip.locator('.pip-status')).toContainText(/camera off/i);
    expect(await page.evaluate(() => (window as unknown as { __track1: MediaStreamTrack }).__track1.readyState)).toBe('ended');
    await expect(page.locator('.perf-chip')).toContainText(/fps/i);

    // Turn it on again, then exit the viewer: track must end and the model must be released.
    await pip.getByRole('button', { name: /turn camera on/i }).click();
    await expect(pip.locator('.pip-status')).toContainText(/tracker ready — show a hand|tracking \d+ hand/i, { timeout: 120_000 });
    await expect(pip.locator('.pip-video-host video')).toHaveCount(1, { timeout: 15_000 });
    await page.evaluate(() => {
      const v = document.querySelector('.pip-video-host video') as HTMLVideoElement;
      (window as unknown as { __track2: MediaStreamTrack }).__track2 = v.srcObject!.getTracks()[0];
    });
    await page.getByRole('button', { name: /^exit$/i }).click();
    await expect(page).toHaveURL(/#\/explore/);
    expect(await page.evaluate(() => (window as unknown as { __track2: MediaStreamTrack }).__track2.readyState)).toBe('ended');
    expect(await page.evaluate(() => document.querySelectorAll('video').length)).toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe('simulated permission denial (API-level rejection)', () => {
  test('shows a clear denial message and keeps touch controls working', async ({ page }) => {
    const errors = collectErrors(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')),
        },
      });
    });
    await page.goto('/#/experience/galaxy-creator');
    await page.getByRole('button', { name: /enable camera & track hands/i }).click();

    const pip = page.getByRole('region', { name: /camera preview and tracking status/i });
    await expect(pip.locator('.pip-status')).toContainText(/camera permission denied/i, { timeout: 10_000 });
    await expect(pip.getByRole('alert')).toContainText(/camera permission was denied/i);
    await expect(pip.getByRole('button', { name: /try again/i })).toBeVisible();

    await pip.getByRole('button', { name: /use touch controls/i }).click();
    await expect(pip).toBeHidden();
    const show = page.getByRole('button', { name: /show camera/i });
    await expect(show).toBeVisible();
    await expect(page.locator(SCENE_CANVAS)).toBeVisible();
    await expect(page.locator('.perf-chip')).toContainText(/fps/i);
    expect(errors).toEqual([]);
  });
});
