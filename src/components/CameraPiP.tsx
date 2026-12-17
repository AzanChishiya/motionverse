import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TrackingController } from '../vision/tracking/TrackingController';
import { useTrackingSnapshot } from '../hooks/useTracking';
import { startOptionsFor } from '../hooks/useTracking';
import { useStore } from '../state/store';
import { SkeletonCanvas } from './SkeletonCanvas';
import { Icon } from './Icons';

export function trackingStatusText(snapshot: ReturnType<TrackingController['getSnapshot']>): { text: string; tone: 'ok' | 'warn' | 'busy' | 'err' | 'off' } {
  const { status, error, errorMessage, frame } = snapshot;
  if (status === 'idle' || status === 'stopped') return { text: 'Camera off', tone: 'off' };
  if (status === 'requesting-camera') return { text: 'Waiting for permission…', tone: 'busy' };
  if (status === 'loading-model') return { text: 'Loading hand model…', tone: 'busy' };
  if (status === 'error') {
    const map: Record<string, string> = {
      denied: 'Camera permission denied',
      'not-found': 'No camera found',
      busy: 'Camera is busy',
      insecure: 'HTTPS is required',
      unsupported: 'Camera not supported',
      unknown: 'Camera unavailable',
    };
    return { text: map[error ?? 'unknown'] ?? 'Camera unavailable', tone: 'err' };
  }
  if (errorMessage && !frame) return { text: 'Tracking error', tone: 'err' };
  if (!frame) return { text: 'Starting tracker…', tone: 'busy' };
  // Slow devices (software WebGL, low-end phones) can take several hundred ms per inference; keep the
  // status stable across legitimate frame gaps instead of flashing "tracking lost" between frames.
  const budget = Math.max(1200, (frame.inferenceMs || 0) * 3 + 400);
  const fresh = performance.now() - frame.timestamp < budget;
  if (!fresh) return { text: 'Tracking lost — touch still works', tone: 'warn' };
  if (frame.hands.length === 0) return { text: 'Tracker ready — show a hand', tone: 'warn' };
  return { text: `Tracking ${frame.hands.length} hand${frame.hands.length > 1 ? 's' : ''}`, tone: 'ok' };
}

