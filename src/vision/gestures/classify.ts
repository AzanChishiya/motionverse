import type { GestureDetection } from '../types';
import type { HandAnalysis } from '../landmarks/fingers';
import { clamp01 } from '../landmarks/normalize';

/**
 * Classify one hand from its geometric analysis.
 * Priority: pinch -> thumb gestures / fist -> pointing -> open palm.
 * Confidence is derived from landmark geometry only; the tracker multiplies it by detector confidence.
 */
export function classifyHand(f: HandAnalysis, pinchThreshold = 0.32): GestureDetection {
  const e = f.extended;
  const nonThumb = Number(e.index) + Number(e.middle) + Number(e.ring) + Number(e.pinky);
  const foldedNearPalm = Math.max(...f.fingerReach) < 1.22;

  // Pinch needs the index to still reach past the curled ring finger. A closed fist with the thumb
  // resting on the index finger also has a tiny thumb-index gap, so the ratio prevents that false pinch.
  if (f.pinchRatio < pinchThreshold && f.indexReach > 0.95 && f.indexOverRing > 1.08) {
    return { gesture: 'pinch', confidence: clamp01(0.62 + 0.38 * (1 - f.pinchRatio / pinchThreshold)) };
  }
  if (nonThumb === 0) {
    if (e.thumb && f.thumbDirection > 0.22) {
      return { gesture: 'thumbs_up', confidence: clamp01(0.6 + Math.abs(f.thumbDirection) * 0.4) };
    }
    if (e.thumb && f.thumbDirection < -0.22) {
      return { gesture: 'thumbs_down', confidence: clamp01(0.6 + Math.abs(f.thumbDirection) * 0.4) };
    }
    // Only a fist when the fingertips are actually folded against the palm. A relaxed hand with
    // half-curled fingers keeps its tips far from the wrist and must not read as a fist.
    if (foldedNearPalm) {
      return { gesture: 'closed_fist', confidence: 0.92 };
    }
    return { gesture: 'none', confidence: 0 };
  }
  if (e.index && !e.middle && !e.ring && !e.pinky) {
    return { gesture: 'pointing', confidence: 0.9 };
  }
  if (nonThumb === 4) {
    return { gesture: 'open_palm', confidence: e.thumb ? 0.97 : 0.82 };
  }
  // Open palm with one finger curled or occluded (common with the pinky or under uneven lighting).
  // At least three non-thumb fingers must be clearly extended; the thumb may be tucked or noisy.
  if (nonThumb >= 3) {
    return { gesture: 'open_palm', confidence: e.thumb ? 0.82 : 0.72 };
  }
  return { gesture: 'none', confidence: 0 };
}
