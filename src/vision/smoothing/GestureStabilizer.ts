import type { GestureName } from '../types';

export interface StabilizerOptions {
  /** A new non-none gesture must persist this long before it becomes active. */
  minDurationMs?: number;
  /** Grace period before releasing to none avoids flicker at gesture boundaries. */
  releaseGraceMs?: number;
  /** Detections below this confidence are treated as none. */
  confidenceThreshold?: number;
}

/**
 * Debounces gesture classification: hysteresis + minimum dwell time.
 * Prevents rapid switching between gestures from noise or transition frames.
 */
export class GestureStabilizer {
  private candidate: GestureName = 'none';
  private candidateSince = -Infinity;
  private current: GestureName = 'none';
  private currentSince = -Infinity;
  private minDurationMs: number;
  private releaseGraceMs: number;
  private confidenceThreshold: number;

  constructor(opts: StabilizerOptions = {}) {
    this.minDurationMs = opts.minDurationMs ?? 150;
    this.releaseGraceMs = opts.releaseGraceMs ?? 80;
    this.confidenceThreshold = opts.confidenceThreshold ?? 0.45;
  }

  get value(): GestureName { return this.current; }
  get since(): number { return this.currentSince; }

  configure(opts: StabilizerOptions): void {
    if (opts.minDurationMs !== undefined) this.minDurationMs = Math.max(0, opts.minDurationMs);
    if (opts.releaseGraceMs !== undefined) this.releaseGraceMs = Math.max(0, opts.releaseGraceMs);
    if (opts.confidenceThreshold !== undefined) this.confidenceThreshold = Math.max(0, opts.confidenceThreshold);
  }

  reset(nowMs = 0): void {
    this.candidate = 'none';
    this.current = 'none';
    this.candidateSince = nowMs;
    this.currentSince = nowMs;
  }

  update(gesture: GestureName, confidence: number, nowMs: number): GestureName {
    const g: GestureName = gesture !== 'none' && confidence < this.confidenceThreshold ? 'none' : gesture;
    if (g !== this.candidate) {
      this.candidate = g;
      this.candidateSince = nowMs;
    }
    if (this.candidate === this.current) return this.current;

    if (this.candidate === 'none') {
      const grace = Math.min(this.releaseGraceMs, this.minDurationMs);
      if (nowMs - this.candidateSince >= grace) {
        this.current = 'none';
        this.currentSince = nowMs;
      }
      return this.current;
    }

    if (nowMs - this.candidateSince >= this.minDurationMs) {
      this.current = this.candidate;
      this.currentSince = nowMs;
    }
    return this.current;
  }
}
