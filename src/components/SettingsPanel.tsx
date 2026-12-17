import { useStore, TRACKING_PRESETS, type TrackingQuality, type GraphicsSetting } from '../state/store';
import { audioEngine, syncAudio } from '../engine/audio/audioService';
import { DEFAULT_CALIBRATION } from '../vision/calibration/calibration';
import { Icon } from './Icons';

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`switch${checked ? ' is-on' : ''}`} onClick={() => onChange(!checked)}>
      <span className="switch-knob" />
    </button>
  );
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={o.value === value ? 'is-active' : ''} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** All user preferences. Rendered on the Settings page and in the viewer's settings drawer. */
export function SettingsPanel({ compact = false }: { compact?: boolean }) {
  const s = useStore();

  const trackingOptions: Array<{ value: TrackingQuality; label: string }> = [
    { value: 'low', label: TRACKING_PRESETS.low.label },
    { value: 'medium', label: TRACKING_PRESETS.medium.label },
    { value: 'high', label: TRACKING_PRESETS.high.label },
  ];
  const graphicsOptions: Array<{ value: GraphicsSetting; label: string }> = [
    { value: 'auto', label: 'Auto' }, { value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' }, { value: 'ultra', label: 'Ultra' },
  ];

  return (
    <div className={`settings-panel${compact ? ' is-compact' : ''}`}>
      <section className="settings-section" aria-labelledby="set-camera">
        <h3 id="set-camera">Camera &amp; tracking</h3>
        <div className="control-row">
          <span className="control-label">Tracking quality</span>
          <Segmented value={s.trackingQuality} options={trackingOptions} onChange={s.setTrackingQuality} label="Tracking quality" />
          <span className="control-hint">{TRACKING_PRESETS[s.trackingQuality].hint}</span>
        </div>
        <div className="control-row row-between">
          <div><span className="control-label">Mirror camera preview</span><span className="control-hint">Preview matches a mirror. Gesture directions stay physical either way.</span></div>
          <Switch checked={s.mirrorPreview} onChange={s.setMirrorPreview} label="Mirror camera preview" />
        </div>
        <label className="control-row">
          <span className="control-label">Preview size <em>{Math.round(s.previewScale * 100)}% of screen width</em></span>
          <input type="range" min={0.14} max={0.34} step={0.01} value={s.previewScale} onChange={(e) => s.setPreviewScale(Number(e.target.value))} />
        </label>
        <div className="control-row row-between">
          <div><span className="control-label">Camera preview position</span><span className="control-hint">Drag the preview panel by its header. This resets it to the bottom-right corner.</span></div>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => s.setPreviewPos(null)}><Icon name="reset" size={14} /> Reset</button>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="set-gesture">
        <h3 id="set-gesture">Gestures</h3>
        <div className="calibration-badge">
          <span className={`badge ${s.calibrated ? 'badge-ok' : ''}`}>{s.calibrated ? 'Calibrated on this device' : 'Using defaults'}</span>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => { s.resetCalibration(); audioEngine.blip(420, 0.1, 'sine', 0.04); }}>Reset calibration</button>
        </div>
        <label className="control-row">
          <span className="control-label">Gesture sensitivity <em>{s.calibration.sensitivity.toFixed(2)}×</em></span>
          <input type="range" min={0.5} max={1.8} step={0.05} value={s.calibration.sensitivity} onChange={(e) => s.updateCalibration({ sensitivity: Number(e.target.value) })} />
          <span className="control-hint">Scales how far your hand moves the scene. Higher means smaller hand moves reach the edges.</span>
        </label>
        <div className="control-row">
          <span className="control-label">Preferred interaction hand</span>
          <Segmented
            value={s.calibration.dominantHand}
            options={[{ value: 'auto', label: 'Auto' }, { value: 'Right', label: 'Right' }, { value: 'Left', label: 'Left' }]}
            onChange={(v) => s.updateCalibration({ dominantHand: v })}
            label="Preferred interaction hand"
          />
          <span className="control-hint">When both hands are visible, this hand drives single-hand gestures.</span>
        </div>
        <label className="control-row">
          <span className="control-label">Pinch ease <em>{s.calibration.pinchThreshold.toFixed(2)}</em></span>
          <input type="range" min={0.18} max={0.46} step={0.01} value={s.calibration.pinchThreshold} onChange={(e) => s.updateCalibration({ pinchThreshold: Number(e.target.value) })} />
          <span className="control-hint">Higher makes pinch easier to trigger. Lower rejects accidental pinches.</span>
        </label>
        <label className="control-row">
          <span className="control-label">Swipe speed <em>{s.calibration.motionThreshold.toFixed(2)}</em></span>
          <input type="range" min={0.3} max={1.4} step={0.05} value={s.calibration.motionThreshold} onChange={(e) => s.updateCalibration({ motionThreshold: Number(e.target.value) })} />
          <span className="control-hint">Hand speed needed before swipes and circular motion register.</span>
        </label>
        <label className="control-row">
          <span className="control-label">Gesture stability <em>{s.calibration.minDurationMs} ms</em></span>
          <input type="range" min={80} max={400} step={10} value={s.calibration.minDurationMs} onChange={(e) => s.updateCalibration({ minDurationMs: Number(e.target.value) })} />
          <span className="control-hint">How long a pose must stay steady before it activates. Raise it if gestures switch by accident.</span>
        </label>
        <label className="control-row">
          <span className="control-label">Gesture confidence <em>{Math.round(s.calibration.minConfidence * 100)}%</em></span>
          <input type="range" min={0.3} max={0.75} step={0.01} value={s.calibration.minConfidence} onChange={(e) => s.updateCalibration({ minConfidence: Number(e.target.value) })} />
        </label>
        <div className="control-row row-between">
          <div><span className="control-label">Reset thresholds only</span><span className="control-hint">Keeps your measured range, restores default confidence and sensitivity.</span></div>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => s.updateCalibration({ ...DEFAULT_CALIBRATION, rangeX: s.calibration.rangeX, rangeY: s.calibration.rangeY })}>Defaults</button>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="set-graphics">
        <h3 id="set-graphics">Graphics &amp; performance</h3>
        <div className="control-row">
          <span className="control-label">Graphics quality</span>
          <Segmented value={s.graphics} options={graphicsOptions} onChange={s.setGraphics} label="Graphics quality" />
          <span className="control-hint">
            {s.graphics === 'auto'
              ? 'Picks a tier from your hardware, then steps down if frame rate stays low.'
              : 'Fixed tier. Changing it reloads the current experience so particle counts follow.'}
          </span>
        </div>
        <label className="control-row">
          <span className="control-label">Particle density <em>{Math.round(s.particleDensity * 100)}%</em></span>
          <input type="range" min={0.4} max={1.6} step={0.05} value={s.particleDensity} onChange={(e) => s.setParticleDensity(Number(e.target.value))} />
        </label>
        <div className="control-row row-between">
          <div><span className="control-label">Performance mode</span><span className="control-hint">Caps resolution at 1×, turns off bloom and lowers particle counts.</span></div>
          <Switch checked={s.performanceMode} onChange={s.setPerformanceMode} label="Performance mode" />
        </div>
        <div className="control-row row-between">
          <div><span className="control-label">Reduced motion</span><span className="control-hint">Calms ambient movement and background animation. Your gestures still work.</span></div>
          <Switch checked={s.reducedMotion} onChange={s.setReducedMotion} label="Reduced motion" />
        </div>
      </section>

      <section className="settings-section" aria-labelledby="set-sound">
        <h3 id="set-sound">Sound</h3>
        <div className="control-row row-between">
          <div><span className="control-label">Procedural audio</span><span className="control-hint">Ambient soundscapes and interaction tones are generated in the browser. Off by default.</span></div>
          <Switch
            checked={s.soundEnabled}
            onChange={(v) => { s.setSoundEnabled(v); syncAudio(v, s.volume); if (v) audioEngine.blip(660, 0.15, 'sine', 0.06); }}
            label="Sound enabled"
          />
        </div>
        <label className="control-row">
          <span className="control-label">Volume <em>{Math.round(s.volume * 100)}%</em></span>
          <input type="range" min={0} max={1} step={0.02} value={s.volume} disabled={!s.soundEnabled} onChange={(e) => { s.setVolume(Number(e.target.value)); audioEngine.setVolume(Number(e.target.value)); }} />
        </label>
        <div className="control-row row-between">
          <span className="control-hint">Audio can only start after a user action, as required by browser autoplay rules.</span>
          <button type="button" className="btn btn-small btn-ghost" disabled={!s.soundEnabled} onClick={() => audioEngine.blip(740, 0.2, 'triangle', 0.07)}>Test tone</button>
        </div>
      </section>

      {!compact && (
        <section className="settings-section" aria-labelledby="set-about">
          <h3 id="set-about">Privacy &amp; data</h3>
          <p className="control-hint">
            Camera frames and hand landmarks are processed only on this device. Nothing from the camera is recorded, saved or sent
            anywhere. Only your preferences and favorites are stored, in this browser's local storage. You can clear them at any time.
          </p>
          <button
            type="button"
            className="btn btn-small btn-ghost"
            onClick={() => { s.resetSettings(); s.favorites.forEach(() => undefined); }}
          >
            Restore default settings
          </button>
        </section>
      )}
    </div>
  );
}
