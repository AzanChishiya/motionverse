import type { RawLandmark, Vec3 } from '../types';

/**
 * Convert raw image-normalized landmarks into isotropic stage space:
 * x mirrored (physical right = positive x), y up, aspect corrected, z toward camera.
 * Mirroring always follows physical motion, independent of preview CSS mirroring.
 */
export function toStageLandmarks(landmarks: RawLandmark[], aspect: number, mirror = true): Vec3[] {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return landmarks.map((l) => ({
    x: (mirror ? 0.5 - l.x : l.x - 0.5) * 2 * a,
    y: (0.5 - l.y) * 2,
    z: -l.z * 2,
  }));
}

/** Convert an isotropic stage point into design space (x and y span [-aspect, aspect] / [-1, 1] -> normalized). */
export function stageToDesign(p: Vec3, aspect: number): { x: number; y: number } {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return { x: p.x / a, y: p.y };
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
