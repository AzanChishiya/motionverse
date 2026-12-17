import {
  BaseExperience, THREE, ParticleField, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const NEBULA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uHue;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  vec3 hsl2rgb(vec3 c) {
    vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
  }

  void main() {
    vec2 p = vUv * 3.2;
    float f = fbm(p + vec2(uTime * 0.035, -uTime * 0.022));
    float f2 = fbm(p * 1.8 + vec2(f * 1.4, uHue * 2.0) + 4.0);
    float radial = smoothstep(0.95, 0.2, length(vUv - 0.5));
    float a = pow(f, 1.6) * radial * uOpacity;
    vec3 colA = mix(uColorA, uColorB, clamp(f2 * 1.4 - 0.2, 0.0, 1.0));
    vec3 colB = hsl2rgb(vec3(fract(0.55 + uHue + f2 * 0.25), 0.85, 0.6));
    vec3 col = mix(colA, colB, 0.55);
    gl_FragColor = vec4(col * (0.8 + f * 0.9), a);
  }
`;

const COLOR_A = ['#8b5cf6', '#3b82f6', '#ec4899', '#f97316', '#14b8a6', '#a855f7'];
const COLOR_B = ['#22d3ee', '#f472b6', '#f59e0b', '#a78bfa', '#f43f5e', '#38bdf8'];

class NebulaExplorer extends BaseExperience {
  private nebula = new THREE.Group();
  private sheets: Array<{ mesh: THREE.Mesh; mat: THREE.ShaderMaterial; phase: number; base: THREE.Vector3 }> = [];
  private dust: ParticleField[] = [];
  private energy = 0;
  private hue = 0;
  private panX = 0;
  private panY = 0;
  private rng = seeded('nebula-explorer');

  protected build(): void {
    this.setBackdrop('#02030a', { color: '#02030a', near: 20, far: 70 });
    this.setCamera([0, 0, 11], [0, 0, 0], 52);

    // Billboards with animated fractal noise gas
    const sheetCount = 8;
    for (let i = 0; i < sheetCount; i++) {
      const geo = new THREE.PlaneGeometry(range(this.rng, 9, 14), range(this.rng, 9, 14));
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0.75 },
          uHue: { value: 0 },
          uColorA: { value: new THREE.Color(COLOR_A[i % COLOR_A.length]) },
          uColorB: { value: new THREE.Color(COLOR_B[i % COLOR_B.length]) },
        },
        vertexShader: NEBULA_VERTEX,
        fragmentShader: NEBULA_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const base = new THREE.Vector3(range(this.rng, -5.5, 5.5), range(this.rng, -3.5, 3.5), range(this.rng, -12, -3));
      mesh.position.copy(base);
      this.nebula.add(mesh);
      this.sheets.push({ mesh, mat, phase: this.rng() * 6.28, base });
    }

    // Star particles embedded in the gas
    const layers: Array<{ count: number; radius: number; a: number; b: number; size: number }> = [
      { count: this.count(1500), radius: 8, a: 0xa78bfa, b: 0x38bdf8, size: 16 },
      { count: this.count(900), radius: 4.5, a: 0xf472b6, b: 0xfbbf24, size: 20 },
      { count: this.count(350), radius: 2.2, a: 0xffffff, b: 0x93c5fd, size: 24 },
    ];
    for (const layer of layers) {
      const field = new ParticleField({
        count: layer.count, radius: layer.radius, distribution: 'sphere', colorA: layer.a, colorB: layer.b,
        size: layer.size, opacity: 0.85, seed: this.rng,
      });
      this.nebula.add(field.points);
      this.dust.push(field);
      this.track(field);
    }

    this.scene.add(this.nebula);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3);

    // Hand pans through the cloud
    const tx = input.active ? -input.x * 1.8 : 0;
    const ty = input.active ? -input.y * 1.2 : 0;
    this.panX += (tx - this.panX) * Math.min(1, dt * 1.8);
    this.panY += (ty - this.panY) * Math.min(1, dt * 1.8);
    this.nebula.position.x = this.panX;
    this.nebula.position.y = this.panY;

    this.hue += dt * (0.02 + (input.pinch > 0.5 ? 0.25 : 0) + (input.gesture === 'circular' ? 0.2 : 0)) * m;
    if (input.events.some((e) => e.type === 'confirm')) {
      this.hue += 0.17;
      this.ctx.audio.blip(540, 0.3, 'sine', 0.05);
    }
    const release = Math.max(0, ...input.events.filter((e) => e.type === 'hold_release').map((e) => e.charge ?? 0));
    if (release > 0) {
      this.energy = 1.3;
      this.ctx.audio.blip(820, 0.5, 'triangle', 0.06);
    }

    for (const s of this.sheets) {
      const u = s.mat.uniforms;
      u.uTime.value = this.time * (0.7 + Math.max(0, this.energy) * 0.5) * m;
      u.uHue.value = this.hue + s.phase * 0.04;
      u.uOpacity.value = clamp01(0.62 + Math.max(0, this.energy) * 0.4 + Math.sin(this.time * 0.5 + s.phase) * 0.08);
      s.mesh.quaternion.copy(this.camera.quaternion);
      s.mesh.rotateZ(this.time * 0.03 * m + s.phase);
      s.mesh.position.x = s.base.x + Math.sin(this.time * 0.12 * m + s.phase) * 0.8;
      s.mesh.position.y = s.base.y + Math.cos(this.time * 0.1 * m + s.phase) * 0.6;
    }

    for (let i = 0; i < this.dust.length; i++) {
      const f = this.dust[i];
      f.uniforms.uSpin.value = (f.uniforms.uSpin.value as number) + input.rotateDelta * (0.5 + i * 0.3) + dt * 0.03 * (i + 1) * m;
      f.uniforms.uExpand.value = 1 + Math.max(0, this.energy) * 0.15;
      f.uniforms.uSwirl.value = input.gesture === 'circular' ? 1.4 : input.pinch > 0.5 ? 0.9 : 0.15;
      f.uniforms.uPointer.value.set(input.x * 4, input.y * 3, 2);
      f.uniforms.uAttract.value = input.pinch > 0.5 ? 1.4 : 0;
      f.update(dt);
    }

    this.camera.position.z = 11 / clamp01(input.scale * 0.8 + 0.2) + 0; // scale 1 -> 11
    this.camera.position.z = 11 / Math.max(0.55, Math.min(1.9, input.scale));
    this.camera.position.x = Math.sin(this.time * 0.05 * m) * 0.5;
    this.camera.position.y = input.elevateDelta * 3 + Math.cos(this.time * 0.06 * m) * 0.3;
    this.camera.lookAt(this.panX * 0.5, this.panY * 0.5, -6);
    this.camera.position.x = this.camera.position.x * 0.3 + this.panX * 0.4;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new NebulaExplorer();
  xp.mount(ctx);
  return xp;
}
