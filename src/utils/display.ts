import type { GestureName } from '../vision/types';
import { detectDeviceTier, readDeviceEnvironment, type DeviceEnvironment, type QualityOptions, type QualityTier } from '../engine/performance/quality';
import type { GraphicsSetting } from '../state/store';

const LABELS: Record<GestureName, string> = {
  none: 'No gesture',
  open_palm: 'Open palm',
  closed_fist: 'Closed fist',
  pinch: 'Pinch',
  pointing: 'Pointing',
  thumbs_up: 'Thumbs up',
  thumbs_down: 'Thumbs down',
  open_two_hands: 'Two hands open',
  hands_together: 'Hands together',
  two_hand_pinch: 'Two-hand pinch',
  move_left: 'Swipe left',
  move_right: 'Swipe right',
  move_up: 'Swipe up',
  move_down: 'Swipe down',
  circular: 'Circular motion',
  hold: 'Hold',
};

export function gestureLabel(g: GestureName): string {
  return LABELS[g] ?? g.replace(/_/g, ' ');
}

export function qualityOptionsFrom(s: { particleDensity: number; performanceMode: boolean; reducedMotion: boolean }): QualityOptions {
  return { particleDensity: s.particleDensity, performanceMode: s.performanceMode, reducedMotion: s.reducedMotion };
}

export function autoTierFor(env: DeviceEnvironment = readDeviceEnvironment()): QualityTier {
  return detectDeviceTier(env);
}

export function resolveTier(graphics: GraphicsSetting, autoTier: QualityTier): QualityTier {
  return graphics === 'auto' ? autoTier : graphics;
}

export const TIER_LABELS: Record<QualityTier, string> = {
  low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra',
};
