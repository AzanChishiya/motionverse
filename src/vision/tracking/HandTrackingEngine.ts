import type { GestureName, Handedness, HandView, RawLandmark, TrackingFrame } from '../types';
import { clamp, clamp01, toStageLandmarks } from '../landmarks/normalize';
import { analyzeHand } from '../landmarks/fingers';
import { classifyHand } from '../gestures/classify';
import { MotionAnalyzer } from '../gestures/motion';
import { AdaptiveSmoother } from '../smoothing/AdaptiveSmoother';
import { GestureStabilizer } from '../smoothing/GestureStabilizer';
import { applyCalibration, DEFAULT_CALIBRATION, type CalibrationProfile } from '../calibration/calibration';

export interface DetectedHand {
  landmarks: RawLandmark[];
  worldLandmarks?: RawLandmark[];
  handedness: Handedness;
  score: number;
}

export interface HandDetectionResult {
  hands: DetectedHand[];
}

/** Abstraction over the detector so the tracking pipeline can be tested without a camera. */
export interface HandDetector {
  detect(video: HTMLVideoElement, timestampMs: number): HandDetectionResult | null;
  close?(): void;
}

interface HandSlot {
  palm: AdaptiveSmoother;
  pinch: AdaptiveSmoother;
  stabilizer: GestureStabilizer;
  motion: MotionAnalyzer;
  lastSeen: number;
  prevX: number;
  prevY: number;
  prevT: number;
  vx: number;
  vy: number;
  pinchRatio: number | null;
}

function createSlot(calibration: CalibrationProfile): HandSlot {
  return {
    palm: new AdaptiveSmoother(),
    pinch: new AdaptiveSmoother({ baseAlpha: 0.5, maxAlpha: 0.92 }),
    stabilizer: new GestureStabilizer({ minDurationMs: calibration.minDurationMs, confidenceThreshold: calibration.minConfidence }),
    motion: new MotionAnalyzer({ speedThreshold: calibration.motionThreshold }),
    lastSeen: 0,
    prevX: 0,
    prevY: 0,
    prevT: 0,
    vx: 0,
    vy: 0,
    pinchRatio: null,
  };
}

/**
 * Tracking pipeline: detections -> stage normalization -> geometry analysis -> smoothing ->
 * stabilization -> two-hand and global gesture assembly.
 */
export class TrackingPipeline {
  private slots = new Map<string, HandSlot>();
  private twoHandStabilizer = new GestureStabilizer({ minDurationMs: 100, releaseGraceMs: 100 });
  private spreadSmooth = 0;
  private lastSpreadAt = -Infinity;
  private calibration: CalibrationProfile;

  constructor(calibration: CalibrationProfile = DEFAULT_CALIBRATION) {
    this.calibration = calibration;
  }

  setCalibration(calibration: CalibrationProfile): void {
    this.calibration = calibration;
  }

  reset(nowMs = 0): void {
    for (const slot of this.slots.values()) {
      slot.palm.reset();
      slot.pinch.reset();
      slot.motion.reset();
      slot.stabilizer.reset(nowMs);
    }
    this.twoHandStabilizer.reset(nowMs);
    this.spreadSmooth = 0;
    this.lastSpreadAt = -Infinity;
  }

  get activeSlots(): number {
    return this.slots.size;
  }

