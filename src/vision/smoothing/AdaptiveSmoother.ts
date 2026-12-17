export interface Point3 { x: number; y: number; z: number; }

export interface SmootherOptions {
  baseAlpha?: number;
  minAlpha?: number;
  maxAlpha?: number;
  boost?: number;
}

/**
 * Exponential smoothing whose alpha rises with hand speed: steady hands stay calm,
 * fast hands feel immediate (velocity-aware filtering).
 */
export class AdaptiveSmoother {
  private pos: Point3 | null = null;
  private baseAlpha: number;
  private minAlpha: number;
  private maxAlpha: number;
  private boost: number;

  constructor(opts: SmootherOptions = {}) {
    this.baseAlpha = opts.baseAlpha ?? 0.38;
    this.minAlpha = opts.minAlpha ?? 0.14;
    this.maxAlpha = opts.maxAlpha ?? 0.88;
    this.boost = opts.boost ?? 0.32;
  }

  reset(): void {
    this.pos = null;
  }

  get value(): Point3 | null {
    return this.pos ? { ...this.pos } : null;
  }

  update(x: number, y: number, z: number, dt: number): Point3 {
    if (!this.pos) {
      this.pos = { x, y, z };
      return { ...this.pos };
    }
    const dtSafe = Math.min(0.25, Math.max(0.008, dt));
    const moved = Math.hypot(x - this.pos.x, y - this.pos.y, z - this.pos.z);
    const speed = moved / dtSafe;
    let alpha = this.baseAlpha + speed * this.boost;
    // If the detector skipped frames, trust the new value more to avoid lag.
    if (dtSafe > 0.08) alpha = Math.max(alpha, 1 - Math.exp(-dtSafe * 22));
    alpha = Math.min(this.maxAlpha, Math.max(this.minAlpha, alpha));
    this.pos.x += (x - this.pos.x) * alpha;
    this.pos.y += (y - this.pos.y) * alpha;
    this.pos.z += (z - this.pos.z) * alpha;
    return { ...this.pos };
  }
}
