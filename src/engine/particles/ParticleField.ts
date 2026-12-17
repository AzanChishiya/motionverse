import * as THREE from 'three';
import { makeGlowTexture } from './textures';

export type FieldDistribution = 'sphere' | 'shell' | 'disk' | 'box' | 'ring';

export interface ParticleFieldOptions {
  count: number;
  radius: number;
  innerRadius?: number;
  distribution?: FieldDistribution;
  colorA: THREE.ColorRepresentation;
  colorB: THREE.ColorRepresentation;
  size?: number;
  opacity?: number;
  flatten?: number;
  seed?: () => number;
  texture?: THREE.Texture;
}

const VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uSize;
  uniform float uExpand;
  uniform float uAttract;
  uniform float uSwirl;
  uniform float uSpin;
  uniform float uDpr;
  uniform vec3 uPointer;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position * uExpand;
    // gentle idle drift
    p.y += sin(uTime * 0.55 + aPhase * 6.2831) * 0.035;
    p.x += cos(uTime * 0.4 + aPhase * 9.0) * 0.025;

    vec3 toP = uPointer - p;
    float d = length(toP) + 0.0001;
    p += (toP / d) * uAttract * (0.9 / (0.45 + d * d));

    // swirl around the pointer on the XZ plane
    vec3 rel = p - uPointer;
    float ang = uSwirl * exp(-d * 0.75);
    float cs = cos(ang);
    float sn = sin(ang);
    rel.xz = mat2(cs, -sn, sn, cs) * rel.xz;
    p = uPointer + rel;

    // slow global spin around Y
    float gcs = cos(uSpin);
    float gsn = sin(uSpin);
    p.xz = mat2(gcs, -gsn, gsn, gcs) * p.xz;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = max(1.0, -mv.z);
    gl_PointSize = aSize * uSize * uDpr / dist;
    vColor = aColor;
    vAlpha = smoothstep(0.0, 0.6, aPhase + 0.4) * (0.75 + 0.25 * sin(uTime * 1.3 + aPhase * 20.0));
    if (uAttract < 0.0) {
      // negative attract pushes particles outward: fade far ones slightly
      vAlpha *= clamp(1.0 - d * 0.05, 0.35, 1.0);
    }
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float a = tex.a * vAlpha * uOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

/**
 * GPU particle field with a reactive shader: attraction to a pointer, swirl, expansion and spin.
 * Positions stay on the GPU; only a few uniforms change each frame.
 */
export class ParticleField {
  readonly points: THREE.Points;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.ShaderMaterial;
  readonly uniforms: {
    uTime: { value: number };
    uSize: { value: number };
    uExpand: { value: number };
    uAttract: { value: number };
    uSwirl: { value: number };
    uSpin: { value: number };
    uDpr: { value: number };
    uOpacity: { value: number };
    uPointer: { value: THREE.Vector3 };
    uMap: { value: THREE.Texture };
    [key: string]: { value: unknown };
  };
  private ownedTexture: THREE.Texture | null = null;

  constructor(opts: ParticleFieldOptions) {
    const count = Math.max(4, Math.floor(opts.count));
    const radius = opts.radius;
    const inner = opts.innerRadius ?? 0;
    const rng = opts.seed ?? Math.random;
    const dist = opts.distribution ?? 'sphere';
    const cA = new THREE.Color(opts.colorA);
    const cB = new THREE.Color(opts.colorB);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      let x = 0, y = 0, z = 0;
      if (dist === 'box') {
        x = (rng() * 2 - 1) * radius;
        y = (rng() * 2 - 1) * radius;
        z = (rng() * 2 - 1) * radius;
      } else if (dist === 'disk' || dist === 'ring') {
        const a = rng() * Math.PI * 2;
        const r = dist === 'ring'
          ? inner + (radius - inner) * (0.85 + rng() * 0.15)
          : inner + Math.sqrt(rng()) * (radius - inner);
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
        y = (rng() * 2 - 1) * radius * (opts.flatten ?? 0.06);
      } else {
        // sphere / shell (uniform in volume, or clustered near the shell)
        const u = rng();
        const r = dist === 'shell'
          ? radius * (0.72 + 0.28 * Math.pow(rng(), 0.35))
          : inner + Math.cbrt(u) * (radius - inner);
        const theta = rng() * Math.PI * 2;
        const phi = Math.acos(rng() * 2 - 1);
        x = r * Math.sin(phi) * Math.cos(theta);
        y = r * Math.cos(phi);
        z = r * Math.sin(phi) * Math.sin(theta);
      }
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const t = dist === 'disk' || dist === 'ring' ? Math.min(1, Math.hypot(x, z) / radius) : rng();
      tmp.copy(cA).lerp(cB, t * 0.85 + rng() * 0.15);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
      sizes[i] = 0.55 + Math.pow(rng(), 2) * 1.35;
      phases[i] = rng();
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    let texture = opts.texture;
    if (!texture) {
      this.ownedTexture = makeGlowTexture(64, 2.0);
      texture = this.ownedTexture;
    }

    this.uniforms = {
      uTime: { value: 0 },
      uSize: { value: opts.size ?? 26 },
      uExpand: { value: 1 },
      uAttract: { value: 0 },
      uSwirl: { value: 0 },
      uSpin: { value: 0 },
      uDpr: { value: typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1 },
      uOpacity: { value: opts.opacity ?? 0.95 },
      uPointer: { value: new THREE.Vector3(0, 0, 0) },
      uMap: { value: texture },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  update(dt: number): void {
    this.uniforms.uTime.value += dt;
    if (this.ownedTexture) {
      // keep uniform map in sync if reassigned
      this.uniforms.uMap.value = this.ownedTexture;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.ownedTexture?.dispose();
  }
}