  process(
    detections: DetectedHand[],
    aspect: number,
    nowMs: number,
    inferenceMs: number,
    inferenceFps: number,
  ): TrackingFrame {
    const cal = this.calibration;
    const safeAspect = aspect > 0 ? aspect : 1;

    // Drop hands that have been missing long enough that old smoothing data is stale.
    for (const [key, slot] of this.slots) {
      if (nowMs - slot.lastSeen > 260) this.slots.delete(key);
    }
    if (detections.length === 0) this.twoHandStabilizer.reset(nowMs);

    const seen = new Set<string>();
    const views: HandView[] = [];

    const list = detections.slice(0, 2);
    for (let i = 0; i < list.length; i++) {
      const det = list[i];
      if (!det.landmarks || det.landmarks.length < 21) continue;
      // MediaPipe's handedness assumes a mirrored selfie image. The raw front-camera feed
      // is not mirrored, so swap the labels to match the user's real left/right hand.
      let label: Handedness = det.handedness;
      if (label === 'Left') label = 'Right';
      else if (label === 'Right') label = 'Left';
      const key = label === 'Unknown' ? `U${i}` : label;
      if (seen.has(key)) continue;
      seen.add(key);

      const stage = toStageLandmarks(det.landmarks, safeAspect, true);
      const analysis = analyzeHand(stage);
      const palmX = analysis.palm.x / safeAspect;
      const palmY = analysis.palm.y;
      const calibrated = applyCalibration(palmX, palmY, cal);
      const pinchX = clamp(calibrated.x + (analysis.pinch.x / safeAspect - palmX) * cal.sensitivity, -1.25, 1.25);
      const pinchY = clamp(calibrated.y + (analysis.pinch.y - palmY) * cal.sensitivity, -1.25, 1.25);

      let slot = this.slots.get(key);
      if (!slot) {
        slot = createSlot(cal);
        this.slots.set(key, slot);
      }
      slot.stabilizer.configure({ minDurationMs: cal.minDurationMs, confidenceThreshold: cal.minConfidence });
      slot.motion.configure({ speedThreshold: cal.motionThreshold });

      const dt = slot.lastSeen > 0 ? clamp((nowMs - slot.lastSeen) / 1000, 0.008, 0.25) : 0.033;
      const palm = slot.palm.update(calibrated.x, calibrated.y, 0, dt);
      const pinch = slot.pinch.update(pinchX, pinchY, 0, dt);

      const motion = slot.motion.push(palm.x, palm.y, nowMs);
      if (slot.lastSeen > 0) {
        const mdt = Math.max(0.008, (nowMs - slot.prevT) / 1000);
        const rawVx = (palm.x - slot.prevX) / mdt;
        const rawVy = (palm.y - slot.prevY) / mdt;
        slot.vx += (rawVx - slot.vx) * 0.5;
        slot.vy += (rawVy - slot.vy) * 0.5;
      }
      slot.prevX = palm.x;
      slot.prevY = palm.y;
      slot.prevT = nowMs;
      slot.lastSeen = nowMs;

      const staticDet = classifyHand(analysis, cal.pinchThreshold);
      const usingMotion = motion.motion !== 'none';
      const candidate: GestureName = usingMotion ? motion.motion : staticDet.gesture;
      const scoreFactor = 0.55 + 0.45 * clamp01(det.score);
      const confidence = clamp01(usingMotion ? 0.75 * scoreFactor : staticDet.confidence * scoreFactor);
      const stable = slot.stabilizer.update(candidate, confidence, nowMs);

      slot.pinchRatio = slot.pinchRatio === null ? analysis.pinchRatio : slot.pinchRatio + (analysis.pinchRatio - slot.pinchRatio) * 0.5;

      views.push({
        handedness: label,
        score: Number(clamp01(det.score).toFixed(3)),
        x: palm.x,
        y: palm.y,
        z: 0,
        pinchX: pinch.x,
        pinchY: pinch.y,
        pinchRatio: slot.pinchRatio,
        gesture: stable,
        gestureConfidence: Number(confidence.toFixed(3)),
        vx: Number(slot.vx.toFixed(3)),
        vy: Number(slot.vy.toFixed(3)),
        speed: Number(Math.hypot(slot.vx, slot.vy).toFixed(3)),
        extended: analysis.extended,
        handSize: Number((analysis.palmSize / safeAspect).toFixed(3)),
        roll: analysis.roll,
        raw: det.landmarks,
      });
    }

    // Two-hand gestures use per-hand stabilized gestures and the smoothed palm spread.
    let twoHand: GestureName = 'none';
    let spread = 0;
    if (views.length === 2) {
      spread = Math.hypot(views[0].x - views[1].x, views[0].y - views[1].y);
      if (nowMs - this.lastSpreadAt < 280 && this.spreadSmooth > 0) {
        this.spreadSmooth += (spread - this.spreadSmooth) * 0.45;
      } else {
        this.spreadSmooth = spread;
      }
      this.lastSpreadAt = nowMs;
      const g0 = views[0].gesture;
      const g1 = views[1].gesture;
      const bothPinch = g0 === 'pinch' && g1 === 'pinch';
      const bothOpen = g0 === 'open_palm' && g1 === 'open_palm';
      const neitherPinch = g0 !== 'pinch' && g1 !== 'pinch';
      const handOpenEnough = g0 === 'open_palm' || g1 === 'open_palm';
      if (bothPinch) twoHand = 'two_hand_pinch';
      else if (bothOpen && this.spreadSmooth > 0.85) twoHand = 'open_two_hands';
      else if (neitherPinch && this.spreadSmooth < 0.42 && handOpenEnough) twoHand = 'hands_together';
    } else {
      this.spreadSmooth = 0;
      this.lastSpreadAt = -Infinity;
    }

    // Primary hand: the configured dominant hand when present, otherwise the first detection.
    let primaryIndex = 0;
    if (views.length > 0 && cal.dominantHand !== 'auto') {
      const found = views.findIndex((v) => v.handedness === cal.dominantHand);
      if (found >= 0) primaryIndex = found;
    }

    let gesture: GestureName;
    if (twoHand !== 'none') {
      const stabilized = this.twoHandStabilizer.update(twoHand, 0.95, nowMs);
      gesture = stabilized !== 'none' ? stabilized : views[primaryIndex]?.gesture ?? 'none';
    } else {
      this.twoHandStabilizer.reset(nowMs);
      gesture = views.length > 0 ? views[primaryIndex].gesture : 'none';
    }

    return {
      hands: views,
      gesture,
      twoHandSpread: Number(this.spreadSmooth.toFixed(3)),
      primaryHandIndex: primaryIndex,
      timestamp: nowMs,
      inferenceMs: Number(inferenceMs.toFixed(2)),
      inferenceFps: Math.round(inferenceFps),
    };
  }
}

