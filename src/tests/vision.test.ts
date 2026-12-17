import { describe, expect, it } from 'vitest';
import { toStageLandmarks, stageToDesign, clamp, clamp01, smoothstep, lerp } from '../vision/landmarks/normalize';
import { analyzeHand } from '../vision/landmarks/fingers';
import { classifyHand } from '../vision/gestures/classify';
import { MotionAnalyzer } from '../vision/gestures/motion';
import { AdaptiveSmoother } from '../vision/smoothing/AdaptiveSmoother';
import { GestureStabilizer } from '../vision/smoothing/GestureStabilizer';
import { CalibrationSession, DEFAULT_CALIBRATION, applyCalibration, normalizeCalibration } from '../vision/calibration/calibration';
import { TrackingPipeline } from '../vision/tracking/HandTrackingEngine';
import { GestureInterpreter } from '../interaction/GestureInterpreter';
import { assembleInput, isFrameFresh } from '../interaction/assembleInput';
import { createEmptyKeys, createEmptyPointer } from '../engine/types';
import type { TrackingFrame } from '../vision/types';
import { rawHand, stageHand, toRaw, type Pose } from './helpers/hand';

const analyze = (pose: Pose, x = 0, y = 0) => analyzeHand(toStageLandmarks(rawHand(pose, { x, y }), 1, true));

describe('landmark normalization', () => {
  it('mirrors x, flips y and corrects for aspect ratio', () => {
    const stage = toStageLandmarks([{ x: 0.25, y: 0.25, z: 0.1 }], 2, true);
    expect(stage[0].x).toBeCloseTo(1.0, 6); // (0.5 - 0.25) * 2 * 2
    expect(stage[0].y).toBeCloseTo(0.5, 6); // (0.5 - 0.25) * 2
    expect(stage[0].z).toBeCloseTo(-0.2, 6);
  });

  it('keeps physical direction when mirroring is disabled', () => {
    const stage = toStageLandmarks([{ x: 0.75, y: 0.5, z: 0 }], 1, false);
    expect(stage[0].x).toBeCloseTo(0.5, 6);
    expect(stage[0].y).toBeCloseTo(0, 6);
  });

  it('round-trips stage → raw → stage', () => {
    const stage = stageHand('open_palm', 0.3, -0.2);
    const back = toStageLandmarks(toRaw(stage, 1.5), 1.5, true);
    for (let i = 0; i < 21; i++) {
      expect(back[i].x).toBeCloseTo(stage[i].x, 6);
      expect(back[i].y).toBeCloseTo(stage[i].y, 6);
    }
  });

  it('converts stage to design space and clamps helpers', () => {
    expect(stageToDesign({ x: 2, y: 0.5, z: 0 }, 2)).toEqual({ x: 1, y: 0.5 });
    expect(clamp(5, -1, 1)).toBe(1);
    expect(clamp01(-3)).toBe(0);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 6);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
  });
});

describe('gesture classification from synthetic landmark geometry', () => {
  const cases: Array<[Pose, string]> = [
    ['open_palm', 'open_palm'],
    ['closed_fist', 'closed_fist'],
    ['pinch', 'pinch'],
    ['pointing', 'pointing'],
    ['thumbs_up', 'thumbs_up'],
    ['thumbs_down', 'thumbs_down'],
  ];
  for (const [pose, expected] of cases) {
    it(`classifies ${pose}`, () => {
      const result = classifyHand(analyze(pose));
      expect(result.gesture).toBe(expected);
      expect(result.confidence).toBeGreaterThan(0.5);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });
  }

  it('reports finger extension states from geometry', () => {
    expect(analyze('open_palm').extended).toEqual({ thumb: true, index: true, middle: true, ring: true, pinky: true });
    expect(analyze('closed_fist').extended).toEqual({ thumb: false, index: false, middle: false, ring: false, pinky: false });
    const point = analyze('pointing').extended;
    expect(point.index).toBe(true);
    expect(point.middle).toBe(false);
  });

  it('respects a custom pinch threshold', () => {
    const hand = analyze('pinch');
    expect(hand.pinchRatio).toBeLessThan(0.32);
    expect(classifyHand(hand, 0.1).gesture).not.toBe('pinch');
  });
});

