import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import type { PresetDefinition } from '../presets/types';
import { CATEGORY_BY_ID } from '../presets/metadata/categories';
import { ExperienceRenderer, type RenderStats } from '../engine/rendering/ExperienceRenderer';
import { profileForTier, readDeviceEnvironment } from '../engine/performance/quality';
import { audioEngine } from '../engine/audio/audioService';
import { assembleInput, isFrameFresh } from '../interaction/assembleInput';
import { GestureInterpreter } from '../interaction/GestureInterpreter';
import { createEmptyInput, createEmptyKeys, createEmptyPointer, type ExperienceInput, type InteractionEvent } from '../engine/types';
import { useTrackingController } from '../hooks/useTracking';
import { startOptionsFor } from '../hooks/useTracking';
import { TRACKING_PRESETS, useStore } from '../state/store';
import { CameraPiP } from '../components/CameraPiP';
import { CalibrationWizard } from '../components/CalibrationWizard';
import { SettingsPanel } from '../components/SettingsPanel';
import { Icon } from '../components/Icons';
import { hrefFor, navigate } from '../app/router';
import { autoTierFor, gestureLabel, qualityOptionsFrom, resolveTier } from '../utils/display';
import { clamp } from '../vision/landmarks/normalize';
import type { GestureName } from '../vision/types';

interface HudState {
  status: string;
  fresh: boolean;
  hands: number;
  gesture: GestureName;
  confidence: number;
  hold: number;
  inferenceMs: number;
}

const UI_SELECTOR = '.viewer-top, .pip, .drawer, .drawer-scrim, .consent, .hint-bar, .hud-left, .hud-right, .toast, .modal-backdrop, .fatal-panel, .viewer-loading';