export type TrackerState = 'idle' | 'running' | 'paused' | 'stopped';

export interface TrackerOptions {
  detector: HandDetector;
  fps?: number;
  calibration?: CalibrationProfile;
  onFrame?: (frame: TrackingFrame) => void;
  onError?: (error: Error) => void;
  onStateChange?: (state: TrackerState) => void;
}

/**
 * Drives the detector from the camera video element at a throttled rate.
 * It skips duplicate video frames, never queues inference, and measures real timings.
 */
export class HandTrackingEngine {
  private detector: HandDetector;
  private pipeline: TrackingPipeline;
  private video: HTMLVideoElement | null = null;
  private raf = 0;
  private running = false;
  private state: TrackerState = 'idle';
  private fps: number;
  private lastDetect = 0;
  private lastTimestamp = 0;
  private lastFrameAt = 0;
  private lastVideoTime = -1;
  private detectTimes: number[] = [];
  private opts: TrackerOptions;

  constructor(opts: TrackerOptions) {
    this.opts = opts;
    this.detector = opts.detector;
    this.fps = opts.fps ?? 24;
    this.pipeline = new TrackingPipeline(opts.calibration ?? DEFAULT_CALIBRATION);
  }

  get trackerState(): TrackerState {
    return this.state;
  }

  setInferenceFps(fps: number): void {
    this.fps = clamp(fps, 8, 60);
  }

  setCalibration(calibration: CalibrationProfile): void {
    this.pipeline.setCalibration(calibration);
  }

  resetTracking(): void {
    this.pipeline.reset(typeof performance !== 'undefined' ? performance.now() : 0);
  }

  start(video: HTMLVideoElement): void {
    this.video = video;
    if (this.running) return;
    this.running = true;
    this.lastDetect = 0;
    this.lastTimestamp = 0;
    this.lastFrameAt = 0;
    this.lastVideoTime = -1;
    this.detectTimes = [];
    this.pipeline.reset(typeof performance !== 'undefined' ? performance.now() : 0);
    this.setState('running');
    this.raf = requestAnimationFrame(this.loop);
  }

  pause(): void {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.setState('paused');
  }

  resume(): void {
    if (this.running || !this.video) return;
    this.running = true;
    this.lastDetect = 0;
    this.lastFrameAt = 0;
    this.lastVideoTime = -1;
    this.setState('running');
    this.raf = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.video = null;
    this.setState('stopped');
  }

  private setState(s: TrackerState): void {
    this.state = s;
    this.opts.onStateChange?.(s);
  }

  private loop = (): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const interval = 1000 / Math.max(1, this.fps);
    if (now - this.lastDetect < interval) return;
    const video = this.video;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;
    // Do not run inference twice on the same captured frame.
    if (video.currentTime === this.lastVideoTime && now - this.lastFrameAt < 400) return;

    this.lastDetect = now;
    this.lastFrameAt = now;
    this.lastVideoTime = video.currentTime;
    const timestamp = Math.max(now, this.lastTimestamp + 1);
    this.lastTimestamp = timestamp;
    const t0 = performance.now();
    let result: HandDetectionResult | null = null;
    try {
      result = this.detector.detect(video, timestamp);
    } catch (err) {
      this.opts.onError?.(err instanceof Error ? err : new Error(String(err)));
      return;
    }
    const inferenceMs = performance.now() - t0;
    const aspect = video.videoWidth / Math.max(1, video.videoHeight);
    this.detectTimes.push(now);
    while (this.detectTimes.length > 0 && now - this.detectTimes[0] > 1000) this.detectTimes.shift();
    const inferenceFps = this.detectTimes.length;
    try {
      const frame = this.pipeline.process(result?.hands ?? [], aspect, now, inferenceMs, inferenceFps);
      this.opts.onFrame?.(frame);
    } catch (err) {
      this.opts.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  };
}
