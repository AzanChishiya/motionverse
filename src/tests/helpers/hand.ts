import type { RawLandmark } from '../../vision/types';

export type Pose = 'open_palm' | 'closed_fist' | 'pinch' | 'pointing' | 'thumbs_up' | 'thumbs_down';

interface P3 { x: number; y: number; z: number; }

/**
 * Synthetic 21-landmark hand in isotropic stage space (x right, y up, palm near the origin).
 * These are geometric fixtures for unit tests, NOT camera recordings.
 */
export function stageHand(pose: Pose, ox = 0, oy = 0): P3[] {
  const lm: P3[] = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  lm[0] = { x: 0, y: -0.5, z: 0 };
  lm[5] = { x: -0.18, y: -0.12, z: 0 };
  lm[9] = { x: -0.05, y: -0.05, z: 0 };
  lm[13] = { x: 0.08, y: -0.08, z: 0 };
  lm[17] = { x: 0.2, y: -0.14, z: 0 };

  const chains: Array<[string, number[]]> = [
    ['index', [5, 6, 7, 8]], ['middle', [9, 10, 11, 12]], ['ring', [13, 14, 15, 16]], ['pinky', [17, 18, 19, 20]],
  ];
  const isExtended = (name: string): boolean => {
    if (pose === 'open_palm') return true;
    if (pose === 'pinch' || pose === 'pointing') return name === 'index';
    return false;
  };
  for (const [name, idx] of chains) {
    const mcp = lm[idx[0]];
    if (isExtended(name)) {
      lm[idx[1]] = { x: mcp.x, y: mcp.y + 0.16, z: 0 };
      lm[idx[2]] = { x: mcp.x, y: mcp.y + 0.28, z: 0 };
      lm[idx[3]] = { x: mcp.x, y: mcp.y + 0.42, z: 0 };
    } else {
      lm[idx[1]] = { x: mcp.x, y: mcp.y + 0.1, z: 0 };
      lm[idx[2]] = { x: mcp.x + 0.06, y: mcp.y + 0.02, z: 0 };
      lm[idx[3]] = { x: mcp.x + 0.02, y: mcp.y - 0.04, z: 0 };
    }
  }

  if (pose === 'open_palm') {
    lm[1] = { x: -0.2, y: -0.32, z: 0 }; lm[2] = { x: -0.3, y: -0.2, z: 0 };
    lm[3] = { x: -0.37, y: -0.08, z: 0 }; lm[4] = { x: -0.42, y: 0.05, z: 0 };
  } else if (pose === 'pinch') {
    lm[1] = { x: -0.2, y: -0.32, z: 0 }; lm[2] = { x: -0.28, y: -0.16, z: 0 };
    lm[3] = { x: -0.3, y: 0.02, z: 0 }; lm[4] = { x: -0.26, y: 0.24, z: 0 };
  } else if (pose === 'thumbs_up') {
    lm[1] = { x: -0.2, y: -0.32, z: 0 }; lm[2] = { x: -0.26, y: -0.2, z: 0 };
    lm[3] = { x: -0.28, y: -0.06, z: 0 }; lm[4] = { x: -0.3, y: 0.12, z: 0 };
  } else if (pose === 'thumbs_down') {
    lm[1] = { x: -0.2, y: -0.32, z: 0 }; lm[2] = { x: -0.26, y: 0.0, z: 0 };
    lm[3] = { x: -0.28, y: -0.14, z: 0 }; lm[4] = { x: -0.3, y: -0.32, z: 0 };
  } else {
    lm[1] = { x: -0.2, y: -0.32, z: 0 }; lm[2] = { x: -0.24, y: -0.2, z: 0 };
    lm[3] = { x: -0.2, y: -0.12, z: 0 }; lm[4] = { x: -0.12, y: -0.16, z: 0 };
  }

  return lm.map((p) => ({ x: p.x + ox, y: p.y + oy, z: p.z }));
}

/** Convert stage-space landmarks back into raw image-normalized coordinates (unmirrored camera frame). */
export function toRaw(stage: P3[], aspect = 1): RawLandmark[] {
  return stage.map((p) => ({
    x: 0.5 - p.x / (2 * aspect),
    y: 0.5 - p.y / 2,
    z: -p.z / 2,
  }));
}

export function rawHand(pose: Pose, opts: { x?: number; y?: number; aspect?: number } = {}): RawLandmark[] {
  const aspect = opts.aspect ?? 1;
  return toRaw(stageHand(pose, opts.x ?? 0, opts.y ?? 0), aspect);
}
