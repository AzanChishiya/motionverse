import { clamp01 } from '../vision/landmarks/normalize';
import type { ExperienceInput, InteractionEvent, KeyState, PointerState } from '../engine/types';
import { createEmptyInput } from '../engine/types';
import type { GestureName, HandView, TrackingFrame } from '../vision/types';

export interface AssembleParams {
  frame: TrackingFrame | null;
  nowMs: number;
  events: InteractionEvent[];
  pointer: PointerState;
  keys: KeyState;
  dt: number;
  hold: number;
  scale: number;
  zoomDelta: number;
  aspect: number;
  trackingActive: boolean;
  staleMs?: number;
}

export const FRAME_STALE_MS = 700;

export function isFrameFresh(frame: TrackingFrame | null, nowMs: number, staleMs = FRAME_STALE_MS): boolean {
  return frame !== null && nowMs - frame.timestamp <= staleMs;
}

/**
 * Combine tracked hands, the hold-charge value and pointer/keyboard fallbacks into one
 * frame input. Hands take priority; when no fresh hand data exists, pointer and keys drive.
 */
export function assembleInput(p: AssembleParams): ExperienceInput {
  const input = createEmptyInput();
  input.aspect = p.aspect;
  // On slow devices one inference can take longer than the default stale window. Scale the window
  // with the measured inference time so hand control does not drop out between legitimate frames.
  const adaptiveMs = p.frame ? Math.max(p.staleMs ?? FRAME_STALE_MS, 700 + (p.frame.inferenceMs || 0) * 3) : p.staleMs ?? FRAME_STALE_MS;
  const fresh = p.trackingActive && isFrameFresh(p.frame, p.nowMs, adaptiveMs);
  const hands: HandView[] = fresh && p.frame ? p.frame.hands : [];
  const gesture: GestureName = fresh && p.frame ? p.frame.gesture : 'none';
  const spread = fresh && p.frame ? p.frame.twoHandSpread : 0;

  const rawIndex = fresh && p.frame ? p.frame.primaryHandIndex : 0;
  const primary = hands.length > 0 ? hands[Math.min(rawIndex, hands.length - 1)] ?? hands[0] : null;

  input.hands = hands;
  input.primaryHand = primary;
  input.gesture = gesture;
  input.twoHandSpread = spread;
  input.tracking = fresh;
  input.hold = fresh ? clamp01(p.hold) : 0;
  input.events = p.events;
  input.pointer = p.pointer;
  input.keys = p.keys;

  const pointer = p.pointer;
  const keys = p.keys;
  const usingHands = hands.length > 0;
  const pinching = gesture === 'pinch' || gesture === 'two_hand_pinch';
  input.active = usingHands || pointer.inside || pointer.down;

  if (usingHands && primary) {
    const grab = pinching || primary.gesture === 'pinch';
    input.pinchX = grab ? primary.pinchX : primary.x;
    input.pinchY = grab ? primary.pinchY : primary.y;
    input.x = input.pinchX;
    input.y = input.pinchY;
    input.pinch = pinching ? 1 : 0;
  } else if (pointer.inside || pointer.down) {
    input.x = pointer.x;
    input.y = pointer.y;
    input.pinchX = pointer.x;
    input.pinchY = pointer.y;
    input.pinch = pointer.down ? 1 : 0;
  }

  const expandGesture = gesture === 'open_palm' || gesture === 'open_two_hands';
  const contractGesture = gesture === 'closed_fist' || gesture === 'hands_together';
  input.expand = expandGesture || keys.expand ? 1 : 0;
  input.contract = contractGesture || keys.contract ? 1 : 0;

  let rotate = 0;
  let elevate = 0;
  if (gesture === 'move_left') rotate -= 2.4 * p.dt;
  if (gesture === 'move_right') rotate += 2.4 * p.dt;
  if (gesture === 'circular') rotate += 2.8 * p.dt;
  if (keys.left) rotate -= 1.8 * p.dt;
  if (keys.right) rotate += 1.8 * p.dt;
  if (pointer.touchCount >= 2) rotate += pointer.dx * 2.2;
  else if (pointer.down) rotate += pointer.dx * 2.2;

  if (gesture === 'move_up') elevate += 1.4 * p.dt;
  if (gesture === 'move_down') elevate -= 1.4 * p.dt;
  if (keys.up) elevate += 1.2 * p.dt;
  if (keys.down) elevate -= 1.2 * p.dt;

  input.rotateDelta = rotate;
  input.elevateDelta = elevate;
  input.scale = p.scale;
  input.zoomDelta = p.zoomDelta + pointer.wheel * 0.001;
  return input;
}
