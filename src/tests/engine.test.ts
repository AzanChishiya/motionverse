import { beforeEach, describe, expect, it } from 'vitest';
import { profileForTier, detectDeviceTier, nextLowerTier, tiersInOrder, type DeviceEnvironment } from '../engine/performance/quality';
import { RuntimePerformanceMonitor } from '../engine/performance/PerformanceMonitor';
import {
  PRESETS, CATEGORIES, getPreset, presetsByCategory, featuredPresets, searchPresets, countByCategory, loadPreset,
} from '../presets/registry';
import { DEFAULT_SETTINGS, useStore } from '../state/store';
import { DEFAULT_CALIBRATION } from '../vision/calibration/calibration';
import { parseHash, hrefFor } from '../app/router';

describe('quality profiles', () => {
  it('exposes four tiers in order', () => {
    expect(tiersInOrder()).toEqual(['low', 'medium', 'high', 'ultra']);
    expect(nextLowerTier('high')).toBe('medium');
    expect(nextLowerTier('low')).toBeNull();
  });

  it('builds tier profiles with bloom only on high tiers', () => {
    const low = profileForTier('low', { devicePixelRatio: 3 });
    expect(low.pixelRatio).toBe(1);
    expect(low.bloom).toBe(false);
    expect(low.shadows).toBe(false);
    expect(low.particleScale).toBeCloseTo(0.4, 2);

    const high = profileForTier('high', { devicePixelRatio: 3 });
    expect(high.pixelRatio).toBe(2);
    expect(high.bloom).toBe(true);
    expect(high.shadows).toBe(true);
    expect(high.bloomStrength).toBeGreaterThan(0);

    const ultra = profileForTier('ultra', { devicePixelRatio: 1, particleDensity: 1.2 });
    expect(ultra.particleScale).toBeCloseTo(1.35 * 1.2, 2);
  });

  it('performance mode caps resolution and disables bloom', () => {
    const p = profileForTier('high', { devicePixelRatio: 2, performanceMode: true });
    expect(p.pixelRatio).toBe(1);
    expect(p.bloom).toBe(false);
    expect(p.shadows).toBe(false);
    expect(p.particleScale).toBeCloseTo(0.55, 2);
  });

  it('clamps particle density and carries reduced motion', () => {
    expect(profileForTier('medium', { particleDensity: 99 }).particleScale).toBeCloseTo(0.7 * 1.6, 2);
    expect(profileForTier('medium', { particleDensity: 0.01 }).particleScale).toBeCloseTo(0.7 * 0.4, 2);
    expect(profileForTier('medium', { reducedMotion: true }).reducedMotion).toBe(true);
  });

  it('picks conservative tiers from device hints', () => {
    const env = (over: Partial<DeviceEnvironment>): DeviceEnvironment => ({
      hardwareConcurrency: 8, deviceMemory: 8, mobile: false, touch: false, reducedMotion: false, ...over,
    });
    expect(detectDeviceTier(env({ mobile: true, hardwareConcurrency: 4, deviceMemory: 2 }))).toBe('low');
    expect(detectDeviceTier(env({ mobile: true, hardwareConcurrency: 8, deviceMemory: 8 }))).toBe('medium');
    expect(detectDeviceTier(env({ hardwareConcurrency: 16, deviceMemory: 16 }))).toBe('high');
    expect(detectDeviceTier(env({ hardwareConcurrency: 4, deviceMemory: 2 }))).toBe('low');
  });
});

describe('performance monitor', () => {
  it('does not downgrade during the warm-up window', () => {
    const monitor = new RuntimePerformanceMonitor({ downgradeFps: 27, lowWindowMs: 500, warmupMs: 3000, cooldownMs: 5000 });
    monitor.reset();
    let now = 0;
    let adapted: string | null = null;
    for (let i = 0; i < 50; i++) {
      now += 50;
      const reading = monitor.sample(45, now, 'high', true);
      if (reading.adaptTo) adapted = reading.adaptTo;
    }
    expect(adapted).toBeNull();
  });

  it('requests the next lower tier once warmed up and never upgrades', () => {
    const monitor = new RuntimePerformanceMonitor({ downgradeFps: 27, lowWindowMs: 2000, warmupMs: 2000, cooldownMs: 5000 });
    monitor.reset();
    let now = 0;
    let adapted: string | null = null;
    for (let i = 0; i < 120 && adapted === null; i++) {
      now += 50;
      const reading = monitor.sample(45, now, 'high', true);
      if (reading.adaptTo) adapted = reading.adaptTo;
    }
    expect(adapted).toBe('medium');
    // With adaptation disabled, nothing is requested
    const m2 = new RuntimePerformanceMonitor({ downgradeFps: 27, lowWindowMs: 1000, warmupMs: 500, cooldownMs: 100 });
    m2.reset();
    let t = 0;
    let any: string | null = null;
    for (let i = 0; i < 80; i++) {
      t += 50;
      const r = m2.sample(50, t, 'high', false);
      if (r.adaptTo) any = r.adaptTo;
    }
    expect(any).toBeNull();
  });

  it('does not downgrade when frame rate is healthy', () => {
    const monitor = new RuntimePerformanceMonitor();
    monitor.reset();
    let now = 0;
    let adapted: string | null = null;
    for (let i = 0; i < 200; i++) {
      now += 16;
      const r = monitor.sample(16, now, 'high', true);
      if (r.adaptTo) adapted = r.adaptTo;
    }
    expect(adapted).toBeNull();
    expect(monitor.fps).toBeGreaterThan(50);
  });
});