describe('motion analysis', () => {
  it('detects a fast rightward swipe', () => {
    const m = new MotionAnalyzer();
    let reading = m.push(0, 0, 0);
    for (let i = 1; i <= 8; i++) reading = m.push(i * 0.06, 0, i * 16);
    expect(reading.motion).toBe('move_right');
    expect(reading.speed).toBeGreaterThan(1);
  });

  it('detects a slow hand as no motion', () => {
    const m = new MotionAnalyzer();
    let reading = m.push(0, 0, 0);
    for (let i = 1; i <= 8; i++) reading = m.push(i * 0.002, 0, i * 16);
    expect(reading.motion).toBe('none');
  });

  it('detects circular motion', () => {
    const m = new MotionAnalyzer();
    let reading = m.push(0.2, 0, 0);
    for (let i = 1; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2.2;
      reading = m.push(Math.cos(a) * 0.2, Math.sin(a) * 0.2, i * 20);
    }
    expect(reading.motion).toBe('circular');
    expect(reading.circularity).toBeGreaterThan(2.4);
  });
});

describe('smoothing and stabilization', () => {
  it('adaptive smoother starts exact and follows a moving target', () => {
    const s = new AdaptiveSmoother();
    expect(s.update(0.2, 0.1, 0, 0.016)).toEqual({ x: 0.2, y: 0.1, z: 0 });
    const next = s.update(0.4, 0.1, 0, 0.016);
    expect(next.x).toBeGreaterThan(0.2);
    expect(next.x).toBeLessThan(0.4);
    for (let i = 0; i < 40; i++) s.update(0.4, 0.1, 0, 0.016);
    expect(s.value?.x).toBeCloseTo(0.4, 2);
  });

  it('adaptive smoother reacts faster to fast motion than slow motion', () => {
    const slow = new AdaptiveSmoother();
    const fast = new AdaptiveSmoother();
    slow.update(0, 0, 0, 0.016);
    fast.update(0, 0, 0, 0.016);
    const slowOut = slow.update(0.02, 0, 0, 0.016);
    const fastOut = fast.update(0.6, 0, 0, 0.016);
    expect(fastOut.x / 0.6).toBeGreaterThan(slowOut.x / 0.02);
  });

  it('stabilizer requires dwell time and confidence, with release grace', () => {
    const st = new GestureStabilizer({ minDurationMs: 150, releaseGraceMs: 80, confidenceThreshold: 0.45 });
    st.reset(0);
    expect(st.update('open_palm', 0.9, 0)).toBe('none');
    expect(st.update('open_palm', 0.9, 100)).toBe('none');
    expect(st.update('open_palm', 0.9, 160)).toBe('open_palm');
    // low confidence is treated as none, but release waits for the grace period
    expect(st.update('open_palm', 0.2, 200)).toBe('open_palm');
    expect(st.update('open_palm', 0.2, 260)).toBe('open_palm');
    expect(st.update('open_palm', 0.2, 300)).toBe('none');
  });

  it('stabilizer rejects low-confidence gestures', () => {
    const st = new GestureStabilizer({ minDurationMs: 50, confidenceThreshold: 0.6 });
    st.reset(0);
    expect(st.update('closed_fist', 0.3, 0)).toBe('none');
    expect(st.update('closed_fist', 0.3, 200)).toBe('none');
  });
});

