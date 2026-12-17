import { nextLowerTier, type QualityTier } from './quality';

export interface PerfMonitorOptions {
  downgradeFps?: number;
  lowWindowMs?: number;
  warmupMs?: number;
  cooldownMs?: number;
}

export interface PerfReading {
  fps: number;
  frameMs: number;
  adaptTo: QualityTier | null;
}

/**
 * Measures real frame time and asks for a lower quality tier when FPS stays low.
 * It never upgrades automatically, which avoids oscillation on marginal hardware.
 */
export class RuntimePerformanceMonitor {
  private emaFps = 60;
  private lowSince: number | null = null;
  private lastAdapt = -Infinity;
  private startTime: number | null = null;
  private downgradeFps: number;
  private lowWindowMs: number;
  private warmupMs: number;
  private cooldownMs: number;

  constructor(opts: PerfMonitorOptions = {}) {
    this.downgradeFps = opts.downgradeFps ?? 27;
    this.lowWindowMs = opts.lowWindowMs ?? 2200;
    this.warmupMs = opts.warmupMs ?? 2200;
    this.cooldownMs = opts.cooldownMs ?? 5000;
  }

  reset(): void {
    this.emaFps = 60;
    this.lowSince = null;
    this.lastAdapt = -Infinity;
    this.startTime = null;
  }

  sample(frameMs: number, nowMs: number, currentTier: QualityTier, canAdapt: boolean): PerfReading {
    if (this.startTime === null) this.startTime = nowMs;
    const safeFrame = Math.min(500, Math.max(0.5, frameMs));
    const instantFps = 1000 / safeFrame;
    this.emaFps = this.emaFps + (instantFps - this.emaFps) * 0.08;

    let adaptTo: QualityTier | null = null;
    if (instantFps < this.downgradeFps) {
      if (this.lowSince === null) this.lowSince = nowMs;
    } else if (instantFps > this.downgradeFps + 12) {
      this.lowSince = null;
    }

    const warmedUp = nowMs - this.startTime > this.warmupMs;
    if (
      canAdapt &&
      warmedUp &&
      this.lowSince !== null &&
      nowMs - this.lowSince >= this.lowWindowMs &&
      nowMs - this.lastAdapt >= this.cooldownMs
    ) {
      const lower = nextLowerTier(currentTier);
      if (lower) {
        adaptTo = lower;
        this.lastAdapt = nowMs;
      }
      this.lowSince = null;
    }

    return { fps: Number(this.emaFps.toFixed(1)), frameMs: Number(safeFrame.toFixed(2)), adaptTo };
  }

  get fps(): number {
    return Number(this.emaFps.toFixed(1));
  }
}
