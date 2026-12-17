import type { GestureName, Handedness } from '../types';
import { clamp, clamp01 } from '../landmarks/normalize';

export interface CalibrationProfile {
  /** Multiplier applied to hand movement around the centre. */
  sensitivity: number;
  /** Observed horizontal and vertical movement range (half-width, design units). */
  rangeX: number;
  rangeY: number;
  /** Minimum confidence for gesture activation. */
  minConfidence: number;
  /** How long a gesture must persist before it becomes active. */
  minDurationMs: number;
  /** Pinch activation threshold (thumb-index distance / palm size). */
  pinchThreshold: number;
  /** Hand speed (design units / s) above which swipes activate. */
  motionThreshold: number;
  dominantHand: 'auto' | Handedness;
}

export const DEFAULT_CALIBRATION: CalibrationProfile = {
  sensitivity: 1.0,
  rangeX: 0.75,
  rangeY: 0.75,
  minConfidence: 0.45,
  minDurationMs: 150,
  pinchThreshold: 0.32,
  motionThreshold: 0.55,
  dominantHand: 'auto',
};

export interface CalibrationSample {
  x: number;
  y: number;
  pinchRatio?: number;
  speed?: number;
  gesture?: GestureName;
  handedness?: Handedness;
}

/** Collects live samples during the calibration wizard and derives a profile. */
export class CalibrationSession {
  private minX = Infinity;
  private maxX = -Infinity;
  private minY = Infinity;
  private maxY = -Infinity;
  private minPinch = Infinity;
  private maxSpeed = 0;
  private leftSamples = 0;
  private rightSamples = 0;
  private samples = 0;

  reset(): void {
    this.minX = Infinity; this.maxX = -Infinity;
    this.minY = Infinity; this.maxY = -Infinity;
    this.minPinch = Infinity; this.maxSpeed = 0;
    this.leftSamples = 0; this.rightSamples = 0; this.samples = 0;
  }

  record(s: CalibrationSample): void {
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) return;
    this.samples++;
    this.minX = Math.min(this.minX, s.x); this.maxX = Math.max(this.maxX, s.x);
    this.minY = Math.min(this.minY, s.y); this.maxY = Math.max(this.maxY, s.y);
    if (typeof s.pinchRatio === 'number') this.minPinch = Math.min(this.minPinch, s.pinchRatio);
    if (typeof s.speed === 'number') this.maxSpeed = Math.max(this.maxSpeed, s.speed);
    if (s.handedness === 'Left') this.leftSamples++;
    if (s.handedness === 'Right') this.rightSamples++;
  }

  get count(): number { return this.samples; }

  /** Build a profile from the collected samples; falls back to defaults when data is missing. */
  finish(base: CalibrationProfile = DEFAULT_CALIBRATION): CalibrationProfile {
    const out: CalibrationProfile = { ...base };
    if (Number.isFinite(this.minX) && Number.isFinite(this.maxX)) {
      const halfX = Math.max(0.35, Math.min(1, Math.max(Math.abs(this.minX), Math.abs(this.maxX))));
      const halfY = Math.max(0.35, Math.min(1, Math.max(Math.abs(this.minY), Math.abs(this.maxY))));
      out.rangeX = Number(halfX.toFixed(2));
      out.rangeY = Number(halfY.toFixed(2));
    }
    if (Number.isFinite(this.minPinch)) {
      // Activate slightly above the tightest observed pinch so natural presses register reliably.
      out.pinchThreshold = Number(clamp(this.minPinch + 0.06, 0.2, 0.42).toFixed(2));
    }
    if (this.maxSpeed > 0.1) {
      out.motionThreshold = Number(clamp(this.maxSpeed * 0.45, 0.3, 1.4).toFixed(2));
    }
    if (this.rightSamples > 0 && this.rightSamples >= this.leftSamples * 1.5) out.dominantHand = 'Right';
    else if (this.leftSamples > 0 && this.leftSamples >= this.rightSamples * 1.5) out.dominantHand = 'Left';
    return out;
  }
}

/** Normalize movement into full design range using the calibration profile. */
export function applyCalibration(x: number, y: number, profile: CalibrationProfile): { x: number; y: number } {
  const gainX = profile.sensitivity / Math.max(0.35, profile.rangeX);
  const gainY = profile.sensitivity / Math.max(0.35, profile.rangeY);
  return {
    x: clamp(x * gainX * 0.85, -1, 1),
    y: clamp(y * gainY * 0.85, -1, 1),
  };
}

export function normalizeCalibration(input: Partial<CalibrationProfile>): CalibrationProfile {
  const merged = { ...DEFAULT_CALIBRATION, ...input };
  return {
    sensitivity: Number(clamp(merged.sensitivity, 0.4, 2).toFixed(2)),
    rangeX: Number(clamp(merged.rangeX, 0.35, 1).toFixed(2)),
    rangeY: Number(clamp(merged.rangeY, 0.35, 1).toFixed(2)),
    minConfidence: Number(clamp01(merged.minConfidence).toFixed(2)),
    minDurationMs: Math.round(clamp(merged.minDurationMs, 60, 700)),
    pinchThreshold: Number(clamp(merged.pinchThreshold, 0.15, 0.5).toFixed(2)),
    motionThreshold: Number(clamp(merged.motionThreshold, 0.2, 2).toFixed(2)),
    dominantHand: merged.dominantHand === 'Left' || merged.dominantHand === 'Right' ? merged.dominantHand : 'auto',
  };
}