describe('calibration', () => {
  it('derives range, pinch threshold and dominant hand from samples', () => {
    const session = new CalibrationSession();
    session.record({ x: -0.7, y: -0.6, pinchRatio: 0.4, speed: 0.2, handedness: 'Right' });
    session.record({ x: 0.8, y: 0.5, pinchRatio: 0.2, speed: 1.2, handedness: 'Right' });
    session.record({ x: 0.1, y: 0.0, pinchRatio: 0.3, speed: 0.5, handedness: 'Right' });
    expect(session.count).toBe(3);
    const profile = session.finish(DEFAULT_CALIBRATION);
    expect(profile.rangeX).toBeCloseTo(0.8, 2);
    expect(profile.rangeY).toBeCloseTo(0.6, 2);
    expect(profile.pinchThreshold).toBeCloseTo(0.26, 2);
    expect(profile.motionThreshold).toBeCloseTo(0.54, 2);
    expect(profile.dominantHand).toBe('Right');
  });

  it('falls back to defaults with no samples', () => {
    const profile = new CalibrationSession().finish(DEFAULT_CALIBRATION);
    expect(profile).toEqual(DEFAULT_CALIBRATION);
  });

  it('applyCalibration maps movement into the design range', () => {
    const out = applyCalibration(0.75, -0.75, DEFAULT_CALIBRATION);
    expect(out.x).toBeCloseTo(0.85, 2);
    expect(out.y).toBeCloseTo(-0.85, 2);
    const clamped = applyCalibration(5, -5, DEFAULT_CALIBRATION);
    expect(clamped).toEqual({ x: 1, y: -1 });
  });

  it('normalizeCalibration clamps out-of-range values', () => {
    const p = normalizeCalibration({ sensitivity: 99, rangeX: 0.01, pinchThreshold: 0.9, minDurationMs: 9999, dominantHand: 'Left' });
    expect(p.sensitivity).toBe(2);
    expect(p.rangeX).toBe(0.35);
    expect(p.pinchThreshold).toBe(0.5);
    expect(p.minDurationMs).toBe(700);
    expect(p.dominantHand).toBe('Left');
  });
});

describe('tracking pipeline', () => {
  const det = (pose: Pose, handedness: 'Left' | 'Right', x = 0, y = 0, score = 0.95) => ({
    landmarks: rawHand(pose, { x, y }), handedness, score,
  });

  it('swaps MediaPipe handedness labels for the unmirrored front camera', () => {
    const p = new TrackingPipeline();
    const frame = p.process([det('open_palm', 'Left')], 1, 0, 4, 24);
    expect(frame.hands).toHaveLength(1);
    expect(frame.hands[0].handedness).toBe('Right');
  });

  it('stabilizes a gesture after the dwell time and reports confidence', () => {
    const p = new TrackingPipeline();
    p.process([det('open_palm', 'Right')], 1, 0, 5, 24);
    p.process([det('open_palm', 'Right')], 1, 80, 5, 24);
    const frame = p.process([det('open_palm', 'Right')], 1, 200, 5, 24);
    expect(frame.gesture).toBe('open_palm');
    expect(frame.hands[0].gestureConfidence).toBeGreaterThan(0.5);
    expect(frame.hands[0].gestureConfidence).toBeLessThanOrEqual(1);
    expect(frame.inferenceMs).toBe(5);
    expect(frame.inferenceFps).toBe(24);
  });

  it('detects two-hand open gesture from spread hands', () => {
    const p = new TrackingPipeline();
    let frame = p.process([det('open_palm', 'Left', -0.6), det('open_palm', 'Right', 0.6)], 1, 0, 4, 24);
    frame = p.process([det('open_palm', 'Left', -0.6), det('open_palm', 'Right', 0.6)], 1, 120, 4, 24);
    frame = p.process([det('open_palm', 'Left', -0.6), det('open_palm', 'Right', 0.6)], 1, 260, 4, 24);
    // Each hand dwells first (150 ms), then the two-hand gesture dwells (100 ms)
    frame = p.process([det('open_palm', 'Left', -0.6), det('open_palm', 'Right', 0.6)], 1, 420, 4, 24);
    expect(frame.hands).toHaveLength(2);
    expect(frame.twoHandSpread).toBeGreaterThan(0.85);
    expect(frame.gesture).toBe('open_two_hands');
  });

  it('selects the configured dominant hand as primary', () => {
    const p = new TrackingPipeline({ ...DEFAULT_CALIBRATION, dominantHand: 'Left' });
    // MediaPipe "Right" becomes physical Left after the label swap
    const frame = p.process([det('open_palm', 'Left', -0.4), det('open_palm', 'Right', 0.4)], 1, 0, 4, 24);
    expect(frame.hands[frame.primaryHandIndex].handedness).toBe('Left');
  });

  it('recovers safely from tracking loss', () => {
    const p = new TrackingPipeline();
    p.process([det('closed_fist', 'Right')], 1, 0, 4, 24);
    p.process([det('closed_fist', 'Right')], 1, 200, 4, 24);
    const lost = p.process([], 1, 400, 4, 24);
    expect(lost.hands).toHaveLength(0);
    expect(lost.gesture).toBe('none');
    // hand returns
    let back = p.process([det('open_palm', 'Right')], 1, 900, 4, 24);
    back = p.process([det('open_palm', 'Right')], 1, 1100, 4, 24);
    expect(back.hands).toHaveLength(1);
    expect(back.gesture).toBe('open_palm');
  });
});

