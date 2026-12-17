import { startCamera, mapCameraError, type CameraErrorCode, type CameraSession } from '../camera/CameraManager';
import { HandLandmarkerDetector } from '../mediapipe/HandLandmarkerService';
import { HandTrackingEngine } from './HandTrackingEngine';
import { DEFAULT_CALIBRATION, normalizeCalibration, type CalibrationProfile } from '../calibration/calibration';
import type { TrackingFrame } from '../types';

export type TrackingStatus = 'idle' | 'requesting-camera' | 'loading-model' | 'running' | 'error' | 'stopped';

export interface TrackingSnapshot {
  status: TrackingStatus;
  error: CameraErrorCode | null;
  errorMessage: string | null;
  frame: TrackingFrame | null;
  delegate: 'GPU' | 'CPU' | null;
  videoWidth: number;
  videoHeight: number;
}

export interface TrackingStartOptions {
  fps?: number;
  width?: number;
  height?: number;
}

/**
 * Owns one camera session + MediaPipe detector + tracking engine for a page.
 * The camera is only requested when start() is called from an explicit user action,
 * and dispose() always stops every media track.
 */
export class TrackingController {
  readonly video: HTMLVideoElement;
  private session: CameraSession | null = null;
  private detector: HandLandmarkerDetector | null = null;
  private engine: HandTrackingEngine | null = null;
  private listeners = new Set<() => void>();
  private snapshot: TrackingSnapshot = {
    status: 'idle', error: null, errorMessage: null, frame: null, delegate: null, videoWidth: 0, videoHeight: 0,
  };
  private calibration: CalibrationProfile = DEFAULT_CALIBRATION;
  private fps = 24;
  private startOpts: TrackingStartOptions = {};
  private token = 0;
  private disposed = false;

  constructor() {
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.autoplay = true;
    this.video.playsInline = true;
    this.video.setAttribute('playsinline', '');
    this.video.setAttribute('muted', '');
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  getSnapshot = (): TrackingSnapshot => this.snapshot;

  private emit(patch: Partial<TrackingSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const fn of this.listeners) fn();
  }

  get status(): TrackingStatus {
    return this.snapshot.status;
  }

  getFrame(): TrackingFrame | null {
    return this.snapshot.frame;
  }

  setCalibration(profile: CalibrationProfile): void {
    this.calibration = normalizeCalibration(profile);
    this.engine?.setCalibration(this.calibration);
  }

  setFps(fps: number): void {
    this.fps = Math.min(60, Math.max(8, fps));
    this.engine?.setInferenceFps(this.fps);
  }

  resetTracking(): void {
    this.engine?.resetTracking();
  }

  async start(opts: TrackingStartOptions = {}): Promise<void> {
    if (this.disposed) return;
    const st = this.snapshot.status;
    if (st === 'requesting-camera' || st === 'loading-model' || st === 'running') return;
    this.startOpts = opts;
    if (opts.fps) this.fps = opts.fps;
    const token = ++this.token;
    this.emit({ status: 'requesting-camera', error: null, errorMessage: null, frame: null });

    let session: CameraSession;
    try {
      session = await startCamera(this.video, { width: opts.width ?? 640, height: opts.height ?? 480 });
    } catch (err) {
      const mapped = mapCameraError(err);
      if (token === this.token && !this.disposed) {
        this.emit({ status: 'error', error: mapped.code, errorMessage: mapped.message, frame: null });
      }
      return;
    }
    if (token !== this.token || this.disposed) {
      session.stop();
      return;
    }
    this.session = session;
    this.emit({ status: 'loading-model', videoWidth: session.width, videoHeight: session.height });

    try {
      const detector = new HandLandmarkerDetector();
      await detector.init();
      if (token !== this.token || this.disposed) {
        detector.close();
        session.stop();
        return;
      }
      this.detector = detector;
      const engine = new HandTrackingEngine({
        detector,
        fps: this.fps,
        calibration: this.calibration,
        onFrame: (frame) => { if (token === this.token && !this.disposed) this.emit({ frame }); },
        onError: (err) => {
          // Soft failure: keep the loop alive but surface the latest inference error message.
          if (token === this.token && !this.disposed) this.emit({ errorMessage: err.message });
        },
      });
      this.engine = engine;
      engine.start(this.video);
      this.emit({ status: 'running', delegate: detector.activeDelegate, error: null, errorMessage: null });
    } catch (err) {
      this.teardown();
      if (token === this.token && !this.disposed) {
        this.emit({
          status: 'error', error: 'unknown',
          errorMessage: `Hand tracking failed to start: ${err instanceof Error ? err.message : String(err)}`,
          frame: null,
        });
      }
    }
  }

  stop(): void {
    this.token++;
    this.teardown();
    if (!this.disposed) {
      this.emit({ status: 'stopped', frame: null, error: null, errorMessage: null, delegate: null });
    }
  }

  async retry(): Promise<void> {
    const opts = this.startOpts;
    this.stop();
    await this.start(opts);
  }

  private teardown(): void {
    try { this.engine?.stop(); } catch { /* ignore */ }
    this.engine = null;
    try { this.detector?.close?.(); } catch { /* ignore */ }
    this.detector = null;
    try { this.session?.stop(); } catch { /* ignore */ }
    this.session = null;
    try { this.video.srcObject = null; } catch { /* ignore */ }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.token++;
    this.teardown();
    this.listeners.clear();
  }
}