describe('preset registry', () => {
  it('contains 52 unique presets across six categories', () => {
    expect(PRESETS).toHaveLength(52);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(52);
    expect(CATEGORIES).toHaveLength(6);
    expect(countByCategory()).toEqual({ nature: 11, cosmic: 10, abstract: 11, magic: 8, creative: 7, seasonal: 5 });
    for (const p of PRESETS) expect(typeof p.load).toBe('function');
  });

  it('gives every preset a unique name, palette, motif and interaction hints', () => {
    expect(new Set(PRESETS.map((p) => p.name)).size).toBe(52);
    expect(new Set(PRESETS.map((p) => p.motif)).size).toBe(52);
    expect(new Set(PRESETS.map((p) => p.palette.join(','))).size).toBe(52);
    for (const p of PRESETS) {
      expect(p.palette).toHaveLength(3);
      for (const c of p.palette) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
      expect(p.gestures.length).toBeGreaterThanOrEqual(4);
      expect(p.description.length).toBeGreaterThan(40);
      expect(p.tagline.length).toBeGreaterThan(8);
      expect(p.particles).toBeGreaterThanOrEqual(0);
    }
  });

  it('filters by category, featured flag and search terms', () => {
    expect(presetsByCategory('magic')).toHaveLength(8);
    expect(presetsByCategory('all')).toHaveLength(52);
    expect(featuredPresets().length).toBeGreaterThanOrEqual(6);
    expect(searchPresets('wormhole').map((p) => p.id)).toEqual(['wormhole']);
    expect(searchPresets('fireworks').some((p) => p.id === 'fireworks-symphony')).toBe(true);
    expect(searchPresets('water', 'nature').every((p) => p.category === 'nature')).toBe(true);
    expect(searchPresets('zzzz-nothing')).toHaveLength(0);
    expect(getPreset('koi-pond')?.name).toBe('Koi Pond');
    expect(getPreset('nope')).toBeUndefined();
  });

  it('loads a preset module on demand and rejects unknown ids', async () => {
    const mod = await loadPreset('koi-pond');
    expect(typeof mod.default).toBe('function');
    await expect(loadPreset('not-a-preset')).rejects.toThrow(/Unknown experience/);
  });
});

describe('settings store', () => {
  beforeEach(() => {
    useStore.setState({ ...DEFAULT_SETTINGS, calibration: DEFAULT_CALIBRATION, favorites: [], recent: [] });
  });

  it('toggles favorites and keeps recent presets unique and capped', () => {
    const s = useStore.getState();
    s.toggleFavorite('koi-pond');
    s.toggleFavorite('galaxy-creator');
    expect(useStore.getState().favorites).toEqual(['galaxy-creator', 'koi-pond']);
    s.toggleFavorite('koi-pond');
    expect(useStore.getState().favorites).toEqual(['galaxy-creator']);
    for (let i = 0; i < 20; i++) s.pushRecent(`p${i}`);
    s.pushRecent('p5');
    const recent = useStore.getState().recent;
    expect(recent[0]).toBe('p5');
    expect(recent.filter((r) => r === 'p5')).toHaveLength(1);
    expect(recent.length).toBeLessThanOrEqual(12);
  });

  it('clamps calibration and settings values', () => {
    const s = useStore.getState();
    s.updateCalibration({ sensitivity: 99, pinchThreshold: 0.01, minDurationMs: 5 });
    const cal = useStore.getState().calibration;
    expect(cal.sensitivity).toBe(2);
    expect(cal.pinchThreshold).toBe(0.15);
    expect(cal.minDurationMs).toBe(60);
    s.setParticleDensity(99);
    expect(useStore.getState().particleDensity).toBe(1.6);
    s.setPreviewScale(0.01);
    expect(useStore.getState().previewScale).toBe(0.14);
    s.setVolume(5);
    expect(useStore.getState().volume).toBe(1);
    s.setCalibration({ ...DEFAULT_CALIBRATION, rangeX: 0.9 });
    expect(useStore.getState().calibrated).toBe(true);
    s.resetCalibration();
    expect(useStore.getState().calibration).toEqual(DEFAULT_CALIBRATION);
    expect(useStore.getState().calibrated).toBe(false);
  });
});

describe('hash router', () => {
  it('parses every route shape', () => {
    expect(parseHash('')).toEqual({ name: 'landing' });
    expect(parseHash('#/')).toEqual({ name: 'landing' });
    expect(parseHash('#/explore')).toEqual({ name: 'explore' });
    expect(parseHash('#/explore?cat=magic')).toEqual({ name: 'explore' });
    expect(parseHash('#/playground')).toEqual({ name: 'playground' });
    expect(parseHash('#/settings')).toEqual({ name: 'settings' });
    expect(parseHash('#/experience/koi-pond')).toEqual({ name: 'experience', id: 'koi-pond' });
    expect(parseHash('#/unknown')).toEqual({ name: 'landing' });
    expect(hrefFor('experience', 'koi-pond')).toBe('#/experience/koi-pond');
    expect(hrefFor('explore')).toBe('#/explore');
  });
});
