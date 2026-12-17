import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PRESETS } from '../presets/registry';
import { AudioEngine } from '../engine/audio/AudioEngine';
import { profileForTier } from '../engine/performance/quality';
import { createEmptyInput, type Experience, type ExperienceContext, type InteractionEvent } from '../engine/types';

function makeContext(id: string): ExperienceContext {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 300);
  camera.position.set(0, 1.4, 6);
  return {
    scene,
    camera,
    renderer: null,
    quality: profileForTier('medium', { particleDensity: 1, devicePixelRatio: 1 }),
    audio: new AudioEngine(),
    id,
    width: 1280,
    height: 720,
  };
}

function frameInput(f: number) {
  const input = createEmptyInput();
  input.aspect = 16 / 9;
  input.active = true;
  input.tracking = true;
  input.x = Math.sin(f * 0.6) * 0.6;
  input.y = Math.cos(f * 0.5) * 0.5;
  input.pinch = f >= 4 && f <= 6 ? 1 : 0;
  input.expand = f === 2 ? 1 : 0;
  input.contract = f === 8 ? 1 : 0;
  input.rotateDelta = f === 5 ? 0.2 : 0;
  input.elevateDelta = f === 6 ? 0.1 : 0;
  input.scale = 1 + Math.sin(f * 0.3) * 0.3;
  input.hold = f === 9 ? 0.8 : 0;
  input.pointer.inside = true;
  input.pointer.x = input.x;
  input.pointer.y = input.y;
  input.pointer.down = f === 4 || f === 5;
  input.keys.expand = f === 2;
  input.keys.contract = f === 8;
  let events: InteractionEvent[] = [];
  if (f === 1) events = [{ type: 'click', x: 0.1, y: 0.1 }];
  if (f === 3) events = [{ type: 'confirm', x: 0, y: 0 }];
  if (f === 5) events = [{ type: 'pinch_start', x: 0.2, y: 0.1 }];
  if (f === 7) events = [{ type: 'gesture_start', gesture: 'open_palm' }];
  if (f === 9) events = [{ type: 'hold_release', charge: 0.9, x: 0.2, y: 0.2 }];
  if (f === 11) events = [{ type: 'cancel' }];
  if (f === 12) events = [{ type: 'gesture_start', gesture: 'thumbs_up' }];
  input.events = events;
  return input;
}

describe('experience library lifecycle', () => {
  it('every preset mounts its own scene, runs frames, resizes and disposes cleanly', async () => {
    const failures: string[] = [];
    for (const preset of PRESETS) {
      try {
        const mod = await preset.load();
        expect(typeof mod.default).toBe('function');
        const ctx = makeContext(preset.id);
        const xp: Experience = mod.default(ctx);
        expect(xp.id).toBe(preset.id);
        expect(typeof xp.mount).toBe('function');
        expect(typeof xp.update).toBe('function');
        expect(typeof xp.resize).toBe('function');
        expect(typeof xp.dispose).toBe('function');

        // The factory already mounts the experience on the supplied context
        expect(ctx.scene.children.length).toBeGreaterThan(0);

        for (let f = 0; f < 16; f++) {
          const input = frameInput(f);
          if (xp.handleGesture && input.events.length > 0) {
            for (const ev of input.events) xp.handleGesture(ev.gesture ?? input.gesture, ev, input);
          }
          xp.handleTouch?.(input.pointer);
          xp.update(input, 0.016);
        }

        // Idle frame with no hands and no pointer must not throw either
        xp.update(createEmptyInput(), 0.016);

        xp.resize(800, 600);
        xp.pause?.();
        xp.resume?.();
        xp.dispose();
        expect(ctx.scene.children.length).toBe(0);
        // Disposing twice must be safe
        xp.dispose();
      } catch (err) {
        failures.push(`${preset.id}: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
      }
    }
    expect(failures).toEqual([]);
  }, 120000);

  it('runs every preset under the low quality tier as well', async () => {
    const failures: string[] = [];
    for (const preset of PRESETS) {
      try {
        const mod = await preset.load();
        const ctx = makeContext(preset.id);
        ctx.quality = profileForTier('low', { particleDensity: 0.6, performanceMode: true, devicePixelRatio: 1 });
        const xp = mod.default(ctx);
        expect(ctx.scene.children.length).toBeGreaterThan(0);
        for (let f = 0; f < 6; f++) xp.update(frameInput(f), 0.02);
        xp.dispose();
        expect(ctx.scene.children.length).toBe(0);
      } catch (err) {
        failures.push(`${preset.id}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    expect(failures).toEqual([]);
  }, 120000);
});