function useViewport() {
  const [size, setSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  return size;
}

interface PiPProps {
  controller: TrackingController;
  hidden: boolean;
  onHiddenChange: (hidden: boolean) => void;
}

/**
 * Floating camera preview: mirrored video, skeleton overlay, drag to move, edge handle to resize,
 * minimize, hide, and camera on/off. Position and size persist through the settings store.
 */
export function CameraPiP({ controller, hidden, onHiddenChange }: PiPProps) {
  const snapshot = useTrackingSnapshot(controller);
  const mirror = useStore((s) => s.mirrorPreview);
  const previewScale = useStore((s) => s.previewScale);
  const previewPos = useStore((s) => s.previewPos);
  const setPreviewPos = useStore((s) => s.setPreviewPos);
  const setPreviewScale = useStore((s) => s.setPreviewScale);
  const trackingQuality = useStore((s) => s.trackingQuality);
  const vp = useViewport();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [liveWidth, setLiveWidth] = useState<number | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number; w: number; h: number } | null>(null);
  const resizeRef = useRef<{ pointerId: number; startX: number; startW: number } | null>(null);

  const width = liveWidth ?? Math.round(Math.min(380, Math.max(184, vp.w * previewScale)));
  const bodyHeight = Math.round(width * 0.75);
  const headerH = 38;
  const panelH = minimized ? headerH : headerH + bodyHeight + 8;
  const pad = 10;
  const freeW = Math.max(0, vp.w - width - pad * 2);
  const freeH = Math.max(0, vp.h - panelH - pad * 2);
  const pos = dragPos ?? previewPos ?? { x: 1, y: 1 };
  const left = Math.round(pad + Math.min(1, Math.max(0, pos.x)) * freeW);
  const top = Math.round(pad + Math.min(1, Math.max(0, pos.y)) * freeH);

  // Mount the controller's video element inside this panel for as long as the panel exists.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const video = controller.video;
    video.className = 'pip-video';
    host.appendChild(video);
    return () => {
      if (video.parentElement === host) host.removeChild(video);
    };
    // `hidden` must be a dependency: the host only exists while the panel is visible, so when the
    // panel appears after consent (or after "Show camera") the video has to be mounted then.
  }, [controller, minimized, hidden]);

  useEffect(() => {
    const video = controller.video;
    video.style.transform = mirror ? 'scaleX(-1)' : 'none';
    video.style.display = snapshot.status === 'running' || snapshot.status === 'requesting-camera' || snapshot.status === 'loading-model' ? 'block' : 'none';
  }, [controller, mirror, snapshot.status, minimized]);

  const status = useMemo(() => trackingStatusText(snapshot), [snapshot]);

  const toggleCamera = useCallback(() => {
    const st = controller.status;
    if (st === 'running' || st === 'requesting-camera' || st === 'loading-model') controller.stop();
    else void controller.start(startOptionsFor(trackingQuality));
  }, [controller, trackingQuality]);

  const onDragStart = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = (e.currentTarget as HTMLElement).parentElement!.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
      originX: freeW > 0 ? (rect.left - pad) / freeW : 1,
      originY: freeH > 0 ? (rect.top - pad) / freeH : 1,
      w: freeW, h: freeH,
    };
    setDragPos({ x: dragRef.current.originX, y: dragRef.current.originY });
  };
  const onDragMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const x = d.w > 0 ? Math.min(1, Math.max(0, d.originX + (e.clientX - d.startX) / d.w)) : 0;
    const y = d.h > 0 ? Math.min(1, Math.max(0, d.originY + (e.clientY - d.startY) / d.h)) : 0;
    setDragPos({ x, y });
  };
  const onDragEnd = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.type === 'pointerup' && dragPos) setPreviewPos(dragPos);
    setDragPos(null);
  };

  const onResizeStart = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    resizeRef.current = { pointerId: e.pointerId, startX: e.clientX, startW: width };
    setLiveWidth(width);
  };
  const onResizeMove = (e: React.PointerEvent) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    const next = Math.min(380, Math.max(160, r.startW + (r.startX - e.clientX)));
    setLiveWidth(next);
  };
  const onResizeEnd = (e: React.PointerEvent) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    resizeRef.current = null;
    if (liveWidth) setPreviewScale(liveWidth / vp.w);
    setLiveWidth(null);
  };

  if (hidden) return null;

  const busy = snapshot.status === 'requesting-camera' || snapshot.status === 'loading-model';
  const showVideo = snapshot.status === 'running' || busy;

  return (
    <section
      className={`pip${minimized ? ' is-min' : ''}`}
      style={{ left, top, width }}
      role="region"
      aria-label="Camera preview and tracking status"
    >
      <header
        className="pip-head"
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
        onPointerCancel={onDragEnd}
        title="Drag to move the camera preview"
      >
        <span className={`pip-dot pip-dot-${status.tone}`} aria-hidden="true" />
        <span className="pip-status" aria-live="polite" title={status.text}>{status.text}</span>
        <div className="pip-actions">
          <button type="button" className="pip-btn" onClick={toggleCamera} aria-label={showVideo ? 'Turn camera off' : 'Turn camera on'} title={showVideo ? 'Camera off' : 'Camera on'}>
            <Icon name={showVideo ? 'camera' : 'camera-off'} size={15} />
          </button>
          <button type="button" className="pip-btn" onClick={() => setMinimized((m) => !m)} aria-label={minimized ? 'Maximize camera preview' : 'Minimize camera preview'} title={minimized ? 'Maximize' : 'Minimize'}>
            <Icon name={minimized ? 'expand' : 'minus'} size={15} />
          </button>
          <button type="button" className="pip-btn" onClick={() => onHiddenChange(true)} aria-label="Hide camera preview" title="Hide preview">
            <Icon name="eye-off" size={15} />
          </button>
        </div>
      </header>

      {!minimized && (
        <div className="pip-body" style={{ height: bodyHeight }}>
          <div ref={hostRef} className="pip-video-host" />
          {showVideo && <SkeletonCanvas frame={snapshot.frame} mirrored={mirror} className="pip-skel" width={320} height={240} />}

          {(snapshot.status === 'idle' || snapshot.status === 'stopped') && (
            <div className="pip-overlay">
              <Icon name="camera-off" size={22} />
              <p>Camera is off. Touch and mouse still control the scene.</p>
              <button type="button" className="btn btn-small btn-primary" onClick={() => void controller.start(startOptionsFor(trackingQuality))}>
                Enable camera
              </button>
            </div>
          )}
          {busy && (
            <div className="pip-overlay">
              <span className="spinner" aria-hidden="true" />
              <p>{snapshot.status === 'requesting-camera' ? 'Allow camera access in your browser, then show your hand.' : 'Loading the hand tracking model…'}</p>
            </div>
          )}
          {snapshot.status === 'error' && (
            <div className="pip-overlay pip-error" role="alert">
              <Icon name="warning" size={22} />
              <p>{snapshot.errorMessage ?? status.text}</p>
              <div className="row gap-xs wrap center">
                <button type="button" className="btn btn-small btn-primary" onClick={() => void controller.retry()}>Try again</button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => onHiddenChange(true)}>Use touch controls</button>
              </div>
            </div>
          )}
        </div>
      )}

      {!minimized && (
        <div
          className="pip-resize"
          onPointerDown={onResizeStart}
          onPointerMove={onResizeMove}
          onPointerUp={onResizeEnd}
          onPointerCancel={onResizeEnd}
          role="separator"
          aria-label="Resize camera preview"
          aria-orientation="vertical"
          title="Drag to resize the preview"
        />
      )}
    </section>
  );
}
