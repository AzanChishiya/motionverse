import {
  BaseExperience, THREE, addLightRig, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const WATER_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec4 uRipples[4];
  varying float vH;
  varying vec2 vUv;

  float ripple(vec2 p, vec4 r, float t) {
    float age = t - r.z;
    if (age < 0.0 || age > 5.0) return 0.0;
    float d = distance(p, r.xy);
    float env = exp(-d * 1.05) * exp(-age * 0.75) * smoothstep(0.0, 0.22, age);
    return sin(d * 7.5 - age * 9.0) * env * r.w;
  }

  void main() {
    vUv = uv;
    vec3 p = position;
    float h = sin(p.x * 0.85 + uTime * 1.05) * 0.055 + cos(p.y * 1.05 + uTime * 0.8) * 0.05;
    for (int i = 0; i < 4; i++) h += ripple(p.xy, uRipples[i], uTime) * 0.42;
    p.z += h;
    vH = h;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const WATER_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  varying float vH;
  varying vec2 vUv;

  void main() {
    float crest = smoothstep(0.015, 0.14, vH);
    vec3 col = mix(uDeep, uShallow, 0.3 + crest * 0.7);
    float shimmer = sin(vUv.x * 70.0 + uTime * 0.7) * sin(vUv.y * 64.0 - uTime * 0.45);
    col += vec3(0.1, 0.2, 0.2) * smoothstep(0.78, 1.0, shimmer) * 0.55;
    gl_FragColor = vec4(col, 0.86);
  }
`;

interface Koi {
  group: THREE.Group;
  radius: number;
  speed: number;
  phase: number;
  height: number;
  wobble: number;
}

class KoiPond extends BaseExperience {
  private waterMat!: THREE.ShaderMaterial;
  private ripples: Array<{ x: number; y: number; start: number; strength: number }> = [];
  private koi: Koi[] = [];
  private pads: Array<{ mesh: THREE.Mesh; x: number; z: number; phase: number }> = [];
  private energy = 0;
  private rippleCooldown = 0;
  private rng = seeded('koi-pond');
  private yaw = 0;

  protected build(): void {
    this.setBackdrop('#04121a', { color: '#062029', near: 9, far: 26 });
    this.setCamera([0, 4.6, 6.2], [0, -0.2, 0], 46);
    addLightRig(this.scene, { sky: 0xd8f1ff, ground: 0x0c3038, hemiIntensity: 0.75, keyColor: 0xfff0d0, keyIntensity: 2.3, rimColor: 0x6fd6ff, rimIntensity: 1.1 });

    // Pond bed
    const bed = new THREE.Mesh(
      new THREE.CircleGeometry(10, 40),
      new THREE.MeshStandardMaterial({ color: 0x0b2a2e, roughness: 1 }),
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = -0.9;
    this.scene.add(bed);

    // Animated water plane (local xy maps to world x / -z after rotation)
    const waterGeo = new THREE.PlaneGeometry(16, 16, 90, 90);
    this.waterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRipples: { value: [new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0), new THREE.Vector4(0, 0, -99, 0)] },
        uDeep: { value: new THREE.Color(0x062f3d) },
        uShallow: { value: new THREE.Color(0x2fa8a8) },
      },
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    const water = new THREE.Mesh(waterGeo, this.waterMat);
    water.rotation.x = -Math.PI / 2;
    this.scene.add(water);
    for (let i = 0; i < 4; i++) this.ripples.push({ x: 0, y: 0, start: -99, strength: 0 });

    // Koi fish
    const koiColors = [0xff7b2e, 0xffffff, 0xe23b22, 0xffb347, 0xf5f5f5, 0xff5533];
    for (let i = 0; i < 7; i++) {
      const group = new THREE.Group();
      const bodyColor = koiColors[i % koiColors.length];
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 8),
        new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45, metalness: 0.1, emissive: bodyColor, emissiveIntensity: 0.12 }),
      );
      body.scale.set(2.4, 0.7, 0.95);
      group.add(body);
      const patch = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 8, 6),
        new THREE.MeshStandardMaterial({ color: i % 2 ? 0x1a1a1a : 0xff6a2a, roughness: 0.5 }),
      );
      patch.position.set(0.12, 0.09, 0.09);
      patch.scale.set(1.3, 0.55, 1.05);
      group.add(patch);
      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.62, 6),
        new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.5, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
      );
      tail.rotation.z = Math.PI / 2;
      tail.scale.set(1, 0.35, 1);
      tail.position.x = -0.62;
      group.add(tail);
      const fin = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.3, 4),
        new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.5, transparent: true, opacity: 0.85 }),
      );
      fin.position.set(0.05, 0.17, 0);
      fin.rotation.z = -0.4;
      group.add(fin);
      group.position.y = -0.38;
      this.scene.add(group);
      this.koi.push({
        group,
        radius: range(this.rng, 1.4, 4.2),
        speed: range(this.rng, 0.18, 0.42) * (this.rng() > 0.5 ? 1 : -1),
        phase: this.rng() * Math.PI * 2,
        height: range(this.rng, -0.5, -0.28),
        wobble: range(this.rng, 0.5, 1.4),
      });
    }

    // Lily pads + lotus
    const padMat = new THREE.MeshStandardMaterial({ color: 0x2f8f4e, roughness: 0.65, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(range(this.rng, 0.3, 0.55), 22, 0.35, Math.PI * 2 - 0.7), padMat);
      mesh.rotation.x = -Math.PI / 2;
      const x = range(this.rng, -4.5, 4.5);
      const z = range(this.rng, -3.6, 2.6);
      mesh.position.set(x, 0.07, z);
      if (i % 3 === 0) {
        const lotus = new THREE.Mesh(
          new THREE.ConeGeometry(0.13, 0.22, 6, 1, true),
          new THREE.MeshStandardMaterial({ color: 0xffb7d5, emissive: 0xff86bc, emissiveIntensity: 0.35, roughness: 0.5, side: THREE.DoubleSide }),
        );
        lotus.position.y = 0.1;
        lotus.rotation.x = Math.PI;
        mesh.add(lotus);
      }
      this.scene.add(mesh);
      this.pads.push({ mesh, x, z, phase: this.rng() * 6.28 });
    }

    // Stones
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4c5a63, roughness: 0.9, flatShading: true });
    for (let i = 0; i < 5; i++) {
      const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(range(this.rng, 0.25, 0.5), 0), stoneMat);
      const a = range(this.rng, 0, Math.PI * 2);
      stone.position.set(Math.cos(a) * 6.5, 0.05, Math.sin(a) * 5.2);
      stone.scale.y = 0.55;
      this.scene.add(stone);
    }
  }

  private addRipple(x: number, y: number, strength: number): void {
    let oldest = 0;
    for (let i = 1; i < this.ripples.length; i++) {
      if (this.ripples[i].start < this.ripples[oldest].start) oldest = i;
    }
    this.ripples[oldest] = { x, y, start: this.time, strength };
    const arr = this.waterMat.uniforms.uRipples.value as THREE.Vector4[];
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      arr[i].set(r.x, r.y, r.start, r.strength);
    }
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    this.waterMat.uniforms.uTime.value = this.time * m;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3.5);
    this.rippleCooldown -= dt;

    // Interaction point in water-plane local coordinates (matches shader p.xy)
    const lx = input.x * 4.2;
    const ly = input.y * 3.6;
    const active = input.active;
    if (active && this.rippleCooldown <= 0) {
      const strength = 0.55 + input.pinch * 0.9 + Math.max(0, this.energy) * 0.5;
      this.addRipple(lx, ly, strength);
      this.rippleCooldown = input.pinch ? 0.18 : 0.45;
      this.ctx.audio.blip(320 + input.pinch * 180, 0.16, 'sine', 0.035);
    }
    for (const ev of input.events) {
      if (ev.type === 'hold_release') {
        this.addRipple(lx, ly, 1.6 * (ev.charge ?? 0.6));
        this.ctx.audio.blip(240, 0.35, 'sine', 0.07);
      }
    }

    // Koi swim in Lissajous orbits and steer toward the hand when grabbing, away on expand.
    const px = lx;
    const pz = -ly;
    for (const k of this.koi) {
      const t = this.time * 1.0;
      const a = t * k.speed + k.phase;
      let tx = Math.cos(a) * k.radius + Math.sin(a * 0.7 + k.phase) * 0.6;
      let tz = Math.sin(a) * k.radius * 0.72;
      let ty = k.height + Math.sin(t * k.wobble + k.phase) * 0.08;
      if (active) {
        const dx = px - k.group.position.x;
        const dz = pz - k.group.position.z;
        const dist = Math.hypot(dx, dz) + 0.001;
        if (input.pinch > 0.5) {
          tx += (dx / dist) * 1.4;
          tz += (dz / dist) * 1.4;
          ty = -0.25;
        } else if (input.expand > 0.5) {
          tx -= (dx / dist) * 1.6;
          tz -= (dz / dist) * 1.6;
        } else if (input.contract > 0.5) {
          tx = px + Math.cos(k.phase + t * 0.4) * 1.1;
          tz = pz + Math.sin(k.phase + t * 0.4) * 1.1;
        }
      }
      const g = k.group;
      const prevX = g.position.x;
      const prevZ = g.position.z;
      const ease = Math.min(1, dt * 1.4);
      g.position.x += (tx - g.position.x) * ease;
      g.position.z += (tz - g.position.z) * ease;
      g.position.y += (ty - g.position.y) * ease;
      const vx = g.position.x - prevX;
      const vz = g.position.z - prevZ;
      if (Math.hypot(vx, vz) > 0.0002) {
        const yaw = Math.atan2(-vz, vx);
        g.rotation.y += (yaw - g.rotation.y) * Math.min(1, dt * 5);
      }
      g.rotation.z = Math.sin(t * k.wobble * 1.6 + k.phase) * 0.08;
      g.rotation.x = 0;
    }

    // Lily pads bob and drift
    for (const p of this.pads) {
      p.mesh.position.x = p.x + Math.sin(this.time * 0.2 * m + p.phase) * 0.25;
      p.mesh.position.z = p.z + Math.cos(this.time * 0.17 * m + p.phase) * 0.2;
      p.mesh.position.y = 0.07 + Math.sin(this.time * 1.1 * m + p.phase) * 0.025;
      p.mesh.rotation.z = Math.sin(this.time * 0.5 * m + p.phase) * 0.08;
    }
    this.yaw += input.rotateDelta * 0.5;
    this.camera.position.set(Math.sin(this.yaw) * 7.2, 4.6, Math.cos(this.yaw) * 7.2);
    this.camera.lookAt(0, -0.2, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new KoiPond();
  xp.mount(ctx);
  return xp;
}