describe('gesture interpreter', () => {
  const frame = (gesture: TrackingFrame['gesture'], t: number, x = 0.1): TrackingFrame => ({
    hands: [{
      handedness: 'Right', score: 0.9, x, y: 0.1, z: 0, pinchX: x, pinchY: 0.1, pinchRatio: 0.2,
      gesture, gestureConfidence: 0.9, vx: 0, vy: 0, speed: 0,
      extended: { thumb: true, index: true, middle: true, ring: true, pinky: true }, handSize: 0.3, roll: 0, raw: [],
    }],
    gesture, twoHandSpread: 0, primaryHandIndex: 0, timestamp: t, inferenceMs: 4, inferenceFps: 24,
  });

  it('emits gesture_start, confirm and cancel events', () => {
    const interp = new GestureInterpreter();
    interp.reset(0);
    const start = interp.ingest(frame('open_palm', 0), 0);
    expect(start.some((e) => e.type === 'gesture_start' && e.gesture === 'open_palm')).toBe(true);
    const up = interp.ingest(frame('thumbs_up', 100), 100);
    expect(up.some((e) => e.type === 'confirm')).toBe(true);
    const down = interp.ingest(frame('thumbs_down', 200), 200);
    expect(down.some((e) => e.type === 'cancel')).toBe(true);
  });

  it('emits pinch_start and pinch_end around a pinch', () => {
    const interp = new GestureInterpreter();
    interp.reset(0);
    const pinch = interp.ingest(frame('pinch', 0, 0.3), 0);
    expect(pinch.some((e) => e.type === 'pinch_start')).toBe(true);
    const release = interp.ingest(frame('open_palm', 100), 100);
    expect(release.some((e) => e.type === 'pinch_end')).toBe(true);
  });

  it('charges a hold and releases it with the charge value', () => {
    const interp = new GestureInterpreter({ holdMs: 500, chargeMs: 900 });
    interp.reset(0);
    interp.ingest(frame('closed_fist', 0), 0);
    interp.ingest(frame('closed_fist', 600), 600);
    expect(interp.holdCharge).toBeGreaterThan(0);
    interp.ingest(frame('closed_fist', 1500), 1500);
    expect(interp.holdCharge).toBe(1);
    const evs = interp.ingest(frame('open_palm', 1600), 1600);
    const release = evs.find((e) => e.type === 'hold_release');
    expect(release).toBeDefined();
    expect(release?.charge).toBe(1);
    expect(interp.holdCharge).toBe(0);
  });

  it('does not release a hold that never charged enough', () => {
    const interp = new GestureInterpreter({ holdMs: 500, chargeMs: 900 });
    interp.reset(0);
    interp.ingest(frame('closed_fist', 0), 0);
    interp.ingest(frame('closed_fist', 520), 520);
    const evs = interp.ingest(frame('none', 560), 560);
    expect(evs.some((e) => e.type === 'hold_release')).toBe(false);
  });
});

