export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';

export interface QualityProfile {
  tier: QualityTier;
  /** Renderer pixel ratio cap (device pixel ratio multiplied by resolution scale). */
  pixelRatio: number;
  /** Multiplier applied to particle counts and instance counts. */
  particleScale: number;
  shadows: boolean;
  bloom: boolean;
  bloomStrength: number;
  antialias: boolean;
  reducedMotion: boolean;
  performanceMode: boolean;
}

export interface QualityOptions {
  particleDensity?: number;
  performanceMode?: boolean;
  reducedMotion?: boolean;
  devicePixelRatio?: number;
}

const TIER_ORDER: QualityTier[] = ['low', 'medium', 'high', 'ultra'];

const BASE: Record<QualityTier, { pixelRatio: number; particleScale: number; shadows: boolean; bloom: boolean; bloomStrength: number; antialias: boolean }> = {
  low: { pixelRatio: 1, particleScale: 0.4, shadows: false, bloom: false, bloomStrength: 0, antialias: false },
  medium: { pixelRatio: 1.25, particleScale: 0.7, shadows: false, bloom: false, bloomStrength: 0, antialias: true },
  high: { pixelRatio: 2, particleScale: 1, shadows: true, bloom: true, bloomStrength: 62, antialias: true },
  ultra: { pixelRatio: 2, particleScale: 1.35, shadows: true, bloom: true, bloomStrength: 78, antialias: true },
};

export function profileForTier(tier: QualityTier, opts: QualityOptions = {}): QualityProfile {
  const base = BASE[tier];
  const dpr = opts.devicePixelRatio ?? (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const density = Math.min(1.6, Math.max(0.4, opts.particleDensity ?? 1));
  const perf = Boolean(opts.performanceMode);
  let bloom = base.bloom && !perf;
  let pixelRatio = Math.min(dpr, base.pixelRatio);
  let particleScale = base.particleScale * density;
  if (perf) {
    pixelRatio = Math.min(pixelRatio, 1);
    particleScale *= 0.55;
  }
  return {
    tier,
    pixelRatio: Math.max(0.6, Number(pixelRatio.toFixed(2))),
    particleScale: Number(particleScale.toFixed(2)),
    shadows: base.shadows && !perf && tier !== 'low' && tier !== 'medium',
    bloom,
    bloomStrength: bloom ? base.bloomStrength / 100 : 0,
    antialias: base.antialias,
    reducedMotion: Boolean(opts.reducedMotion),
    performanceMode: perf,
  };
}

export function nextLowerTier(tier: QualityTier): QualityTier | null {
  const i = TIER_ORDER.indexOf(tier);
  return i > 0 ? TIER_ORDER[i - 1] : null;
}

export interface DeviceEnvironment {
  hardwareConcurrency: number;
  deviceMemory?: number;
  mobile: boolean;
  touch: boolean;
  reducedMotion: boolean;
  prefersHighContrast?: boolean;
}

export function readDeviceEnvironment(): DeviceEnvironment {
  if (typeof navigator === 'undefined') {
    return { hardwareConcurrency: 4, mobile: false, touch: false, reducedMotion: false };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const ua = nav.userAgent || '';
  const mobile = /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(ua) || (nav.maxTouchPoints > 1 && /Macintosh/.test(ua));
  const touch = mobile || (nav.maxTouchPoints ?? 0) > 0;
  const reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
  return { hardwareConcurrency: nav.hardwareConcurrency || 4, deviceMemory: nav.deviceMemory, mobile, touch, reducedMotion };
}

/** Pick a sensible starting tier. Deliberately conservative on phones. */
export function detectDeviceTier(env: DeviceEnvironment = readDeviceEnvironment()): QualityTier {
  const cores = env.hardwareConcurrency || 4;
  const mem = env.deviceMemory ?? 0;
  if (env.mobile) {
    if (cores >= 8 && mem >= 8) return 'medium';
    return 'low';
  }
  let tier: QualityTier = cores >= 12 ? 'high' : cores >= 6 ? 'medium' : 'low';
  if (mem > 0 && mem < 4 && tier !== 'low') tier = nextLowerTier(tier) ?? 'low';
  return tier;
}

export function tiersInOrder(): QualityTier[] {
  return [...TIER_ORDER];
}
