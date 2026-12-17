import { useEffect, useRef, useState } from 'react';
import { ExperienceRenderer } from '../engine/rendering/ExperienceRenderer';
import { profileForTier, readDeviceEnvironment, type QualityTier } from '../engine/performance/quality';
import { audioEngine } from '../engine/audio/audioService';
import { createEmptyInput, type ExperienceInput } from '../engine/types';
import { useStore } from '../state/store';
import { Icon } from './Icons';

/**
 * Live WebGL scene on the landing page. It runs a real preset (galaxy-creator) at a moderate
 * quality profile and responds to pointer movement and clicks, with no camera needed.
 */
export function HeroScene() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const pointer = useRef({ x: 0, y: 0, tx: 0, ty: 0, down: false, inside: false, moved: false });
  const events = useRef<Array<{ type: 'click'; x: number; y: number }>>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const settings = useStore.getState();
    const env = readDeviceEnvironment();
    const baseTier: QualityTier = settings.graphics === 'auto' ? (env.mobile ? 'low' : 'medium') : settings.graphics;
    const quality = profileForTier(baseTier, {
      particleDensity: Math.min(1, settings.particleDensity),
      performanceMode: settings.performanceMode || env.mobile,
      reducedMotion: settings.reducedMotion,
      devicePixelRatio: Math.min(2, window.devicePixelRatio || 1),
    });

    let renderer: ExperienceRenderer;
    try {
      renderer = new ExperienceRenderer(canvas, {
        quality,
        qualityOptions: { particleDensity: Math.min(1, settings.particleDensity), performanceMode: settings.performanceMode || env.mobile, reducedMotion: settings.reducedMotion },
        audio: audioEngine,
        autoAdapt: false,
        onError: () => undefined,
      });
    } catch {
      setState('failed');
      return;
    }

    audioEngine.setSoundProfile('space');
    const start = performance.now();
    renderer.setInputProvider((): ExperienceInput => {
      const input = createEmptyInput();
      const p = pointer.current;
      const t = (performance.now() - start) / 1000;
      // Idle drift keeps the scene alive before the pointer visits it
      p.tx += (p.x - p.tx) * 0.12;
      p.ty += (p.y - p.ty) * 0.12;
      const ax = Math.sin(t * 0.33) * 0.55, ay = Math.cos(t * 0.27) * 0.4;
      const x = p.inside ? p.tx : ax;
      const y = p.inside ? p.ty : ay;
      input.x = x; input.y = y;
      input.active = true;
      input.pinch = p.down ? 0.4 : 0;
      input.expand = p.down ? 0.8 : 0;
      input.pointer.inside = p.inside;
      input.pointer.x = x; input.pointer.y = y;
      input.events = events.current;
      events.current = [];
      return input;
    });
    renderer.start();
    let cancelled = false;
    renderer.load(() => import('../experiences/galaxy-creator'), 'galaxy-creator')
      .then(() => { if (!cancelled) setState('ready'); })
      .catch(() => { if (!cancelled) setState('failed'); });

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      renderer.resize(Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height)));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    let visible = true;
    const io = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (!visible) renderer.pause();
      else if (document.visibilityState === 'visible') renderer.resume();
    }, { threshold: 0.05 });
    io.observe(wrap);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') renderer.pause();
      else if (visible) renderer.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.dispose();
    };
  }, []);

  const updateFromEvent = (e: React.PointerEvent | React.MouseEvent) => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    pointer.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
  };

  return (
    <div
      ref={wrapRef}
      className={`hero-stage${state === 'failed' ? ' is-failed' : ''}`}
      onPointerMove={(e) => { pointer.current.inside = true; updateFromEvent(e); }}
      onPointerEnter={(e) => { pointer.current.inside = true; updateFromEvent(e); }}
      onPointerLeave={() => { pointer.current.inside = false; pointer.current.down = false; }}
      onPointerDown={(e) => {
        pointer.current.down = true; pointer.current.inside = true; updateFromEvent(e);
        events.current.push({ type: 'click', x: pointer.current.x, y: pointer.current.y });
      }}
      onPointerUp={() => { pointer.current.down = false; }}
      onPointerCancel={() => { pointer.current.down = false; }}
      aria-label="Live interactive galaxy preview. Move your pointer to move it and click to send a pulse."
      role="img"
    >
      <canvas ref={canvasRef} className="hero-canvas" />
      {state === 'failed' && (
        <div className="hero-fallback">
          <Icon name="sparkle" size={28} />
          <p>WebGL is not available in this browser, so the live preview is off. The 3D experiences need WebGL to run.</p>
        </div>
      )}
      <span className="hero-badge"><span className="live-dot" /> Live WebGL · galaxy-creator</span>
      <span className="hero-caption">Move your pointer to steer · click to pulse</span>
    </div>
  );
}
