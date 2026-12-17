import type * as THREE from 'three';
import type { GestureName, HandView } from '../vision/types';
import type { QualityProfile } from './performance/quality';
import type { AudioEngine } from './audio/AudioEngine';

export type { QualityProfile, QualityTier } from './performance/quality';

export interface PointerState {
  /** Design-space pointer position, x/y in [-1, 1]. */
  x: number;
  y: number;
  /** Pointer delta since the previous frame, design units. */
  dx: number;
  dy: number;
  down: boolean;
  inside: boolean;
  /** Accumulated wheel delta since the previous frame. */
  wheel: number;
  touchCount: number;
}

export interface KeyState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  expand: boolean;
  contract: boolean;
  confirm: boolean;
  cancel: boolean;
}

export type InteractionEventType =
  | 'gesture_start'
  | 'gesture_end'
  | 'hold_release'
  | 'pinch_start'
  | 'pinch_end'
  | 'point_start'
  | 'confirm'
  | 'cancel'
  | 'swipe'
  | 'click';

export interface InteractionEvent {
  type: InteractionEventType;
  gesture?: GestureName;
  x?: number;
  y?: number;
  charge?: number;
}

export interface ExperienceInput {
  hands: HandView[];
  primaryHand: HandView | null;
  gesture: GestureName;
  twoHandSpread: number;
  /** True while the camera tracker is producing fresh frames. */
  tracking: boolean;
  /** True when a hand or the pointer can drive the scene. */
  active: boolean;
  /** Interaction point, design space [-1, 1]. Follows the pinch point while pinching. */
  x: number;
  y: number;
  /** Analog grab strength 0..1. */
  pinch: number;
  pinchX: number;
  pinchY: number;
  /** 0..1 expansion / contraction pressure from gestures and keyboard. */
  expand: number;
  contract: number;
  /** Rotation and elevation deltas to apply this frame (radians / design units). */
  rotateDelta: number;
  elevateDelta: number;
  /** Smoothed scale target (two-hand spread, wheel, pinch zoom, keyboard). */
  scale: number;
  zoomDelta: number;
  /** Hold-to-charge value 0..1 for the active gesture. */
  hold: number;
  events: InteractionEvent[];
  pointer: PointerState;
  keys: KeyState;
  aspect: number;
}

export interface ExperienceContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer | null;
  quality: QualityProfile;
  audio: AudioEngine;
  id: string;
  width: number;
  height: number;
}

export interface Experience {
  id: string;
  mount(ctx: ExperienceContext): void;
  update(input: ExperienceInput, dt: number): void;
  handleGesture?(gesture: GestureName, event: InteractionEvent, input: ExperienceInput): void;
  handleTouch?(pointer: PointerState): void;
  resize(width: number, height: number): void;
  pause?(): void;
  resume?(): void;
  dispose(): void;
}

export type ExperienceFactory = (ctx: ExperienceContext) => Experience;

export function createEmptyPointer(): PointerState {
  return { x: 0, y: 0, dx: 0, dy: 0, down: false, inside: false, wheel: 0, touchCount: 0 };
}

export function createEmptyKeys(): KeyState {
  return { left: false, right: false, up: false, down: false, expand: false, contract: false, confirm: false, cancel: false };
}

export function createEmptyInput(): ExperienceInput {
  return {
    hands: [],
    primaryHand: null,
    gesture: 'none',
    twoHandSpread: 0,
    tracking: false,
    active: false,
    x: 0,
    y: 0,
    pinch: 0,
    pinchX: 0,
    pinchY: 0,
    expand: 0,
    contract: 0,
    rotateDelta: 0,
    elevateDelta: 0,
    scale: 1,
    zoomDelta: 0,
    hold: 0,
    events: [],
    pointer: createEmptyPointer(),
    keys: createEmptyKeys(),
    aspect: 1,
  };
}
