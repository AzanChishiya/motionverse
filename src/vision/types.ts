export type GestureName =
  | 'none'
  | 'open_palm'
  | 'closed_fist'
  | 'pinch'
  | 'pointing'
  | 'thumbs_up'
  | 'thumbs_down'
  | 'open_two_hands'
  | 'hands_together'
  | 'two_hand_pinch'
  | 'move_left'
  | 'move_right'
  | 'move_up'
  | 'move_down'
  | 'circular'
  | 'hold';

export interface Vec2 { x: number; y: number; }
export interface Vec3 { x: number; y: number; z: number; }
export interface RawLandmark { x: number; y: number; z: number; visibility?: number; }
export interface FingerStates { thumb: boolean; index: boolean; middle: boolean; ring: boolean; pinky: boolean; }
export type Handedness = 'Left' | 'Right' | 'Unknown';

/** Output of the tracking pipeline for one hand. Coordinates are in design space. */
export interface HandView {
  handedness: Handedness;
  score: number;
  /** Design-space position of the palm centre, mirrored for selfie view: x/y in [-1, 1]. */
  x: number; y: number; z: number;
  pinchX: number; pinchY: number;
  pinchRatio: number;
  gesture: GestureName;
  gestureConfidence: number;
  vx: number; vy: number; speed: number;
  extended: FingerStates;
  handSize: number;
  roll: number;
  /** Raw image-normalized landmarks (0..1) kept for skeleton overlays. */
  raw: RawLandmark[];
}

export interface GestureDetection { gesture: GestureName; confidence: number; }

export interface TrackingFrame {
  hands: HandView[];
  gesture: GestureName;
  twoHandSpread: number;
  primaryHandIndex: number;
  timestamp: number;
  inferenceMs: number;
  /** Measured inference rate (frames per second). */
  inferenceFps: number;
}
