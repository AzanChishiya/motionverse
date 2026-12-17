import type { FingerStates, Vec2, Vec3 } from '../types';

export function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Angle ABC in radians at vertex b. */
export function angleAt(a: Vec3, b: Vec3, c: Vec3): number {
  const v1x = a.x - b.x, v1y = a.y - b.y, v1z = a.z - b.z;
  const v2x = c.x - b.x, v2y = c.y - b.y, v2z = c.z - b.z;
  const l1 = Math.hypot(v1x, v1y, v1z);
  const l2 = Math.hypot(v2x, v2y, v2z);
  if (l1 < 1e-6 || l2 < 1e-6) return 0;
  const cos = (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2);
  return Math.acos(Math.min(1, Math.max(-1, cos)));
}

export interface HandAnalysis {
  extended: FingerStates;
  pinchRatio: number;
  palmSize: number;
  palm: Vec2;
  pinch: Vec2;
  roll: number;
  /** (thumb tip y - thumb MCP y) / palm size. Positive means thumb points up. */
  thumbDirection: number;
  /** Reach of the index finger tip from the wrist, relative to the index MCP distance. */
  indexReach: number;
  /**
   * Wrist→tip distance divided by wrist→MCP distance for [index, middle, ring, pinky].
   * Extended fingers sit well above 1.25; folded fingers drop near or below 1.0 regardless of hand size.
   */
  fingerReach: [number, number, number, number];
  /** Index tip distance from the wrist divided by the ring tip distance. Pinch pushes the index forward. */
  indexOverRing: number;
}

const FINGER_CHAINS: Array<[number, number, number, number]> = [
  [5, 6, 7, 8],     // index
  [9, 10, 11, 12],  // middle
  [13, 14, 15, 16], // ring
  [17, 18, 19, 20], // pinky
];

/**
 * Geometric analysis of 21 stage-space landmarks.
 * A finger is extended when its joints are straight and its tip reaches beyond its knuckle.
 * Every measure is a ratio of landmark distances, so it does not depend on hand size,
 * camera distance or image aspect ratio.
 */
export function analyzeHand(lm: Vec3[]): HandAnalysis {
  if (lm.length < 21) throw new Error('analyzeHand expects 21 landmarks');
  const wrist = lm[0];
  const middleMcp = lm[9];
  const palmSize = Math.max(1e-4, dist3(wrist, middleMcp));

  const cx = (lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5;
  const cy = (lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5;

  const fingerReach = FINGER_CHAINS.map(([mcp, pip, dip, tip]) => {
    return dist3(wrist, lm[tip]) / Math.max(1e-4, dist3(wrist, lm[mcp]));
  }) as [number, number, number, number];

  const ext = FINGER_CHAINS.map(([mcp, pip, dip, tip], i) => {
    // Two complementary straightness checks: chain compactness (tip-to-knuckle chord vs. joint path)
    // survives landmark jitter better, while the joint-angle test tolerates a gentle fingertip bend.
    const chain = dist3(lm[mcp], lm[tip]) / Math.max(
      1e-4,
      dist3(lm[mcp], lm[pip]) + dist3(lm[pip], lm[dip]) + dist3(lm[dip], lm[tip]),
    );
    const jointStraight = angleAt(lm[mcp], lm[pip], lm[dip]) > 2.35 && angleAt(lm[pip], lm[dip], lm[tip]) > 2.35;
    return fingerReach[i] > 1.25 && (jointStraight || chain > 0.94);
  });

  const indexReach = dist3(wrist, lm[8]) / Math.max(1e-4, dist3(wrist, lm[9]));
  const pinchRatio = dist3(lm[4], lm[8]) / palmSize;
  const indexOverRing = dist3(wrist, lm[8]) / Math.max(1e-4, dist3(wrist, lm[16]));

  const thumbStraight = angleAt(lm[2], lm[3], lm[4]) > 2.2;
  const thumbSpread = dist3(lm[4], lm[5]) / palmSize;
  const thumb = thumbStraight && thumbSpread > 0.4;

  return {
    extended: { thumb, index: ext[0], middle: ext[1], ring: ext[2], pinky: ext[3] },
    pinchRatio,
    palmSize,
    palm: { x: cx, y: cy },
    pinch: { x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 },
    roll: Math.atan2(lm[5].y - lm[17].y, lm[5].x - lm[17].x),
    thumbDirection: (lm[4].y - lm[2].y) / palmSize,
    indexReach,
    fingerReach,
    indexOverRing,
  };
}
