import { describe, expect, it } from 'vitest';
import { classifyFixture, mulberry32, relaxedHandFixture, runGestureEvaluation, type Fixture } from './helpers/gestureEval';
import { rawHand, type Pose } from './helpers/hand';
import { TrackingPipeline } from '../vision/tracking/HandTrackingEngine';
import { MotionAnalyzer } from '../vision/gestures/motion';
import { GestureInterpreter } from '../interaction/GestureInterpreter';
import { DEFAULT_CALIBRATION } from '../vision/calibration/calibration';
import type { GestureName } from '../vision/types';

const report = runGestureEvaluation();

describe('gesture evaluation — static classification across conditions', () => {
  it('prints the confusion summary', () => {
    // Visible with `npm run eval:gestures -- --reporter=verbose`
    console.log('[gesture-eval] clean', report.clean, 'noisy', report.noisy, 'occlusion', report.occlusion);
    for (const [expected, row] of Object.entries(report.matrix)) console.log(`  ${expected.padEnd(12)} →`, row);
    if (report.failures.length > 0) console.log('[gesture-eval] failures:', report.failures.map((f) => `${f.id} → ${f.predicted} (wanted ${f.expected})`));
  });

  it('classifies all six poses across scale, aspect, roll and device sizes with 100% accuracy', () => {
    expect(report.clean.total).toBeGreaterThanOrEqual(42);
    expect(report.clean.accuracy).toBe(1);
  });

  it('keeps high accuracy under landmark noise from far hands and poor light', () => {
    expect(report.noisy.total).toBe(24);
    expect(report.noisy.accuracy).toBeGreaterThanOrEqual(0.9);
  });

  it('never confuses a closed fist with a pinch', () => {
    const fistToPinch = report.items.filter((i) => i.pose === 'closed_fist' && i.predicted === 'pinch');
    expect(fistToPinch).toHaveLength(0);
    const pinchToFist = report.items.filter((i) => i.pose === 'pinch' && i.spec.occlusion === 'none' && i.predicted === 'closed_fist');
    expect(pinchToFist).toHaveLength(0);
  });

  it('handles partial hand visibility without emitting false positive gestures', () => {
    // One hidden finger on an open palm still reads as an open palm; a hidden thumb on a fist stays a fist.
    const palmWithOneHidden = report.items.filter((i) => i.pose === 'open_palm' && ['thumb', 'index', 'ring', 'pinky'].includes(i.spec.occlusion));
    expect(palmWithOneHidden.length).toBeGreaterThan(0);
    for (const item of palmWithOneHidden) expect(item.predicted).toBe('open_palm');

    // Pinch must not be reported when the thumb or the index tip is hidden.
    const pinchHiddenThumb = report.items.find((i) => i.pose === 'pinch' && i.spec.occlusion === 'thumb');
    expect(pinchHiddenThumb?.predicted).not.toBe('pinch');
    const pinchHiddenIndex = report.items.find((i) => i.pose === 'pinch' && i.spec.occlusion === 'index');
    expect(pinchHiddenIndex?.predicted).not.toBe('pinch');
  });

  it('does not read a relaxed half-open hand as a fist', () => {
    const fixture: Fixture = relaxedHandFixture(42);
    expect(classifyFixture(fixture).gesture).toBe('none');
  });
});

describe('gesture evaluation — temporal stability and recovery', () => {
  const pose: Record<string, Pose> = { open_palm: 'open_palm', closed_fist: 'closed_fist', pinch: 'pinch', pointing: 'pointing' };
  const det = (p: Pose, handedness: 'Left' | 'Right' = 'Right', x = 0, y = 0, score = 0.95) => ({ landmarks: rawHand(p, { x, y }), handedness, score });
  const FRAME = 1000 / 24;

  it('does not flicker on single-frame misclassifications', () => {
    const p = new TrackingPipeline();
    const glitches: Pose[] = ['closed_fist', 'pinch', 'pointing', 'closed_fist', 'pinch'];
    let t = 0;
    let last: GestureName = 'none';
    let changesAfterAcquire = 0;
    let acquiredAt = -1;
    for (let f = 0; f < 110; f++) {
      const glitch: Pose | undefined = f > 12 && (f - 12) % 16 === 0 ? glitches[((f - 12) / 16) % glitches.length] : undefined;
      const frame = p.process([det(glitch ?? 'open_palm')], 1.333, t, 4, 24);
      const g: GestureName = frame.gesture;
      if (acquiredAt < 0 && g === 'open_palm') {
        acquiredAt = t;
      } else if (acquiredAt >= 0 && g !== last && g !== 'none') {
        changesAfterAcquire++;
      }
      last = g;
      t += FRAME;
    }
    expect(acquiredAt).toBeGreaterThanOrEqual(0);
    expect(changesAfterAcquire).toBe(0);
  });

  it('tracks real gesture transitions with dwell time and reports them through the interpreter', () => {
    const p = new TrackingPipeline();
    const interp = new GestureInterpreter();
    interp.reset(0);
    const sequence: Array<[Pose, number]> = [['open_palm', 600], ['closed_fist', 600], ['pointing', 600], ['open_palm', 600]];
    let t = 0;
    let started = 0;
    const starts: string[] = [];
    for (const [ps, dur] of sequence) {
      const end = t + dur;
      while (t < end) {
        const frame = p.process([det(ps)], 1.333, t, 4, 24);
        const evs = interp.ingest(frame, t);
        for (const ev of evs) if (ev.type === 'gesture_start') { started++; starts.push(ev.gesture ?? ''); }
        t += FRAME;
      }
    }
    expect(starts.filter((g) => ['open_palm', 'closed_fist', 'pointing'].includes(g))).toEqual(['open_palm', 'closed_fist', 'pointing', 'open_palm']);
    expect(started).toBeGreaterThanOrEqual(3);
  });

  it('recovers quickly after tracking loss and keeps handedness stable', () => {
    const p = new TrackingPipeline();
    let t = 0;
    for (let i = 0; i < 10; i++) { p.process([det('open_palm', 'Left', -0.4)], 1.333, t, 4, 24); t += FRAME; }
    // Lose the hand for 400 ms (longer than the 260 ms slot expiry).
    for (let i = 0; i < 10; i++) { p.process([], 1.333, t, 4, 24); t += FRAME; }
    const lostAt = t;
    let recoveredAt = -1;
    let handed: string | null = null;
    for (let i = 0; i < 12; i++) {
      const frame = p.process([det('open_palm', 'Left', -0.4)], 1.333, t, 4, 24);
      if (frame.gesture === 'open_palm' && frame.hands[0]) { recoveredAt = t; handed = frame.hands[0].handedness; break; }
      t += FRAME;
    }
    expect(recoveredAt).toBeGreaterThanOrEqual(0);
    // Recovery needs one 150 ms dwell after the hand returns; at 24 fps that is at most 5 frames.
    expect(recoveredAt - lostAt).toBeLessThanOrEqual(5 * FRAME + 1);
    expect(handed).toBe('Right'); // MediaPipe "Left" swapped to the physical right hand
  });

  it('keeps a two-hand gesture stable once acquired', () => {
    const p = new TrackingPipeline();
    let t = 0;
    let acquired = -1;
    for (let i = 0; i < 30; i++) {
      const frame = p.process([det('open_palm', 'Left', -0.6), det('open_palm', 'Right', 0.6)], 1.333, t, 4, 24);
      if (acquired < 0 && frame.gesture === 'open_two_hands') acquired = t;
      t += FRAME;
    }
    expect(acquired).toBeGreaterThan(0);
    expect(t - acquired).toBeGreaterThan(500);
  });
});

