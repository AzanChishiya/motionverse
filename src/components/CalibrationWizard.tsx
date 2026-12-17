import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TrackingController } from '../vision/tracking/TrackingController';
import type { Handedness } from '../vision/types';
import { CalibrationSession, DEFAULT_CALIBRATION, normalizeCalibration, type CalibrationProfile } from '../vision/calibration/calibration';
import { useTrackingSnapshot, startOptionsFor } from '../hooks/useTracking';
import { useStore } from '../state/store';
import { Icon } from './Icons';

type Step = 'intro' | 'collect' | 'review';

const MIN_SAMPLES = 24;

/**
 * Guided calibration wizard. It records live landmark samples while the user sweeps the hand
 * across the camera view, then derives range, pinch threshold, swipe speed and dominant hand.
 */
export function CalibrationWizard({ controller, onClose }: { controller: TrackingController; onClose: () => void }) {
  const snapshot = useTrackingSnapshot(controller);
  const trackingQuality = useStore((s) => s.trackingQuality);
  const currentCalibration = useStore((s) => s.calibration);
  const setCalibration = useStore((s) => s.setCalibration);
  const [step, setStep] = useState<Step>('intro');
  const [starting, setStarting] = useState(false);
  const [draft, setDraft] = useState<CalibrationProfile | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const sessionRef = useRef<CalibrationSession>(new CalibrationSession());
  const boundsRef = useRef({ minX: 1, maxX: -1, minY: 1, maxY: -1, pinched: false });
  const startAtRef = useRef(0);

  const frame = snapshot.frame;
  const fresh = frame !== null && performance.now() - frame.timestamp < Math.max(800, (frame.inferenceMs || 0) * 3 + 400);
  const primary = fresh && frame ? frame.hands[frame.primaryHandIndex] ?? frame.hands[0] ?? null : null;

  // Reset session when entering the collect step
  useEffect(() => {
    if (step !== 'collect') return;
    sessionRef.current.reset();
    boundsRef.current = { minX: 1, maxX: -1, minY: 1, maxY: -1, pinched: false };
    startAtRef.current = Date.now();
    setElapsed(0);
  }, [step]);

  // Record each fresh tracking frame while collecting
  useEffect(() => {
    if (step !== 'collect' || !fresh || !primary) return;
    sessionRef.current.record({
      x: primary.x, y: primary.y, pinchRatio: primary.pinchRatio, speed: primary.speed,
      gesture: primary.gesture, handedness: primary.handedness,
    });
    const b = boundsRef.current;
    b.minX = Math.min(b.minX, primary.x); b.maxX = Math.max(b.maxX, primary.x);
    b.minY = Math.min(b.minY, primary.y); b.maxY = Math.max(b.maxY, primary.y);
    if (primary.gesture === 'pinch' || primary.pinchRatio < 0.32) b.pinched = true;
  }, [step, fresh, primary]);

  // Elapsed timer while collecting
  useEffect(() => {
    if (step !== 'collect') return;
    const id = window.setInterval(() => setElapsed((Date.now() - startAtRef.current) / 1000), 200);
    return () => window.clearInterval(id);
  }, [step]);

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const samples = step === 'collect' ? sessionRef.current.count : draft ? MIN_SAMPLES : 0;
  const b = boundsRef.current;
  const canFinish = samples >= MIN_SAMPLES;

  const begin = useCallback(async () => {
    setStarting(true);
    try {
      if (controller.status !== 'running') {
        await controller.start(startOptionsFor(trackingQuality));
      }
      if (controller.status === 'running') setStep('collect');
    } finally {
      setStarting(false);
    }
  }, [controller, trackingQuality]);

  const finish = useCallback(() => {
    const base = normalizeCalibration({ ...currentCalibration });
    const profile = sessionRef.current.finish(base);
    setDraft(normalizeCalibration(profile));
    setStep('review');
  }, [currentCalibration]);

  const save = useCallback(() => {
    if (!draft) return;
    setCalibration(draft);
    controller.setCalibration(draft);
    onClose();
  }, [draft, setCalibration, controller, onClose]);

  const patchDraft = (patch: Partial<CalibrationProfile>) => setDraft((d) => (d ? normalizeCalibration({ ...d, ...patch }) : d));

  const statusText = useMemo(() => {
    if (controller.status === 'running') return 'Camera and hand tracking are live.';
    if (controller.status === 'error') return snapshot.errorMessage ?? 'Camera could not be started.';
    return 'The camera is off. Starting calibration will ask for camera access.';
  }, [controller.status, snapshot.errorMessage]);

  const dot = primary ? { left: `${((primary.x + 1) / 2) * 100}%`, top: `${((1 - primary.y) / 2) * 100}%` } : null;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal wizard" role="dialog" aria-modal="true" aria-labelledby="calib-title">
        <header className="modal-head">
          <div>
            <p className="eyebrow">Hand calibration</p>
            <h2 id="calib-title">
              {step === 'intro' && 'Fit the tracker to your hand'}
              {step === 'collect' && 'Move your hand through the view'}
              {step === 'review' && 'Check your profile'}
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close calibration"><Icon name="close" size={18} /></button>
        </header>

        {step === 'intro' && (
          <div className="wizard-body">
            <p className="muted">
              Calibration measures how far your hand reaches, how tightly you pinch and which hand you use.
              It takes about 15 seconds and runs fully on this device. Nothing from the camera is stored or uploaded.
            </p>
            <ol className="wizard-steps">
              <li><span>1</span> Hold one hand in front of the camera, palm toward it.</li>
              <li><span>2</span> Sweep it slowly to the top, bottom, left and right edges of the preview.</li>
              <li><span>3</span> Move it closer and farther, then pinch your thumb and index finger once.</li>
            </ol>
            <p className="muted small">{statusText}</p>
            {controller.status === 'error' && (
              <p className="form-error" role="alert">{snapshot.errorMessage ?? 'Camera unavailable.'} You can still use touch controls without calibration.</p>
            )}
            <div className="row gap-sm wrap">
              <button type="button" className="btn btn-primary" onClick={() => void begin()} disabled={starting || controller.status === 'requesting-camera' || controller.status === 'loading-model'}>
                {starting || controller.status === 'requesting-camera' || controller.status === 'loading-model' ? 'Starting camera…' : 'Start calibration'}
              </button>
              {controller.status === 'error' && (
                <button type="button" className="btn btn-ghost" onClick={() => void controller.retry()}>Try camera again</button>
              )}
              <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            </div>
          </div>
        )}

        {step === 'collect' && (
          <div className="wizard-body">
            <div className="calib-grid" aria-hidden="true">
              <span className="calib-corner tl" /><span className="calib-corner tr" /><span className="calib-corner bl" /><span className="calib-corner br" />
              <div className="calib-axis h" /><div className="calib-axis v" />
              {dot && <span className="calib-dot" style={dot} />}
              {!dot && <p className="calib-wait">Show your hand to the camera…</p>}
            </div>
            <ul className="calib-stats">
              <li><span>Samples</span><strong>{samples} / {MIN_SAMPLES}</strong></li>
              <li><span>Reach X</span><strong>{b.maxX > b.minX ? `${Math.round(Math.min(1, Math.max(Math.abs(b.minX), Math.abs(b.maxX))) * 100)}%` : '—'}</strong></li>
              <li><span>Reach Y</span><strong>{b.maxY > b.minY ? `${Math.round(Math.min(1, Math.max(Math.abs(b.minY), Math.abs(b.maxY))) * 100)}%` : '—'}</strong></li>
              <li><span>Pinch</span><strong>{b.pinched ? 'seen' : 'not yet'}</strong></li>
              <li><span>Time</span><strong>{elapsed.toFixed(1)}s</strong></li>
              <li><span>Hand</span><strong>{primary ? primary.handedness : '—'}</strong></li>
            </ul>
            <div className="calib-progress" role="progressbar" aria-valuemin={0} aria-valuemax={MIN_SAMPLES} aria-valuenow={Math.min(samples, MIN_SAMPLES)}>
              <span style={{ width: `${Math.min(100, (samples / MIN_SAMPLES) * 100)}%` }} />
            </div>
            <p className="muted small">
              {canFinish
                ? 'Good. Keep moving your hand for better range, or finish now.'
                : 'Sweep your hand to the corners of the view, move closer and farther, and pinch once.'}
            </p>
            {controller.status === 'error' && <p className="form-error" role="alert">{snapshot.errorMessage ?? 'Camera stopped.'}</p>}
            <div className="row gap-sm wrap">
              <button type="button" className="btn btn-primary" onClick={finish} disabled={!canFinish}>Finish and review</button>
              <button type="button" className="btn btn-ghost" onClick={() => setStep('intro')}>Back</button>
              <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            </div>
          </div>
        )}

        {step === 'review' && draft && (
          <div className="wizard-body">
            <p className="muted">These values come from your recorded hand motion. Adjust them if gestures feel too strict or too loose.</p>
            <div className="calib-summary">
              <div><span>Movement range</span><strong>{Math.round(draft.rangeX * 100)}% × {Math.round(draft.rangeY * 100)}%</strong></div>
              <div><span>Pinch threshold</span><strong>{draft.pinchThreshold.toFixed(2)}</strong></div>
              <div><span>Swipe speed</span><strong>{draft.motionThreshold.toFixed(2)}</strong></div>
              <div><span>Dominant hand</span><strong>{draft.dominantHand === 'auto' ? 'Detected' : draft.dominantHand}</strong></div>
            </div>

            <div className="control-list">
              <label className="control-row">
                <span className="control-label">Sensitivity <em>{draft.sensitivity.toFixed(2)}×</em></span>
                <input type="range" min={0.5} max={1.8} step={0.05} value={draft.sensitivity} onChange={(e) => patchDraft({ sensitivity: Number(e.target.value) })} />
              </label>
              <label className="control-row">
                <span className="control-label">Pinch threshold <em>{draft.pinchThreshold.toFixed(2)}</em></span>
                <input type="range" min={0.18} max={0.46} step={0.01} value={draft.pinchThreshold} onChange={(e) => patchDraft({ pinchThreshold: Number(e.target.value) })} />
                <span className="control-hint">Higher is easier to pinch. Lower rejects accidental pinches.</span>
              </label>
              <label className="control-row">
                <span className="control-label">Swipe speed <em>{draft.motionThreshold.toFixed(2)}</em></span>
                <input type="range" min={0.3} max={1.4} step={0.05} value={draft.motionThreshold} onChange={(e) => patchDraft({ motionThreshold: Number(e.target.value) })} />
                <span className="control-hint">Hand speed needed before a swipe registers.</span>
              </label>
              <label className="control-row">
                <span className="control-label">Gesture hold time <em>{draft.minDurationMs} ms</em></span>
                <input type="range" min={80} max={400} step={10} value={draft.minDurationMs} onChange={(e) => patchDraft({ minDurationMs: Number(e.target.value) })} />
                <span className="control-hint">How long a pose must stay stable before it activates.</span>
              </label>
              <label className="control-row">
                <span className="control-label">Gesture confidence <em>{Math.round(draft.minConfidence * 100)}%</em></span>
                <input type="range" min={0.3} max={0.75} step={0.01} value={draft.minConfidence} onChange={(e) => patchDraft({ minConfidence: Number(e.target.value) })} />
              </label>
              <label className="control-row">
                <span className="control-label">Dominant hand</span>
                <select value={draft.dominantHand} onChange={(e) => patchDraft({ dominantHand: e.target.value as 'auto' | Handedness })}>
                  <option value="auto">Auto (first detected hand)</option>
                  <option value="Right">Right hand</option>
                  <option value="Left">Left hand</option>
                </select>
              </label>
            </div>

            <div className="row gap-sm wrap">
              <button type="button" className="btn btn-primary" onClick={save}>Save calibration</button>
              <button type="button" className="btn btn-ghost" onClick={() => setDraft(DEFAULT_CALIBRATION)}>Use defaults</button>
              <button type="button" className="btn btn-ghost" onClick={() => setStep('collect')}>Re-record</button>
              <button type="button" className="btn btn-ghost" onClick={onClose}>Discard</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
