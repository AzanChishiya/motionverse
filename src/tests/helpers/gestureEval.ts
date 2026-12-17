import type { RawLandmark } from '../../vision/types';
import { analyzeHand } from '../../vision/landmarks/fingers';
import { classifyHand } from '../../vision/gestures/classify';
import { toStageLandmarks } from '../../vision/landmarks/normalize';
import { stageHand, toRaw, type Pose } from './hand';

/**
 * Gesture evaluation framework.
 * Builds deterministic synthetic landmark fixtures that vary hand size, camera distance proxy
 * (scale + landmark noise), aspect ratio, roll and finger occlusion, then scores the real
 * classifier. All fixtures are generated from geometry — none come from camera recordings.
 */

export interface StagePoint { x: number; y: number; z: number; }

export type Occlusion = 'none' | 'thumb' | 'index' | 'ring' | 'pinky' | 'ring+pinky';

export interface FixtureSpec {
  scale: number;
  /** Landmark noise as a fraction of palm size (approximates MediaPipe jitter in poor light / far hands). */
  noise: number;
  aspect: number;
  rollDeg: number;
  occlusion: Occlusion;
}

export interface Fixture {
  id: string;
  pose: Pose;
  spec: FixtureSpec;
  raw: RawLandmark[];
  aspect: number;
}

const CHAINS: Record<Exclude<Occlusion, 'none' | 'ring+pinky'>, number[]> = {
  thumb: [1, 2, 3, 4],
  index: [5, 6, 7, 8],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
};

/** Deterministic PRNG so evaluation runs are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u = Math.max(1e-9, rng());
  const v = Math.max(1e-9, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function transformHand(pose: Pose, spec: FixtureSpec, rng: () => number, ox = 0, oy = 0): StagePoint[] {
  const base = stageHand(pose, 0, 0);
  const rad = (spec.rollDeg * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  // Rotate around the wrist so hand size and pose stay intact.
  const wx = base[0].x, wy = base[0].y;
  const pts = base.map((p) => {
    const dx = p.x - wx, dy = p.y - wy;
    return { x: wx + dx * cos - dy * sin, y: wy + dx * sin + dy * cos, z: p.z };
  });

  // Occlude fingers by collapsing their joints onto the knuckle (simulates being hidden behind the palm).
  const collapse = (finger: number[]) => {
    const mcp = pts[finger[0]];
    for (let i = 1; i < finger.length; i++) {
      pts[finger[i]] = { x: mcp.x + 0.004 * i, y: mcp.y - 0.004 * i, z: mcp.z };
    }
  };
  if (spec.occlusion === 'ring+pinky') { collapse(CHAINS.ring); collapse(CHAINS.pinky); }
  else if (spec.occlusion !== 'none') collapse(CHAINS[spec.occlusion]);

  // Palm size reference for noise scaling (wrist → middle MCP in the fixture).
  const palm = Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y);
  // Noise is a fraction of the hand's own palm size, so a small far hand gets proportional jitter.
  const sigma = spec.noise * palm * spec.scale;
  return pts.map((p) => ({
    x: (p.x - wx) * spec.scale + wx + ox + (spec.noise > 0 ? gaussian(rng) * sigma : 0),
    y: (p.y - wy) * spec.scale + wy + oy + (spec.noise > 0 ? gaussian(rng) * sigma : 0),
    z: p.z * spec.scale + (spec.noise > 0 ? gaussian(rng) * sigma * 0.5 : 0),
  }));
}

export function makeFixture(pose: Pose, spec: FixtureSpec, seed: number, ox = 0, oy = 0): Fixture {
  const rng = mulberry32(seed);
  const stage = transformHand(pose, spec, rng, ox, oy);
  return {
    id: `${pose}·s${spec.scale}·n${spec.noise}·a${spec.aspect}·r${spec.rollDeg}·${spec.occlusion}`,
    pose,
    spec,
    raw: toRaw(stage, spec.aspect),
    aspect: spec.aspect,
  };
}

export function classifyFixture(f: Fixture, pinchThreshold = 0.32): { gesture: string; confidence: number } {
  const stage = toStageLandmarks(f.raw, f.aspect, true);
  return classifyHand(analyzeHand(stage), pinchThreshold);
}

export interface ScoredFixture {
  id: string;
  pose: Pose;
  spec: FixtureSpec;
  expected: string;
  predicted: string;
  confidence: number;
  correct: boolean;
}

/** Expected class for a fixture. Occluded fingers are annotated explicitly. */
function expectedFor(pose: Pose, occ: Occlusion): string {
  if (occ === 'none') return pose;
  if (pose === 'open_palm') {
    // One hidden finger: still an open palm. Two hidden fingers (ring+pinky) leaves 2 extended → no class.
    if (occ === 'ring+pinky') return 'none';
    if (occ === 'thumb') return 'open_palm';
    return 'open_palm';
  }
  if (pose === 'closed_fist') return 'closed_fist';
  // Pinch survives a hidden ring/pinky finger: the index still reaches forward past the curled hand.
  if (pose === 'pinch' && (occ === 'ring' || occ === 'pinky' || occ === 'ring+pinky')) return 'pinch';
  // A hidden thumb or index tip removes the pinch evidence entirely; the classifier must not emit pinch.
  return 'unclassifiable';
}

const BASE_SPECS: FixtureSpec[] = [
  { scale: 1.0, noise: 0.0, aspect: 1.333, rollDeg: 0, occlusion: 'none' },
  { scale: 0.55, noise: 0.0, aspect: 1.333, rollDeg: 0, occlusion: 'none' },   // far hand
  { scale: 1.8, noise: 0.0, aspect: 1.333, rollDeg: 0, occlusion: 'none' },    // close hand
  { scale: 1.0, noise: 0.0, aspect: 1.778, rollDeg: 0, occlusion: 'none' },    // 16:9 camera
  { scale: 1.0, noise: 0.0, aspect: 0.75, rollDeg: 0, occlusion: 'none' },     // portrait camera
  { scale: 1.0, noise: 0.0, aspect: 1.333, rollDeg: 12, occlusion: 'none' },
  { scale: 1.0, noise: 0.0, aspect: 1.333, rollDeg: -12, occlusion: 'none' },
];

