import type { ExperienceInput } from '../../engine/types';

/** Test double for ExperienceRenderer: records lifecycle calls and exposes the input provider. */
export class FakeExperienceRenderer {
  static instances: FakeExperienceRenderer[] = [];
  opts: { quality: { tier: string }; [key: string]: unknown };
  provider: () => ExperienceInput;
  started = false;
  disposed = false;
  paused = false;
  loadedId = '';
  resized: Array<[number, number]> = [];
  reloads = 0;
  qualitySets = 0;

  constructor(_canvas: HTMLCanvasElement, opts: { quality: { tier: string }; [key: string]: unknown }) {
    this.opts = opts;
    this.provider = () => ({ events: [] } as unknown as ExperienceInput);
    FakeExperienceRenderer.instances.push(this);
  }

  setInputProvider(provider: () => ExperienceInput): void { this.provider = provider; }
  async load(_loader: unknown, id: string): Promise<void> { this.loadedId = id; }
  async reload(): Promise<void> { this.reloads++; }
  resize(w: number, h: number): void { this.resized.push([w, h]); }
  start(): void { this.started = true; }
  stop(): void { this.started = false; }
  pause(): void { this.paused = true; }
  resume(): void { this.paused = false; }
  setQuality(): void { this.qualitySets++; }
  setQualityOptions(): void { this.qualitySets++; }
  dispose(): void { this.disposed = true; }
  get currentTier(): string { return this.opts.quality.tier; }
  get currentQuality(): unknown { return this.opts.quality; }
  get experienceId(): string { return this.loadedId; }
  get isPaused(): boolean { return this.paused; }
}

/** Test double for the MediaPipe detector: reports no hands and records calls. */
export class FakeHandLandmarkerDetector {
  static instances: FakeHandLandmarkerDetector[] = [];
  activeDelegate: 'GPU' | 'CPU' | null = null;
  closed = false;
  detectCalls = 0;

  constructor() {
    FakeHandLandmarkerDetector.instances.push(this);
  }

  async init(): Promise<void> {
    this.activeDelegate = 'CPU';
  }

  detect(): { hands: never[] } {
    this.detectCalls++;
    return { hands: [] };
  }

  close(): void {
    this.closed = true;
    this.activeDelegate = null;
  }
}
