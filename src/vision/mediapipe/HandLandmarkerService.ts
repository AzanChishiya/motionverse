import type { HandDetector, HandDetectionResult, DetectedHand } from '../tracking/HandTrackingEngine';
import type { Handedness, RawLandmark } from '../types';

export interface DetectorPaths {
  wasmPath?: string;
  modelPath?: string;
}

type TasksVision = typeof import('@mediapipe/tasks-vision');
type VisionFileset = Awaited<ReturnType<TasksVision['FilesetResolver']['forVisionTasks']>>;
type LandmarkerInstance = Awaited<ReturnType<TasksVision['HandLandmarker']['createFromOptions']>>;

/**
 * MediaPipe Hand Landmarker wrapper. Tries the GPU delegate first and falls back to CPU both at
 * creation time and, once, if GPU inference throws at runtime (common on some mobile GPUs).
 * The WASM runtime and model are served from this app's own origin; no video frame leaves the device.
 */
export class HandLandmarkerDetector implements HandDetector {
  private landmarker: LandmarkerInstance | null = null;
  private fileset: VisionFileset | null = null;
  private ctor: TasksVision['HandLandmarker'] | null = null;
  private delegate: 'GPU' | 'CPU' = 'GPU';
  private lastTimestamp = 0;
  private swapping = false;
  private fallbackFailed = false;
  private modelPath = '/models/hand_landmarker.task';

  get activeDelegate(): 'GPU' | 'CPU' | null {
    return this.landmarker ? this.delegate : null;
  }

  private options(delegate: 'GPU' | 'CPU') {
    return {
      baseOptions: { modelAssetPath: this.modelPath, delegate },
      runningMode: 'VIDEO' as const,
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    };
  }

  async init(paths: DetectorPaths = {}): Promise<void> {
    if (this.landmarker) return;
    const wasmPath = paths.wasmPath ?? '/mediapipe/wasm';
    this.modelPath = paths.modelPath ?? '/models/hand_landmarker.task';
    // Loaded on demand so the MediaPipe JS stays out of the first page load.
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    this.ctor = HandLandmarker;
    const fileset = await FilesetResolver.forVisionTasks(wasmPath);
    this.fileset = fileset;
    try {
      this.landmarker = await HandLandmarker.createFromOptions(fileset, this.options('GPU'));
      this.delegate = 'GPU';
    } catch {
      // Some browsers expose WebGL but cannot run the GPU delegate (or have no GPU).
      this.landmarker = await HandLandmarker.createFromOptions(fileset, this.options('CPU'));
      this.delegate = 'CPU';
    }
    this.fallbackFailed = false;
  }

  /** Recreate the landmarker on the CPU delegate after a GPU inference failure. */
  private async fallbackToCpu(): Promise<void> {
    if (!this.fileset || !this.ctor || this.swapping) return;
    this.swapping = true;
    try {
      const cpu = await this.ctor.createFromOptions(this.fileset, this.options('CPU'));
      const old = this.landmarker;
      this.landmarker = cpu;
      this.delegate = 'CPU';
      try { old?.close(); } catch { /* ignore */ }
    } catch {
      this.fallbackFailed = true;
    } finally {
      this.swapping = false;
    }
  }

  detect(video: HTMLVideoElement, timestampMs: number): HandDetectionResult | null {
    if (!this.landmarker || this.swapping) return null;
    const ts = Math.max(timestampMs, this.lastTimestamp + 1);
    this.lastTimestamp = ts;
    let result: ReturnType<LandmarkerInstance['detectForVideo']>;
    try {
      result = this.landmarker.detectForVideo(video, ts);
    } catch (err) {
      if (this.delegate === 'GPU' && !this.fallbackFailed) {
        void this.fallbackToCpu();
        return null;
      }
      throw err;
    }
    const handednessLists = (result.handedness ?? result.handednesses ?? []) as Array<Array<{ categoryName?: string; score?: number }>>;
    const hands: DetectedHand[] = [];
    const landmarksList = result.landmarks ?? [];
    for (let i = 0; i < landmarksList.length; i++) {
      const cat = handednessLists[i]?.[0];
      const name = cat?.categoryName;
      const handedness: Handedness = name === 'Left' || name === 'Right' ? name : 'Unknown';
      const raw = landmarksList[i].map((l) => ({ x: l.x, y: l.y, z: l.z }));
      hands.push({
        landmarks: raw as RawLandmark[],
        worldLandmarks: result.worldLandmarks?.[i]?.map((l) => ({ x: l.x, y: l.y, z: l.z })),
        handedness,
        score: typeof cat?.score === 'number' ? cat.score : 0.7,
      });
    }
    return { hands };
  }

  close(): void {
    try { this.landmarker?.close(); } catch { /* ignore */ }
    this.landmarker = null;
    this.fileset = null;
    this.ctor = null;
  }
}