export function ViewerPage({ preset }: { preset: PresetDefinition }) {
  const cat = CATEGORY_BY_ID[preset.category];
  const controller = useTrackingController();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ExperienceRenderer | null>(null);
  const interpreterRef = useRef(new GestureInterpreter());
  const pointerRef = useRef(createEmptyPointer());
  const keysRef = useRef(createEmptyKeys());
  const eventsRef = useRef<InteractionEvent[]>([]);
  const activePointers = useRef<Set<number>>(new Set());
  const touchPointers = useRef<Set<number>>(new Set());
  const frameTsRef = useRef(-1);
  const wasFreshRef = useRef(false);
  const zoomTargetRef = useRef(1);
  const scaleRef = useRef(1);
  const lastBuildRef = useRef(0);
  const autoTierRef = useRef(autoTierFor());
  const downgradedRef = useRef(false);
  const firstQualityRef = useRef(true);

  const [consent, setConsent] = useState<'pending' | 'touch' | 'camera'>('pending');
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [stats, setStats] = useState<RenderStats | null>(null);
  const [hud, setHud] = useState<HudState>({ status: 'idle', fresh: false, hands: 0, gesture: 'none', confidence: 0, hold: 0, inferenceMs: 0 });
  const [pipHidden, setPipHidden] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const trackingQuality = useStore((s) => s.trackingQuality);
  const calibration = useStore((s) => s.calibration);
  const soundEnabled = useStore((s) => s.soundEnabled);
  const volume = useStore((s) => s.volume);
  const graphics = useStore((s) => s.graphics);
  const particleDensity = useStore((s) => s.particleDensity);
  const performanceMode = useStore((s) => s.performanceMode);
  const reducedMotion = useStore((s) => s.reducedMotion);
  const pushRecent = useStore((s) => s.pushRecent);

  const canFullscreen = typeof document !== 'undefined' && typeof document.documentElement.requestFullscreen === 'function';

  const showToast = useCallback((message: string) => setToast(message), []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    pushRecent(preset.id);
    document.body.classList.add('viewer-open');
    return () => { document.body.classList.remove('viewer-open'); };
  }, [preset.id, pushRecent]);

  // Hide the control hint after a while; the dismiss button hides it sooner.
  useEffect(() => {
    if (consent === 'pending') return;
    const id = window.setTimeout(() => setShowHint(false), 11000);
    return () => window.clearTimeout(id);
  }, [consent]);

  // ── Input assembly for the render loop ──────────────────────────────────────────────
  const buildInput = useCallback((): ExperienceInput => {
    const now = performance.now();
    const dt = lastBuildRef.current > 0 ? Math.min(0.05, Math.max(0.008, (now - lastBuildRef.current) / 1000)) : 0.016;
    lastBuildRef.current = now;
    const frame = controller.getFrame();
    const fresh = controller.status === 'running' && isFrameFresh(frame, now);

    if (fresh && frame) {
      if (frame.timestamp !== frameTsRef.current) {
        frameTsRef.current = frame.timestamp;
        const evs = interpreterRef.current.ingest(frame, now);
        if (evs.length > 0) eventsRef.current.push(...evs);
        if (frame.hands.length === 2 && (frame.gesture === 'open_two_hands' || frame.gesture === 'two_hand_pinch')) {
          zoomTargetRef.current = clamp(0.55 + frame.twoHandSpread * 1.15, 0.62, 1.85);
        }
      }
    } else if (wasFreshRef.current) {
      interpreterRef.current.reset(now);
      frameTsRef.current = -1;
    }
    wasFreshRef.current = fresh;
    const hold = fresh ? interpreterRef.current.holdCharge : 0;

    const ptr = pointerRef.current;
    if (ptr.wheel !== 0) {
      zoomTargetRef.current = clamp(zoomTargetRef.current * (1 + ptr.wheel * 0.0012), 0.6, 1.9);
    }
    scaleRef.current += (zoomTargetRef.current - scaleRef.current) * 0.16;

    // Keyboard activation events are pushed by the key handler
    const evs = eventsRef.current;
    eventsRef.current = [];
    const input = assembleInput({
      frame, nowMs: now, events: evs, pointer: ptr, keys: keysRef.current,
      dt, hold, scale: scaleRef.current, zoomDelta: 0, aspect: 1,
      trackingActive: controller.status === 'running',
    });
    ptr.dx = 0; ptr.dy = 0; ptr.wheel = 0;
    return input;
  }, [controller]);

  // ── Renderer lifecycle ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const s = useStore.getState();
    const opts = qualityOptionsFrom(s);
    autoTierRef.current = autoTierFor();
    controller.setCalibration(s.calibration);
    controller.setFps(TRACKING_PRESETS[s.trackingQuality].fps);
    audioEngine.setSoundProfile(preset.audio);
    audioEngine.setVolume(s.volume);
    audioEngine.setEnabled(s.soundEnabled);

    let renderer: ExperienceRenderer;
    try {
      renderer = new ExperienceRenderer(canvas, {
        quality: profileForTier(resolveTier(s.graphics, autoTierRef.current), opts),
        qualityOptions: opts,
        audio: audioEngine,
        autoAdapt: s.graphics === 'auto',
        onStats: (st) => setStats(st),
        onError: (err) => showToast(err.message),
        onAutoDowngrade: (next) => {
          downgradedRef.current = true;
          showToast(`Quality lowered to ${next} to keep motion smooth. You can pin a tier in Settings.`);
        },
      });
    } catch (err) {
      setFatal(err instanceof Error ? err.message : 'WebGL could not start in this browser.');
      return;
    }
    rendererRef.current = renderer;
    renderer.setInputProvider(buildInput);
    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      renderer.resize(w, h);
    };
    resize();
    renderer.start();
    let cancelled = false;
    setLoadError(null);
    renderer.load(preset.load, preset.id)
      .then(() => { if (!cancelled) setLoaded(true); })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'The experience failed to load.');
      });

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') renderer.pause();
      else renderer.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      audioEngine.setSoundProfile('none');
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [preset.id, preset.load, preset.audio, buildInput, controller, showToast]);

  // Push calibration changes into the running tracker
  useEffect(() => {
    controller.setCalibration(calibration);
  }, [calibration, controller]);

  useEffect(() => {
    controller.setFps(TRACKING_PRESETS[trackingQuality].fps);
  }, [trackingQuality, controller]);

  // Apply explicit graphics / performance changes by reloading the preset with new counts
  const qualityKey = `${graphics}|${particleDensity}|${performanceMode}|${reducedMotion}`;
  useEffect(() => {
    if (firstQualityRef.current) {
      firstQualityRef.current = false;
      return;
    }
    const renderer = rendererRef.current;
    if (!renderer) return;
    const s = useStore.getState();
    const opts = qualityOptionsFrom(s);
    renderer.setQualityOptions(opts);
    if (s.graphics !== 'auto') {
      renderer.setQuality(profileForTier(s.graphics, opts));
    } else if (downgradedRef.current) {
      // keep the tier the performance monitor chose
    } else {
      renderer.setQuality(profileForTier(autoTierRef.current, opts));
    }
    setLoaded(false);
    renderer.reload()
      .then(() => setLoaded(true))
      .catch((err: unknown) => {
        setLoaded(true);
        setLoadError(err instanceof Error ? err.message : 'The experience failed to reload.');
      });
  }, [qualityKey]);

  // Sound settings
  useEffect(() => {
    audioEngine.setVolume(volume);
    audioEngine.setEnabled(soundEnabled);
  }, [soundEnabled, volume]);

  // HUD polling keeps React out of the render loop
  useEffect(() => {
    const id = window.setInterval(() => {
      const frame = controller.getFrame();
      const now = performance.now();
      const fresh = controller.status === 'running' && frame !== null && now - frame.timestamp < 1200;
      const primary = fresh && frame ? frame.hands[frame.primaryHandIndex] ?? frame.hands[0] ?? null : null;
      setHud({
        status: controller.status,
        fresh,
        hands: fresh && frame ? frame.hands.length : 0,
        gesture: fresh && frame ? frame.gesture : 'none',
        confidence: primary ? primary.gestureConfidence : 0,
        hold: fresh ? interpreterRef.current.holdCharge : 0,
        inferenceMs: frame?.inferenceMs ?? 0,
      });
    }, 140);
    return () => window.clearInterval(id);
  }, [controller]);

  // ── Pointer, touch and keyboard fallbacks ────────────────────────────────────────────
  const isUiTarget = (target: EventTarget | null): boolean => {
    const el = target as HTMLElement | null;
    return Boolean(el && typeof el.closest === 'function' && el.closest(UI_SELECTOR));
  };

  const designCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: clamp(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
      y: clamp(-(((clientY - rect.top) / rect.height) * 2 - 1), -1, 1),
    };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isUiTarget(e.target)) return;
    const p = designCoords(e.clientX, e.clientY);
    const ptr = pointerRef.current;
    ptr.x = p.x; ptr.y = p.y; ptr.down = true; ptr.inside = true;
    activePointers.current.add(e.pointerId);
    if (e.pointerType === 'touch') touchPointers.current.add(e.pointerId);
    ptr.touchCount = touchPointers.current.size;
    eventsRef.current.push({ type: 'click', x: p.x, y: p.y });
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isUiTarget(e.target)) return;
    const p = designCoords(e.clientX, e.clientY);
    const ptr = pointerRef.current;
    if (ptr.inside) {
      ptr.dx += p.x - ptr.x;
      ptr.dy += p.y - ptr.y;
    }
    ptr.x = p.x; ptr.y = p.y; ptr.inside = true;
  };

  const endPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    touchPointers.current.delete(e.pointerId);
    const ptr = pointerRef.current;
    ptr.touchCount = touchPointers.current.size;
    ptr.down = activePointers.current.size > 0;
    if (e.pointerType !== 'mouse') ptr.inside = ptr.down;
  };

  const onPointerLeave = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && activePointers.current.size === 0) pointerRef.current.inside = false;
  };

  const onWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (isUiTarget(e.target)) return;
    pointerRef.current.wheel += e.deltaY;
  };

  useEffect(() => {
    const isTyping = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      const tag = el?.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el?.isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const keys = keysRef.current;
      const ptr = pointerRef.current;
      switch (e.key) {
        case 'ArrowLeft': case 'a': case 'A': keys.left = true; break;
        case 'ArrowRight': case 'd': case 'D': keys.right = true; break;
        case 'ArrowUp': case 'w': case 'W': keys.up = true; break;
        case 'ArrowDown': case 's': case 'S': keys.down = true; break;
        case 'e': case 'E': case '+': case '=': keys.expand = true; break;
        case 'c': case 'C': case '-': case '_': keys.contract = true; break;
        case 'Enter': keys.confirm = true; eventsRef.current.push({ type: 'confirm', x: ptr.x, y: ptr.y }); break;
        case 'x': case 'X': case 'Backspace': keys.cancel = true; eventsRef.current.push({ type: 'cancel', x: ptr.x, y: ptr.y }); break;
        case 'Escape': {
          if (document.querySelector('.modal-backdrop')) return;
          if (useStore.getState() && settingsOpen) { setSettingsOpen(false); return; }
          navigate('explore');
          break;
        }
        default: break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const keys = keysRef.current;
      switch (e.key) {
        case 'ArrowLeft': case 'a': case 'A': keys.left = false; break;
        case 'ArrowRight': case 'd': case 'D': keys.right = false; break;
        case 'ArrowUp': case 'w': case 'W': keys.up = false; break;
        case 'ArrowDown': case 's': case 'S': keys.down = false; break;
        case 'e': case 'E': case '+': case '=': keys.expand = false; break;
        case 'c': case 'C': case '-': case '_': keys.contract = false; break;
        case 'Enter': keys.confirm = false; break;
        case 'x': case 'X': case 'Backspace': keys.cancel = false; break;
        default: break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [settingsOpen]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // ── Actions ──────────────────────────────────────────────────────────────────────────
  const enableCamera = useCallback(() => {
    setConsent('camera');
    setShowHint(true);
    void controller.start(startOptionsFor(useStore.getState().trackingQuality));
  }, [controller]);

  const useTouch = useCallback(() => {
    setConsent('touch');
    setShowHint(true);
  }, []);

  const handleExit = useCallback(() => {
    controller.stop();
    navigate('explore');
  }, [controller]);

  const handleReset = useCallback(() => {
    zoomTargetRef.current = 1;
    scaleRef.current = 1;
    pointerRef.current = { ...createEmptyPointer() };
    keysRef.current = createEmptyKeys();
    eventsRef.current = [];
    interpreterRef.current.reset(performance.now());
    controller.resetTracking();
    const renderer = rendererRef.current;
    if (renderer) {
      setLoaded(false);
      renderer.reload().then(() => { setLoaded(true); showToast('Scene reset'); }).catch(() => setLoaded(true));
    }
  }, [controller, showToast]);

  const toggleFullscreen = useCallback(() => {
    const el = document.documentElement;
    if (!document.fullscreenElement) void el.requestFullscreen?.().catch(() => showToast('Full-screen mode was blocked by the browser.'));
    else void document.exitFullscreen?.().catch(() => undefined);
  }, [showToast]);

  const setSound = (on: boolean) => {
    useStore.getState().setSoundEnabled(on);
    if (on) {
      audioEngine.setVolume(useStore.getState().volume);
      audioEngine.setEnabled(true);
      audioEngine.setSoundProfile(preset.audio);
      audioEngine.blip(660, 0.15, 'sine', 0.06);
    }
  };

  const hints = useMemo(() => preset.gestures.join(' · '), [preset.gestures]);

  // ── Render ───────────────────────────────────────────────────────────────────────────
  const gestureText = gestureLabel(hud.gesture);
  const trackingLive = hud.status === 'running';
  const cameraBusy = hud.status === 'requesting-camera' || hud.status === 'loading-model';
  const cameraOff = hud.status === 'idle' || hud.status === 'stopped';

  return (
    <div
      ref={containerRef}
      className="viewer"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onPointerLeave={onPointerLeave}
      onWheel={onWheel}
    >
      <canvas ref={canvasRef} className="viewer-canvas" aria-label={`${preset.name} interactive 3D scene`} />

      <header className="viewer-top">
        <div className="top-left">
          <a href={hrefFor('explore')} className="btn btn-glass btn-small" onClick={(e) => { e.preventDefault(); handleExit(); }}>
            <Icon name="arrow-left" size={15} /> <span className="hide-xs">Library</span>
          </a>
          <div className="top-title">
            <p className="eyebrow">{cat.name}</p>
            <h1>{preset.name}</h1>
          </div>
        </div>
        <div className="top-actions">
          <button type="button" className="btn btn-glass btn-icon" onClick={handleReset} aria-label="Reset scene" title="Reset scene"><Icon name="reset" size={17} /></button>
          <button type="button" className="btn btn-glass btn-icon" onClick={() => setCalibrating(true)} aria-label="Calibrate hand tracking" title="Calibrate hand tracking"><Icon name="hand" size={17} /></button>
          <button type="button" className="btn btn-glass btn-icon" onClick={() => setSound(!soundEnabled)} aria-label={soundEnabled ? 'Turn sound off' : 'Turn sound on'} aria-pressed={soundEnabled} title={soundEnabled ? 'Sound on' : 'Sound off'}>
            <Icon name={soundEnabled ? 'volume' : 'volume-off'} size={17} />
          </button>
          <button type="button" className="btn btn-glass btn-icon" onClick={() => setSettingsOpen((v) => !v)} aria-label="Open settings" aria-expanded={settingsOpen} title="Settings"><Icon name="sliders" size={17} /></button>
          {canFullscreen && (
            <button type="button" className="btn btn-glass btn-icon" onClick={toggleFullscreen} aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'} title={isFullscreen ? 'Exit full screen' : 'Full screen'}>
              <Icon name={isFullscreen ? 'collapse' : 'expand'} size={17} />
            </button>
          )}
          <button type="button" className="btn btn-glass btn-small btn-exit" onClick={handleExit}>Exit</button>
        </div>
      </header>

      <div className="hud-left">
        {trackingLive ? (
          <div className={`hud-chip gesture-chip${hud.hands > 0 ? ' is-live' : ' is-warn'}`}>
            <span className={`pip-dot ${hud.hands > 0 ? 'pip-dot-ok' : 'pip-dot-warn'}`} />
            <div className="gesture-chip-main">
              <strong>{hud.hands > 0 ? gestureText : hud.fresh ? 'Show your hand' : 'Tracking lost — touch works'}</strong>
              <span className="hud-sub">
                {hud.hands > 0
                  ? `${hud.hands} hand${hud.hands > 1 ? 's' : ''} · ${Math.round(hud.confidence * 100)}% confidence · ${hud.inferenceMs.toFixed(1)} ms`
                  : `Touch, mouse and keyboard still control the scene`}
              </span>
              {hud.hold > 0.01 && (
                <div className="meter" aria-label={`Hold charge ${Math.round(hud.hold * 100)}%`}><span style={{ width: `${Math.min(100, hud.hold * 100)}%` }} /></div>
              )}
            </div>
          </div>
        ) : (
          <div className="hud-chip gesture-chip">
            <span className={`pip-dot ${cameraBusy ? 'pip-dot-busy' : 'pip-dot-off'}`} />
            <div className="gesture-chip-main">
              <strong>{cameraBusy ? (hud.status === 'requesting-camera' ? 'Waiting for camera permission…' : 'Loading hand tracker…') : 'Touch & mouse controls'}</strong>
              <span className="hud-sub">{cameraBusy ? 'The preview will appear when the tracker is ready' : 'Move to steer · drag to rotate · click to trigger'}</span>
            </div>
          </div>
        )}
      </div>

      <div className="hud-right">
        {pipHidden && (
          <button type="button" className="btn btn-glass btn-small" onClick={() => setPipHidden(false)}>
            <Icon name="eye" size={15} /> Show camera
          </button>
        )}
      </div>

      <CameraPiP controller={controller} hidden={pipHidden || consent === 'pending'} onHiddenChange={setPipHidden} />

      {showHint && consent !== 'pending' && !fatal && (
        <div className="hint-bar">
          <div className="hint-bar-text">
            <Icon name="info" size={15} />
            <span>
              <strong>Touch / mouse:</strong> move to steer · drag to rotate · click to trigger · scroll to zoom.
              <span className="hint-keys"> <strong>Keys:</strong> ← → ↑ ↓ rotate &amp; lift · E expand · C contract · Enter trigger · X cancel.</span>
              <span className="hint-gest"> <strong>Hands:</strong> {hints}.</span>
            </span>
          </div>
          <button type="button" className="icon-btn icon-btn-small" onClick={() => setShowHint(false)} aria-label="Hide control hints"><Icon name="close" size={15} /></button>
        </div>
      )}

      {stats && consent !== 'pending' && (
        <div className="perf-chip" title="Measured on this device">
          <span>{stats.fps.toFixed(0)} fps</span><span>{stats.frameMs.toFixed(1)} ms</span><span>{stats.tier}</span>
        </div>
      )}

      {consent === 'pending' && !fatal && !loadError && (
        <div className="consent">
          <div className="consent-card" role="dialog" aria-modal="true" aria-labelledby="consent-title">
            <p className="eyebrow"><span className="eyebrow-rule" /> {preset.name}</p>
            <h2 id="consent-title">{preset.tagline}.</h2>
            <p className="consent-lead">{preset.description.split('. ').slice(0, 2).join('. ')}</p>
            <p className="consent-why">
              To let your hands control this scene, MOTIONVERSE needs your front camera. Your browser will ask for permission first.
            </p>
            <ul className="consent-points">
              <li><Icon name="shield" size={17} /><span><strong>Stays on this device.</strong> Frames are analysed in your browser by MediaPipe Hand Landmarker. Nothing is recorded, saved or uploaded.</span></li>
              <li><Icon name="hand" size={17} /><span><strong>Camera is optional.</strong> Touch, mouse and keyboard can drive every experience.</span></li>
              <li><Icon name="camera-off" size={17} /><span><strong>You stay in control.</strong> Turn the camera off at any time from the preview panel.</span></li>
            </ul>
            <div className="consent-actions">
              <button type="button" className="btn btn-primary btn-large" onClick={enableCamera}><Icon name="camera" size={18} /> Enable camera &amp; track hands</button>
              <button type="button" className="btn btn-ghost btn-large" onClick={useTouch}>Continue with touch &amp; mouse</button>
            </div>
            <p className="consent-foot small muted">Gesture hints for this world: {hints}. Camera access needs HTTPS or localhost.</p>
          </div>
        </div>
      )}

      {!loaded && !loadError && !fatal && (
        <div className="viewer-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          <p>Loading {preset.name}…</p>
        </div>
      )}

      {(fatal || loadError) && (
        <div className="fatal-panel" role="alert">
          <Icon name="warning" size={26} />
          <h2>{fatal ? '3D rendering is not available' : 'This experience did not load'}</h2>
          <p className="muted">{fatal ?? loadError}</p>
          <div className="row gap-sm wrap center">
            {!fatal && (
              <button type="button" className="btn btn-primary" onClick={() => {
                const renderer = rendererRef.current;
                if (!renderer) return;
                setLoadError(null);
                renderer.reload().then(() => setLoaded(true)).catch((err: unknown) => setLoadError(err instanceof Error ? err.message : 'Still failing to load.'));
              }}>Try again</button>
            )}
            <a href={hrefFor('explore')} className="btn btn-ghost" onClick={(e) => { e.preventDefault(); handleExit(); }}>Back to library</a>
          </div>
        </div>
      )}

      {settingsOpen && <div className="drawer-scrim" onClick={() => setSettingsOpen(false)} />}
      <aside className={`drawer${settingsOpen ? ' is-open' : ''}`} aria-label="Experience settings" aria-hidden={!settingsOpen}>
        <div className="drawer-head">
          <div>
            <p className="eyebrow">Tune</p>
            <h2>Settings</h2>
          </div>
          <button type="button" className="icon-btn" onClick={() => setSettingsOpen(false)} aria-label="Close settings"><Icon name="close" size={18} /></button>
        </div>
        <div className="drawer-body">
          <SettingsPanel compact />
        </div>
      </aside>

      {toast && <div className="toast" role="status">{toast}</div>}
      {calibrating && <CalibrationWizard controller={controller} onClose={() => setCalibrating(false)} />}
    </div>
  );
}