const NOISY_SPECS: FixtureSpec[] = [
  { scale: 0.7, noise: 0.04, aspect: 1.333, rollDeg: 0, occlusion: 'none' },
  { scale: 1.0, noise: 0.05, aspect: 1.333, rollDeg: 0, occlusion: 'none' },
  { scale: 1.0, noise: 0.07, aspect: 1.778, rollDeg: 5, occlusion: 'none' },
  { scale: 0.55, noise: 0.05, aspect: 1.333, rollDeg: -6, occlusion: 'none' },
];

const OCCLUSION_SPECS: FixtureSpec[] = [
  { scale: 1.0, noise: 0.02, aspect: 1.333, rollDeg: 0, occlusion: 'thumb' },
  { scale: 1.0, noise: 0.02, aspect: 1.333, rollDeg: 0, occlusion: 'index' },
  { scale: 1.0, noise: 0.02, aspect: 1.333, rollDeg: 0, occlusion: 'ring' },
  { scale: 1.0, noise: 0.02, aspect: 1.333, rollDeg: 0, occlusion: 'pinky' },
  { scale: 1.0, noise: 0.02, aspect: 1.333, rollDeg: 0, occlusion: 'ring+pinky' },
];

const POSES: Pose[] = ['open_palm', 'closed_fist', 'pinch', 'pointing', 'thumbs_up', 'thumbs_down'];

export interface EvalReport {
  clean: { total: number; correct: number; accuracy: number };
  noisy: { total: number; correct: number; accuracy: number };
  occlusion: { total: number; correct: number; accuracy: number };
  matrix: Record<string, Record<string, number>>;
  items: ScoredFixture[];
  failures: ScoredFixture[];
}

function scoreGroup(fixtures: Fixture[]): { total: number; correct: number; items: ScoredFixture[] } {
  const items: ScoredFixture[] = [];
  for (const f of fixtures) {
    const out = classifyFixture(f);
    const expected = expectedFor(f.pose, f.spec.occlusion);
    const scored: ScoredFixture = {
      id: f.id, pose: f.pose, spec: f.spec, expected, predicted: out.gesture,
      confidence: Number(out.confidence.toFixed(3)), correct: expected === out.gesture,
    };
    if (expected === 'unclassifiable') scored.correct = out.gesture !== 'pinch'; // must not emit pinch when thumb/index hidden
    // Occlusion items are evaluated in their own group; matrix/failures use the annotation above.
    items.push(scored);
  }
  return { total: items.length, correct: items.filter((i) => i.correct).length, items };
}

export function runGestureEvaluation(): EvalReport {
  let seed = 0x5eed;
  const build = (specs: FixtureSpec[], poses: Pose[]) =>
    specs.flatMap((spec) => poses.map((pose) => makeFixture(pose, spec, seed++)));

  const cleanG = scoreGroup(build(BASE_SPECS, POSES));
  const noisyG = scoreGroup(build(NOISY_SPECS, POSES));
  const occG = scoreGroup(build(OCCLUSION_SPECS, POSES));

  const matrix: Record<string, Record<string, number>> = {};
  for (const item of [...cleanG.items, ...noisyG.items]) {
    if (item.expected === 'unclassifiable') continue;
    matrix[item.expected] ??= {};
    matrix[item.expected][item.predicted] = (matrix[item.expected][item.predicted] ?? 0) + 1;
  }
  const items = [...cleanG.items, ...noisyG.items, ...occG.items];
  return {
    clean: { total: cleanG.total, correct: cleanG.correct, accuracy: cleanG.correct / cleanG.total },
    noisy: { total: noisyG.total, correct: noisyG.correct, accuracy: noisyG.correct / noisyG.total },
    occlusion: { total: occG.total, correct: occG.correct, accuracy: occG.correct / occG.total },
    matrix,
    items,
    failures: items.filter((i) => !i.correct),
  };
}

/** A relaxed hand with half-curled fingers (not a fist, not an open palm) should not trigger a gesture. */
export function relaxedHandFixture(seed: number): Fixture {
  const rng = mulberry32(seed);
  const base = stageHand('closed_fist', 0, 0);
  // Extend the fingers partway: beyond the knuckle but with bent joints, like a resting half-open hand.
  const chains: Array<[number, number, number, number]> = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  const pts = base.map((p) => ({ ...p }));
  for (const [mcp, pip, dip, tip] of chains) {
    const m = pts[mcp];
    // Fingers reach past the knuckle but curl sideways at the joints (like a resting, half-open hand).
    pts[pip] = { x: m.x + 0.02, y: m.y + 0.13, z: 0 };
    pts[dip] = { x: m.x + 0.09, y: m.y + 0.2, z: 0 };
    pts[tip] = { x: m.x + 0.2, y: m.y + 0.17, z: 0 };
  }
  const palm = Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y);
  const sigma = 0.03 * palm;
  const noisy = pts.map((p) => ({ x: p.x + gaussian(rng) * sigma, y: p.y + gaussian(rng) * sigma, z: p.z }));
  const spec: FixtureSpec = { scale: 1, noise: 0.03, aspect: 1.333, rollDeg: 0, occlusion: 'none' };
  return { id: 'relaxed_half_open', pose: 'closed_fist', spec, raw: toRaw(noisy, spec.aspect), aspect: spec.aspect };
}
