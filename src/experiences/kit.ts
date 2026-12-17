import * as THREE from 'three';
import type { Experience, ExperienceContext, ExperienceInput, InteractionEvent } from '../engine/types';
import { disposeObject } from '../engine/rendering/disposal';

export { THREE };
export { ParticleField } from '../engine/particles/ParticleField';
export type { ParticleFieldOptions } from '../engine/particles/ParticleField';
export { makeGlowTexture, makeGradientEnv, applyGradientEnvironment, makeGlowSprite, makePointsMaterial } from '../engine/particles/textures';
export { addLightRig, addPointLight } from '../engine/lighting/lighting';
export { disposeObject };
export type { Experience, ExperienceContext, ExperienceInput, InteractionEvent } from '../engine/types';
export type { GestureName, HandView } from '../vision/types';
export { clamp, clamp01, lerp, smoothstep } from '../vision/landmarks/normalize';

/** Small deterministic PRNG (mulberry32) so every experience is stable per load. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng();
}

/** Charge of a hold release this frame, if any (0 when no release happened). */
export function holdReleaseCharge(input: ExperienceInput): number {
  let charge = 0;
  for (const ev of input.events) {
    if (ev.type === 'hold_release' && typeof ev.charge === 'number') charge = Math.max(charge, ev.charge);
  }
  return charge;
}

export function hasEvent(input: ExperienceInput, type: InteractionEvent['type']): boolean {
  return input.events.some((e) => e.type === type);
}

/**
 * Shared lifecycle for all presets.
 * mount() -> build() -> update()/tick() ... -> dispose() (traverses the scene and frees the GPU memory).
 */
export abstract class BaseExperience implements Experience {
  id = 'experience';
  protected ctx!: ExperienceContext;
  protected scene!: THREE.Scene;
  protected camera!: THREE.PerspectiveCamera;
  protected width = 16;
  protected height = 9;
  protected time = 0;
  private resources: Array<{ dispose(): void }> = [];
  private disposed = false;

  mount(ctx: ExperienceContext): void {
    this.ctx = ctx;
    this.scene = ctx.scene;
    this.camera = ctx.camera;
    this.id = ctx.id;
    this.width = ctx.width;
    this.height = ctx.height;
    this.camera.aspect = this.width / Math.max(1, this.height);
    this.camera.updateProjectionMatrix();
    this.build();
  }

  update(input: ExperienceInput, dt: number): void {
    this.time += dt;
    this.tick(input, dt);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.onResize(width, height);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    try { this.onCleanup(); } catch { /* ignore */ }
    for (const r of this.resources) {
      try { r.dispose(); } catch { /* ignore */ }
    }
    this.resources = [];
    disposeObject(this.scene);
    this.scene.clear();
  }

  protected abstract build(): void;
  protected abstract tick(input: ExperienceInput, dt: number): void;
  protected onResize(_width: number, _height: number): void { /* optional */ }
  protected onCleanup(): void { /* optional */ }

  protected track<T extends { dispose(): void }>(resource: T): T {
    this.resources.push(resource);
    return resource;
  }

  /** Scale a particle/instance count by the current quality profile. */
  protected count(n: number): number {
    return Math.max(4, Math.round(n * this.ctx.quality.particleScale));
  }

  /** Ambient animation scale: lower in reduced-motion mode. */
  protected get motion(): number {
    return this.ctx.quality.reducedMotion ? 0.35 : 1;
  }

  protected get mobileParticleFactor(): number {
    return this.ctx.quality.tier === 'low' ? 0.5 : 1;
  }

  protected setCamera(position: [number, number, number], lookAt: [number, number, number] = [0, 0, 0], fov = 50): void {
    this.camera.fov = fov;
    this.camera.position.set(...position);
    this.camera.lookAt(...lookAt);
    this.camera.updateProjectionMatrix();
  }

  protected setBackdrop(background: THREE.ColorRepresentation, fog?: { color: THREE.ColorRepresentation; near: number; far: number }): void {
    this.scene.background = new THREE.Color(background);
    if (fog) this.scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);
  }
}

/** Helper: create a Points cloud from a position array with a glow texture. */
export function makePointCloud(
  positions: Float32Array,
  texture: THREE.Texture,
  color: THREE.ColorRepresentation,
  size: number,
  opacity = 0.9,
): THREE.Points {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color,
    size,
    map: texture,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  return new THREE.Points(geometry, material);
}

/** Helper: ribbon mesh along a list of points with a width. */
export function makeRibbonGeometry(points: THREE.Vector3[], width: number, segmentsPerPoint = 1): THREE.BufferGeometry {
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    const dir = new THREE.Vector3().subVectors(next, prev).normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(width / 2);
    verts.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
    uvs.push(0, i / (n - 1), 1, i / (n - 1));
    if (i < n - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  void segmentsPerPoint;
  return geo;
}