describe('input assembly and fallbacks', () => {
  const trackedFrame = (gesture: TrackingFrame['gesture'], timestamp: number, x = 0.2): TrackingFrame => ({
    hands: [{
      handedness: 'Right', score: 0.9, x, y: 0.3, z: 0, pinchX: x + 0.05, pinchY: 0.25, pinchRatio: 0.2,
      gesture, gestureConfidence: 0.9, vx: 0, vy: 0, speed: 0,
      extended: { thumb: true, index: true, middle: true, ring: true, pinky: true }, handSize: 0.3, roll: 0, raw: [],
    }],
    gesture, twoHandSpread: 0, primaryHandIndex: 0, timestamp, inferenceMs: 4, inferenceFps: 24,
  });

  it('treats frames older than the stale window as stale', () => {
    expect(isFrameFresh(trackedFrame('open_palm', 1000), 1500)).toBe(true);
    expect(isFrameFresh(trackedFrame('open_palm', 1000), 1900)).toBe(false);
    expect(isFrameFresh(null, 1000)).toBe(false);
  });

  it('uses hands when fresh and maps gestures to analog input', () => {
    const input = assembleInput({
      frame: trackedFrame('open_palm', 1000, 0.4), nowMs: 1100, events: [], pointer: createEmptyPointer(), keys: createEmptyKeys(),
      dt: 0.016, hold: 0.3, scale: 1.2, zoomDelta: 0, aspect: 1.6, trackingActive: true,
    });
    expect(input.tracking).toBe(true);
    expect(input.active).toBe(true);
    expect(input.x).toBeCloseTo(0.4, 6);
    expect(input.expand).toBe(1);
    expect(input.contract).toBe(0);
    expect(input.hold).toBe(0.3);
    expect(input.scale).toBe(1.2);
  });

  it('maps pinch to the pinch point and grab strength', () => {
    const input = assembleInput({
      frame: trackedFrame('pinch', 1000, 0.4), nowMs: 1100, events: [], pointer: createEmptyPointer(), keys: createEmptyKeys(),
      dt: 0.016, hold: 0, scale: 1, zoomDelta: 0, aspect: 1, trackingActive: true,
    });
    expect(input.pinch).toBe(1);
    expect(input.x).toBeCloseTo(0.45, 6);
    expect(input.y).toBeCloseTo(0.25, 6);
  });

  it('falls back to pointer and keyboard when tracking is off or stale', () => {
    const pointer = { ...createEmptyPointer(), x: -0.3, y: 0.6, inside: true, down: true, dx: -0.05, wheel: 120 };
    const keys = { ...createEmptyKeys(), expand: true, left: true };
    const input = assembleInput({
      frame: trackedFrame('open_palm', 1000), nowMs: 2500, events: [], pointer, keys,
      dt: 0.02, hold: 0.9, scale: 1, zoomDelta: 0, aspect: 1, trackingActive: true,
    });
    expect(input.tracking).toBe(false);
    expect(input.hands).toHaveLength(0);
    expect(input.active).toBe(true);
    expect(input.x).toBe(-0.3);
    expect(input.y).toBe(0.6);
    expect(input.pinch).toBe(1);
    expect(input.expand).toBe(1);
    expect(input.rotateDelta).toBeLessThan(0);
    expect(input.hold).toBe(0);
    expect(input.zoomDelta).toBeCloseTo(0.12, 6);
  });

  it('maps swipe gestures to rotation and elevation deltas', () => {
    const right = assembleInput({
      frame: trackedFrame('move_right', 1000), nowMs: 1010, events: [], pointer: createEmptyPointer(), keys: createEmptyKeys(),
      dt: 0.02, hold: 0, scale: 1, zoomDelta: 0, aspect: 1, trackingActive: true,
    });
    expect(right.rotateDelta).toBeGreaterThan(0);
    const up = assembleInput({
      frame: trackedFrame('move_up', 1000), nowMs: 1010, events: [], pointer: createEmptyPointer(), keys: createEmptyKeys(),
      dt: 0.02, hold: 0, scale: 1, zoomDelta: 0, aspect: 1, trackingActive: true,
    });
    expect(up.elevateDelta).toBeGreaterThan(0);
  });
});
