import type { InteractionEvent } from '../engine/types';
import type { GestureName, TrackingFrame } from '../vision/types';

export interface InterpreterOptions {
  /** Time a gesture must be held before hold-charge begins. */
  holdMs?: number;
  /** Time from charge start (after holdMs) until full charge. */
  chargeMs?: number;
}

const CHARGEABLE: GestureName[] = ['closed_fist', 'open_palm', 'pinch', 'pointing', 'thumbs_up'];

/**
 * Turns tracked gesture frames into discrete interaction events and hold-charge progress.
 * It never invents gestures: every event derives from a stabilized tracked gesture.
 */
export class GestureInterpreter {
  private current: GestureName = 'none';
  private pinching = false;
  private pointing = false;
  private holdGesture: GestureName = 'none';
  private holdStart = 0;
  private holdMs: number;
  private chargeMs: number;
  holdCharge = 0;

  constructor(opts: InterpreterOptions = {}) {
    this.holdMs = opts.holdMs ?? 500;
    this.chargeMs = opts.chargeMs ?? 900;
  }

  reset(nowMs = 0): void {
    this.current = 'none';
    this.pinching = false;
    this.pointing = false;
    this.holdGesture = 'none';
    this.holdStart = nowMs;
    this.holdCharge = 0;
  }

  get activeGesture(): GestureName {
    return this.current;
  }

  ingest(frame: TrackingFrame, nowMs: number): InteractionEvent[] {
    const events: InteractionEvent[] = [];
    const next = frame.gesture;
    const primary = frame.hands[frame.primaryHandIndex] ?? frame.hands[0] ?? null;
    const px = primary?.x;
    const py = primary?.y;

    if (next !== this.current) {
      const prev = this.current;
      // Finish an in-progress charged hold before reporting the transition.
      if (this.holdGesture !== 'none' && this.holdGesture !== next && this.holdCharge >= 0.55) {
        events.push({ type: 'hold_release', gesture: this.holdGesture, charge: this.holdCharge, x: px, y: py });
      }
      if (prev !== 'none') events.push({ type: 'gesture_end', gesture: prev });
      if (next !== 'none') {
        events.push({ type: 'gesture_start', gesture: next, x: px, y: py });
        if (next === 'thumbs_up') events.push({ type: 'confirm', gesture: next, x: px, y: py });
        if (next === 'thumbs_down') events.push({ type: 'cancel', gesture: next, x: px, y: py });
        if (next === 'move_left' || next === 'move_right' || next === 'move_up' || next === 'move_down' || next === 'circular') {
          events.push({ type: 'swipe', gesture: next, x: px, y: py });
        }
      }
      this.current = next;
      if (next !== this.holdGesture) {
        this.holdGesture = 'none';
        this.holdCharge = 0;
      }
    }

    const nowPinch = next === 'pinch' || next === 'two_hand_pinch';
    if (nowPinch !== this.pinching) {
      this.pinching = nowPinch;
      if (nowPinch) events.push({ type: 'pinch_start', gesture: next, x: primary?.pinchX ?? px, y: primary?.pinchY ?? py });
      else events.push({ type: 'pinch_end', x: primary?.pinchX ?? px, y: primary?.pinchY ?? py });
    }

    const nowPoint = next === 'pointing';
    if (nowPoint && !this.pointing) events.push({ type: 'point_start', x: px, y: py });
    this.pointing = nowPoint;

    if (next !== 'none' && CHARGEABLE.includes(next)) {
      if (this.holdGesture !== next) {
        this.holdGesture = next;
        this.holdStart = nowMs;
      }
      const held = nowMs - this.holdStart;
      this.holdCharge = Math.min(1, Math.max(0, (held - this.holdMs) / this.chargeMs));
    } else if (this.holdGesture !== 'none') {
      if (this.holdCharge >= 0.55) {
        events.push({ type: 'hold_release', gesture: this.holdGesture, charge: this.holdCharge, x: px, y: py });
      }
      this.holdGesture = 'none';
      this.holdCharge = 0;
    }

    return events;
  }
}
