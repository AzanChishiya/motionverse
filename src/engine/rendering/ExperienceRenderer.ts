import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Experience, ExperienceContext, ExperienceFactory, ExperienceInput } from '../types';
import { createEmptyInput } from '../types';
import type { QualityProfile, QualityTier, QualityOptions } from '../performance/quality';
import { profileForTier } from '../performance/quality';
import { RuntimePerformanceMonitor } from '../performance/PerformanceMonitor';
import type { AudioEngine } from '../audio/AudioEngine';

export interface RenderStats {
  fps: number;
  frameMs: number;
  calls: number;
  triangles: number;
  tier: QualityTier;
  experienceId: string;
}

export interface RendererOptions {
  quality: QualityProfile;
  qualityOptions: QualityOptions;
  audio: AudioEngine;
  /** When true, sustained low FPS lowers the runtime quality tier. */
  autoAdapt: boolean;
  onStats?: (stats: RenderStats) => void;
  onError?: (error: Error) => void;
  onAutoDowngrade?: (tier: QualityTier) => void;
}

export type ExperienceLoader = () => Promise<{ default: ExperienceFactory }>;

/**
 * Owns the WebGL renderer, camera, scene, post-processing and the animation loop.
 * Each experience runs in its own fresh scene and is fully disposed on unload.
 */
