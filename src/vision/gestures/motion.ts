import type { GestureName } from '../types';

export type MotionGesture = 'none' | 'move_left' | 'move_right' | 'move_up' | 'move_down' | 'circular';

export interface MotionConfig {
  windowMs?: number;
  speedThreshold?: number;
  minRadius?: number;
  circularAngle?: number;
  minSamples?: number;
}

export interface MotionReading {
  vx: number;
  vy: number;
  speed: number;
  motion: MotionGesture;
  /** Absolute total rotation in radians within the window (for circular motion). */
  circularity: number;
  /** Signed total rotation in radians. */
  angle: number;
}

const DEFAULTS: Required<MotionConfig> = {
  // 420 ms keeps enough samples for a full circle at 15 fps (mobile low tier) while staying responsive.
  windowMs: 420,
  speedThreshold: 0.55,
  minRadius: 0.055,
  circularAngle: 2.4,
  minSamples: 5,
};

/** Sliding-window trajectory analysis: velocity, swipe direction and circular movement. */
export class MotionAnalyzer {
  private samples: Array<{ t: number; x: number; y: number }> = [];
  private cfg: Required<MotionConfig>;

  constructor(config: MotionConfig = {}) {
    this.cfg = { ...DEFAULTS, ...config };
  }

  configure(partial: MotionConfig): void {
    this.cfg = { ...this.cfg, ...partial };
  }

  reset(): void {
    this.samples = [];
  }

  push(x: number, y: number, tMs: number): MotionReading {
    this.samples.push({ t: tMs, x, y });
    while (this.samples.length > 0 && tMs - this.samples[0].t > this.cfg.windowMs) this.samples.shift();
    const n = this.samples.length;
    if (n < 3) return { vx: 0, vy: 0, speed: 0, motion: 'none', circularity: 0, angle: 0 };

    const first = this.samples[0];
    const last = this.samples[n - 1];
    const dt = Math.max(0.016, (last.t - first.t) / 1000);
    const vx = (last.x - first.x) / dt;
    const vy = (last.y - first.y) / dt;
    const speed = Math.hypot(vx, vy);

    // Rotation around the window centroid: a good circular-motion proxy.
    let cx = 0, cy = 0;
    for (const s of this.samples) { cx += s.x; cy += s.y; }
    cx /= n; cy /= n;
    let angleSum = 0;
    let minR = Infinity;
    let prevAngle = 0;
    for (let i = 0; i < n; i++) {
      const dx = this.samples[i].x - cx;
      const dy = this.samples[i].y - cy;
      const r = Math.hypot(dx, dy);
      if (r < minR) minR = r;
      const a = Math.atan2(dy, dx);
      if (i > 0) {
        let d = a - prevAngle;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        angleSum += d;
      }
      prevAngle = a;
    }

    let motion: MotionGesture = 'none';
    if (n >= this.cfg.minSamples && minR > this.cfg.minRadius && Math.abs(angleSum) > this.cfg.circularAngle) {
      motion = 'circular';
    } else if (speed > this.cfg.speedThreshold) {
      // Require a clear dominant axis so diagonal drift does not flap between a horizontal and vertical swipe.
      const ax = Math.abs(vx);
      const ay = Math.abs(vy);
      if (ax > ay * 1.15) motion = vx > 0 ? 'move_right' : 'move_left';
      else if (ay > ax * 1.15) motion = vy > 0 ? 'move_up' : 'move_down';
    }

    return { vx, vy, speed, motion, circularity: Math.abs(angleSum), angle: angleSum };
  }
}

export function motionToGesture(motion: MotionGesture): GestureName {
  return motion === 'none' ? 'none' : motion;
}
