import { useEffect, useRef, useSyncExternalStore } from 'react';
import { TrackingController, type TrackingSnapshot, type TrackingStartOptions } from '../vision/tracking/TrackingController';
import { TRACKING_PRESETS, type TrackingQuality } from '../state/store';

/** Capture size and detection rate for a tracking quality setting. */
export function startOptionsFor(quality: TrackingQuality): TrackingStartOptions {
  const p = TRACKING_PRESETS[quality] ?? TRACKING_PRESETS.medium;
  return { fps: p.fps, width: p.width, height: p.height };
}

/** Create a tracking controller for the lifetime of the calling page and dispose it on unmount. */
export function useTrackingController(): TrackingController {
  const ref = useRef<TrackingController | null>(null);
  if (!ref.current) ref.current = new TrackingController();
  useEffect(() => {
    const controller = ref.current;
    return () => { controller?.dispose(); };
  }, []);
  return ref.current;
}

/** Subscribe a component to controller snapshots (status, latest tracking frame). */
export function useTrackingSnapshot(controller: TrackingController): TrackingSnapshot {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}