export class ExperienceRenderer {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private quality: QualityProfile;
  private qualityOptions: QualityOptions;
  private audio: AudioEngine;
  private experience: Experience | null = null;
  private loader: ExperienceLoader | null = null;
  private loadedId = '';
  private inputProvider: () => ExperienceInput = createEmptyInput;
  private raf = 0;
  private running = false;
  private paused = false;
  private lastTime = 0;
  private width = 1;
  private height = 1;
  private perf = new RuntimePerformanceMonitor();
  private statsAt = 0;
  private lastFrameMs = 16;
  private loadToken = 0;
  private opts: RendererOptions;
  private autoAdapt: boolean;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, opts: RendererOptions) {
    this.canvas = canvas;
    this.opts = opts;
    this.quality = opts.quality;
    this.qualityOptions = { ...opts.qualityOptions };
    this.audio = opts.audio;
    this.autoAdapt = opts.autoAdapt;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: opts.quality.antialias,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x05060a, 1);
    this.renderer.setPixelRatio(this.quality.pixelRatio);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 300);
    this.camera.position.set(0, 1.4, 6);
    this.scene.background = new THREE.Color(0x05060a);

    const rect = canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width || canvas.clientWidth || 640));
    this.height = Math.max(1, Math.round(rect.height || canvas.clientHeight || 360));
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
  }

  get currentTier(): QualityTier {
    return this.quality.tier;
  }

  get currentQuality(): QualityProfile {
    return this.quality;
  }

  get experienceId(): string {
    return this.loadedId;
  }

  setInputProvider(provider: () => ExperienceInput): void {
    this.inputProvider = provider;
  }

  setAutoAdapt(enabled: boolean): void {
    this.autoAdapt = enabled;
  }

  setQualityOptions(options: QualityOptions): void {
    this.qualityOptions = { ...options };
    this.setQuality(profileForTier(this.quality.tier, this.qualityOptions));
  }

  setQuality(quality: QualityProfile): void {
    this.quality = quality;
    this.renderer.setPixelRatio(quality.pixelRatio);
    if (this.composer) {
      this.composer.setPixelRatio(quality.pixelRatio);
      this.composer.setSize(this.width, this.height);
    }
    if (this.bloomPass) {
      this.bloomPass.strength = quality.bloomStrength;
      this.bloomPass.enabled = quality.bloom;
    }
    if (quality.bloom) this.ensureComposer();
  }

  private onContextLost = (event: Event): void => {
    event.preventDefault();
    this.opts.onError?.(new Error('The graphics context was lost. Reload the experience.'));
  };

  private ensureComposer(): void {
    if (!this.composer) {
      const composer = new EffectComposer(this.renderer);
      composer.setPixelRatio(this.quality.pixelRatio);
      composer.setSize(this.width, this.height);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(this.width, this.height), this.quality.bloomStrength, 0.55, 0.22);
      bloom.enabled = this.quality.bloom;
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    } else {
      this.rebuildPasses();
    }
  }

  private rebuildPasses(): void {
    if (!this.composer) return;
    // Recreate the composer so the RenderPass points at the new scene + camera after a preset switch.
    this.composer.dispose();
    this.composer = null;
    this.bloomPass = null;
    if (this.quality.bloom) this.ensureComposer();
  }

  private disposeExperience(): void {
    if (this.experience) {
      try { this.experience.dispose(); } catch (err) { this.opts.onError?.(err instanceof Error ? err : new Error(String(err))); }
      this.experience = null;
    }
    if (this.scene) {
      try {
        const remaining = [...this.scene.children];
        for (const child of remaining) this.scene.remove(child);
      } catch { /* ignore */ }
    }
    void THREE;
  }

  /** Load and mount an experience. The previous experience is always disposed first. */
  async load(loader: ExperienceLoader, id: string): Promise<void> {
    if (this.disposed) return;
    const token = ++this.loadToken;
    this.disposeExperience();
    this.loadedId = '';
    this.loader = loader;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05060a);
    const camera = new THREE.PerspectiveCamera(50, this.width / this.height, 0.05, 300);
    camera.position.set(0, 1.4, 6);
    this.scene = scene;
    this.camera = camera;

    const mod = await loader();
    if (token !== this.loadToken || this.disposed) return;
    const ctx: ExperienceContext = {
      scene,
      camera,
      renderer: this.renderer,
      quality: this.quality,
      audio: this.audio,
      id,
      width: this.width,
      height: this.height,
    };
    const xp = mod.default(ctx);
    this.experience = xp;
    this.loadedId = id;
    this.perf.reset();

    if (this.quality.bloom) this.ensureComposer();
    else if (this.composer) this.rebuildPasses();
  }

  async reload(): Promise<void> {
    if (!this.loader || !this.loadedId) return;
    const id = this.loadedId;
    const loader = this.loader;
    await this.load(loader, id);
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.quality.pixelRatio);
      this.composer.setSize(width, height);
    }
    try { this.experience?.resize(width, height); } catch (err) { this.opts.onError?.(err instanceof Error ? err : new Error(String(err))); }
  }

  start(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.perf.reset();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.experience?.pause?.();
  }

  resume(): void {
    if (!this.paused || this.disposed) return;
    this.paused = false;
    this.running = true;
    this.lastTime = performance.now();
    this.experience?.resume?.();
    this.raf = requestAnimationFrame(this.frame);
  }

  get isPaused(): boolean {
    return this.paused;
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const frameStart = performance.now();
    const dtRaw = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, dtRaw > 0 ? dtRaw : 0.016));
    const frameMs = Math.max(0.5, now - (this.lastTime - dt * 1000));

    if (this.quality.reducedMotion) {
      // reduced-motion still animates interactions; ambient motion is scaled inside presets.
    }

    if (this.experience) {
      try {
        const input = this.inputProvider();
        input.aspect = this.camera.aspect;
        if (this.experience.handleGesture && input.events.length > 0) {
          for (const ev of input.events) {
            this.experience.handleGesture(ev.gesture ?? input.gesture, ev, input);
          }
        }
        this.experience.handleTouch?.(input.pointer);
        this.experience.update(input, dt);
      } catch (err) {
        this.opts.onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    }

    try {
      if (this.quality.bloom) {
        if (!this.composer) this.ensureComposer();
        this.composer?.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } catch (err) {
      this.opts.onError?.(err instanceof Error ? err : new Error(String(err)));
    }

    const reading = this.perf.sample(frameMs, now, this.quality.tier, this.autoAdapt);
    this.lastFrameMs = reading.frameMs;
    if (reading.adaptTo) {
      const next = reading.adaptTo;
      this.setQuality(profileForTier(next, this.qualityOptions));
      this.opts.onAutoDowngrade?.(next);
    }

    if (now - this.statsAt > 250) {
      this.statsAt = now;
      this.opts.onStats?.({
        fps: reading.fps,
        frameMs: Number((performance.now() - frameStart).toFixed(2)),
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        tier: this.quality.tier,
        experienceId: this.loadedId,
      });
    }
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.loader = null;
    this.loadedId = '';
    this.disposeExperience();
    try {
      this.composer?.dispose();
      this.composer = null;
      this.bloomPass = null;
      this.renderer.dispose();
    } catch { /* ignore */ }
  }
}