describe('gesture evaluation — motion analysis robustness', () => {
  const FRAME24 = 1000 / 24;
  const FRAME15 = 1000 / 15;

  function runSwipe(dx: number, dy: number, frameMs: number, jitter: number, seed: number): GestureName[] {
    const rng = mulberry32(seed);
    const m = new MotionAnalyzer();
    const seen: GestureName[] = [];
    const steps = Math.round(700 / frameMs);
    for (let i = 0; i < steps; i++) {
      const t = i * frameMs;
      const p = i / steps;
      const x = dx * p + (rng() - 0.5) * jitter;
      const y = dy * p + (rng() - 0.5) * jitter;
      const r = m.push(x, y, t);
      if (r.motion !== 'none') seen.push(r.motion);
    }
    return seen;
  }

  it('detects deliberate swipes in all four directions with high recall and precision', () => {
    const cases: Array<[number, number, GestureName]> = [[1.2, 0, 'move_right'], [-1.2, 0, 'move_left'], [0, 1.0, 'move_up'], [0, -1.0, 'move_down']];
    let detected = 0, wrong = 0, total = 0;
    for (const [dx, dy, expected] of cases) {
      for (const jitter of [0.005, 0.02]) {
        for (const frameMs of [FRAME24, FRAME15]) {
          for (let seed = 1; seed <= 4; seed++) {
            total++;
            const seen = runSwipe(dx, dy, frameMs, jitter, seed * 97 + total);
            if (seen.includes(expected)) detected++;
            wrong += seen.filter((g) => g !== expected && g !== 'circular').length;
          }
        }
      }
    }
    expect(detected / total).toBeGreaterThanOrEqual(0.9);
    expect(wrong).toBeLessThanOrEqual(6);
  });

  it('does not fire swipes on a stationary hand with jitter', () => {
    let falseFrames = 0, frames = 0;
    for (const jitter of [0.01, 0.02, 0.03]) {
      for (let seed = 1; seed <= 4; seed++) {
        const rng = mulberry32(seed * 31 + Math.round(jitter * 1000));
        const m = new MotionAnalyzer();
        for (let i = 0; i < 48; i++) {
          const r = m.push((rng() - 0.5) * jitter, (rng() - 0.5) * jitter, i * FRAME24);
          frames++;
          if (r.motion !== 'none') falseFrames++;
        }
      }
    }
    expect(frames).toBeGreaterThan(400);
    expect(falseFrames / frames).toBeLessThanOrEqual(0.02);
  });

  it('does not pick a swipe direction for diagonal drift', () => {
    const rng = mulberry32(7);
    const m = new MotionAnalyzer();
    const seen: string[] = [];
    for (let i = 0; i < 24; i++) {
      const p = i / 24;
      const r = m.push(0.8 * p + (rng() - 0.5) * 0.01, 0.8 * p + (rng() - 0.5) * 0.01, i * FRAME24);
      if (r.motion !== 'none') seen.push(r.motion);
    }
    expect(seen).toEqual([]);
  });

  it('detects circular motion at both 24 fps and 15 fps', () => {
    for (const frameMs of [FRAME24, FRAME15]) {
      const rng = mulberry32(11);
      const m = new MotionAnalyzer();
      let found = false;
      const steps = Math.round(900 / frameMs);
      for (let i = 0; i < steps; i++) {
        const a = (i * frameMs * 0.0045) * Math.PI * 2;
        const r = m.push(Math.cos(a) * 0.2 + (rng() - 0.5) * 0.01, Math.sin(a) * 0.2 + (rng() - 0.5) * 0.01, i * frameMs);
        if (r.motion === 'circular') found = true;
      }
      expect(found, `circular at ${Math.round(1000 / frameMs)} fps`).toBe(true);
    }
  });
});
