import { useEffect, useRef, useState } from 'react';
import { SiteHeader, SiteFooter } from '../components/SiteChrome';
import { SkeletonCanvas } from '../components/SkeletonCanvas';
import { CalibrationWizard } from '../components/CalibrationWizard';
import { Icon } from '../components/Icons';
import { useTrackingController, useTrackingSnapshot, startOptionsFor } from '../hooks/useTracking';
import { TRACKING_PRESETS, useStore } from '../state/store';
import { GestureInterpreter } from '../interaction/GestureInterpreter';
import { trackingStatusText } from '../components/CameraPiP';
import { gestureLabel } from '../utils/display';
import type { GestureName } from '../vision/types';

interface HistoryEntry {
  id: number;
  time: string;
  gesture: GestureName;
  confidence: number;
  hand: string;
}

const LM_ROWS: Array<[number, string]> = [
  [0, 'Wrist'], [4, 'Thumb tip'], [8, 'Index tip'], [12, 'Middle tip'], [16, 'Ring tip'], [20, 'Pinky tip'],
  [5, 'Index knuckle'], [9, 'Middle knuckle'], [13, 'Ring knuckle'], [17, 'Pinky knuckle'],
];

export function PlaygroundPage() {
  const controller = useTrackingController();
  const snapshot = useTrackingSnapshot(controller);
  const videoHostRef = useRef<HTMLDivElement | null>(null);
  const interpreterRef = useRef(new GestureInterpreter());
  const lastTsRef = useRef(-1);
  const seqRef = useRef(0);

  const trackingQuality = useStore((s) => s.trackingQuality);
  const mirror = useStore((s) => s.mirrorPreview);
  const calibration = useStore((s) => s.calibration);
  const calibrated = useStore((s) => s.calibrated);
  const [calibrating, setCalibrating] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  // Mount the shared video element inside the stage for as long as this page is open.
  useEffect(() => {
    const host = videoHostRef.current;
    if (!host) return;
    const video = controller.video;
    video.className = 'pg-video';
    host.appendChild(video);
    return () => {
      if (video.parentElement === host) host.removeChild(video);
    };
  }, [controller]);

  useEffect(() => {
    const video = controller.video;
    video.style.transform = mirror ? 'scaleX(-1)' : 'none';
  }, [controller, mirror, snapshot.status]);

  useEffect(() => {
    controller.setCalibration(calibration);
  }, [calibration, controller]);

  useEffect(() => {
    controller.setFps(TRACKING_PRESETS[trackingQuality].fps);
  }, [trackingQuality, controller]);

  const frame = snapshot.frame;

  // Record gesture transitions from the live interpreter (same interpreter the viewer uses)
  useEffect(() => {
    if (controller.status !== 'running' || !frame) return;
    if (frame.timestamp === lastTsRef.current) return;
    lastTsRef.current = frame.timestamp;
    const now = performance.now();
    if (now - frame.timestamp > 900) return;
    const evs = interpreterRef.current.ingest(frame, now);
    const interesting = evs.filter((e) => e.type === 'gesture_start' || e.type === 'hold_release' || e.type === 'pinch_start' || e.type === 'confirm' || e.type === 'cancel');
    if (interesting.length === 0) return;
    const primary = frame.hands[frame.primaryHandIndex] ?? frame.hands[0] ?? null;
    const stamp = new Date().toLocaleTimeString([], { hour12: false });
    setHistory((h) => [
      ...interesting.map((ev) => ({
        id: ++seqRef.current,
        time: stamp,
        gesture: ev.gesture ?? (ev.type === 'pinch_start' ? 'pinch' : frame.gesture),
        confidence: primary?.gestureConfidence ?? 0,
        hand: primary?.handedness ?? 'Unknown',
      })),
      ...h,
    ].slice(0, 16));
  }, [frame, controller.status]);

  const now = performance.now();
  const running = snapshot.status === 'running';
  const busy = snapshot.status === 'requesting-camera' || snapshot.status === 'loading-model';
  const fresh = running && frame !== null && now - frame.timestamp < Math.max(900, (frame.inferenceMs || 0) * 3 + 500);
  const primary = fresh && frame ? frame.hands[frame.primaryHandIndex] ?? frame.hands[0] ?? null : null;
  const status = trackingStatusText(snapshot);

  const start = () => void controller.start(startOptionsFor(trackingQuality));
  const stop = () => { controller.stop(); interpreterRef.current.reset(performance.now()); lastTsRef.current = -1; };
  const clear = () => { controller.resetTracking(); interpreterRef.current.reset(performance.now()); lastTsRef.current = -1; setHistory([]); };

  return (
    <div className="page">
      <SiteHeader active="playground" />
      <main id="main" className="page-main">
        <header className="page-head page-head-tight">
          <p className="eyebrow"><span className="eyebrow-rule" /> Gesture playground</p>
          <h1 className="page-title">See what the tracker <em>sees.</em></h1>
          <p className="page-lead">
            Live camera, all 21 landmarks per hand, the skeleton, real detector confidences and measured latency.
            Use this space to test your lighting, distance and calibration before entering an experience.
          </p>
        </header>

        <div className="pg-actions">
          {running || busy ? (
            <button type="button" className="btn btn-ghost" onClick={stop}><Icon name="camera-off" size={16} /> Turn camera off</button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={start}><Icon name="camera" size={16} /> Enable camera &amp; start tracking</button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => setCalibrating(true)}><Icon name="hand" size={16} /> Calibration</button>
          <button type="button" className="btn btn-ghost" onClick={clear}><Icon name="reset" size={16} /> Reset tracking &amp; history</button>
          <span className="pg-status"><span className={`pip-dot pip-dot-${status.tone}`} /> {status.text}</span>
        </div>

        <div className="pg-layout">
          <section className="pg-stage-wrap" aria-label="Live camera with hand skeleton">
            <div className="pg-stage">
              <div ref={videoHostRef} className="pg-video-host" />
              {running && <SkeletonCanvas frame={snapshot.frame} mirrored={mirror} showLabels className="pg-skel" width={640} height={480} />}
              {!running && (
                <div className="pg-overlay">
                  {busy ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      <p>{snapshot.status === 'requesting-camera' ? 'Allow camera access in your browser. Video stays on this device.' : 'Loading the MediaPipe Hand Landmarker model…'}</p>
                    </>
                  ) : snapshot.status === 'error' ? (
                    <>
                      <Icon name="warning" size={26} />
                      <p>{snapshot.errorMessage ?? 'Camera unavailable.'}</p>
                      <div className="row gap-sm wrap center">
                        <button type="button" className="btn btn-primary" onClick={() => void controller.retry()}>Try again</button>
                        <a href="#/explore" className="btn btn-ghost">Browse with touch controls</a>
                      </div>
                    </>
                  ) : (
                    <>
                      <Icon name="camera" size={26} />
                      <p>The camera is off. Enable it to see live landmarks, or open any experience and use touch controls.</p>
                      <button type="button" className="btn btn-primary" onClick={start}><Icon name="camera" size={16} /> Enable camera</button>
                    </>
                  )}
                </div>
              )}
              <span className="pg-badge tl"><span className={`pip-dot pip-dot-${status.tone}`} /> {status.text}</span>
              {running && <span className="pg-badge tr">MediaPipe · {snapshot.delegate ?? 'CPU'} delegate</span>}
              {running && <span className="pg-badge bl">Live front camera · frames never leave this device</span>}
            </div>
            <p className="pg-caption muted small">
              The overlay draws the 21 landmarks on each hand. Lime marks the primary hand, cyan the second hand. A ring marks the palm centre used for positioning.
            </p>
          </section>

          <aside className="pg-panel">
            <section className="pg-card gesture-card" aria-labelledby="pg-gesture-title">
              <div className="row-between">
                <h2 id="pg-gesture-title">Recognized gesture</h2>
                <span className={`badge ${fresh && primary ? 'badge-ok' : ''}`}>{fresh ? (snapshot.frame?.hands.length ?? 0) + ' hand(s)' : 'No data'}</span>
              </div>
              <div className="gesture-big" aria-live="polite">
                <strong>{fresh && frame ? gestureLabel(frame.gesture) : '—'}</strong>
                <span className="gesture-conf">{primary ? `${Math.round(primary.gestureConfidence * 100)}%` : '—'}</span>
              </div>
              <div className="bar" aria-label="Gesture confidence"><span style={{ width: `${primary ? Math.round(primary.gestureConfidence * 100) : 0}%` }} /></div>
              <p className="muted small">
                Confidence = geometric confidence of the pose × MediaPipe detector score, after debouncing. It is computed from the landmarks, never assumed.
              </p>
              <dl className="metric-grid">
                <div><dt>Detector score</dt><dd>{primary ? primary.score.toFixed(3) : '—'}</dd></div>
                <div><dt>Inference latency</dt><dd>{fresh && frame ? `${frame.inferenceMs.toFixed(1)} ms` : '—'}</dd></div>
                <div><dt>Detection rate</dt><dd>{fresh && frame ? `${frame.inferenceFps} /s` : '—'}</dd></div>
                <div><dt>Hands tracked</dt><dd>{fresh && frame ? frame.hands.length : 0}</dd></div>
                <div><dt>Primary hand</dt><dd>{primary ? primary.handedness : '—'}</dd></div>
                <div><dt>Pose speed</dt><dd>{primary ? `${primary.speed.toFixed(2)} /s` : '—'}</dd></div>
              </dl>
              {fresh && frame && frame.hands.length > 1 && (
                <p className="muted small">Two-hand spread: {frame.twoHandSpread.toFixed(2)} · secondary gesture: {gestureLabel(frame.hands.find((h, i) => i !== frame.primaryHandIndex)?.gesture ?? 'none')}</p>
              )}
            </section>

            <section className="pg-card" aria-labelledby="pg-calib-title">
              <div className="row-between">
                <h2 id="pg-calib-title">Calibration</h2>
                <span className={`badge ${calibrated ? 'badge-ok' : ''}`}>{calibrated ? 'Calibrated on this device' : 'Using defaults'}</span>
              </div>
              <dl className="metric-grid">
                <div><dt>Sensitivity</dt><dd>{calibration.sensitivity.toFixed(2)}×</dd></div>
                <div><dt>Range X / Y</dt><dd>{Math.round(calibration.rangeX * 100)}% / {Math.round(calibration.rangeY * 100)}%</dd></div>
                <div><dt>Pinch threshold</dt><dd>{calibration.pinchThreshold.toFixed(2)}</dd></div>
                <div><dt>Swipe speed</dt><dd>{calibration.motionThreshold.toFixed(2)}</dd></div>
                <div><dt>Hold time</dt><dd>{calibration.minDurationMs} ms</dd></div>
                <div><dt>Dominant hand</dt><dd>{calibration.dominantHand === 'auto' ? 'Auto' : calibration.dominantHand}</dd></div>
              </dl>
              <button type="button" className="btn btn-small btn-ghost" onClick={() => setCalibrating(true)}><Icon name="hand" size={14} /> Open calibration wizard</button>
            </section>

            <section className="pg-card" aria-labelledby="pg-lm-title">
              <div className="row-between">
                <h2 id="pg-lm-title">Landmark coordinates</h2>
                <span className="muted small">{primary ? `${primary.handedness} hand` : 'no hand'}</span>
              </div>
              <div className="lm-table-wrap">
                <table className="lm-table">
                  <thead><tr><th>Landmark</th><th>#</th><th>x</th><th>y</th><th>z</th></tr></thead>
                  <tbody>
                    {LM_ROWS.map(([idx, name]) => {
                      const lm = primary?.raw[idx];
                      return (
                        <tr key={idx}>
                          <td>{name}</td><td>{idx}</td>
                          <td>{lm ? lm.x.toFixed(3) : '—'}</td>
                          <td>{lm ? lm.y.toFixed(3) : '—'}</td>
                          <td>{lm ? lm.z.toFixed(3) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="muted small">Raw image-normalized coordinates: x and y in 0–1 from the top-left of the camera frame, z relative to the wrist depth.</p>
            </section>

            <section className="pg-card" aria-labelledby="pg-history-title">
              <div className="row-between">
                <h2 id="pg-history-title">Gesture history</h2>
                <span className="muted small">Last {history.length} event{history.length === 1 ? '' : 's'}</span>
              </div>
              {history.length === 0 ? (
                <p className="muted small">No gesture changes yet. With the camera on, hold an open palm, a fist, a pinch or a thumbs-up in front of the lens.</p>
              ) : (
                <ol className="history-list">
                  {history.map((h) => (
                    <li key={h.id} className="history-item">
                      <span className="history-time">{h.time}</span>
                      <span className="history-gesture">{gestureLabel(h.gesture)}</span>
                      <span className="history-conf">{Math.round(h.confidence * 100)}%</span>
                      <span className="history-hand">{h.hand}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>
        </div>
      </main>
      {calibrating && <CalibrationWizard controller={controller} onClose={() => setCalibrating(false)} />}
      <SiteFooter />
    </div>
  );
}
