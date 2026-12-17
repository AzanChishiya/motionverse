import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, addPointLight, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

function blobNoise(x: number, y: number, z: number, t: number): number {
  return (
    Math.sin(x * 2.1 + t * 1.3) * Math.cos(y * 2.3 - t * 0.9) * 0.5 +
    Math.sin(z * 3.1 + t * 1.7 + x * 1.3) * 0.3 +
    Math.sin((x + y + z) * 4.2 - t * 2.1) * 0.2
  );
}

interface Droplet {
  mesh: THREE.Mesh;
  radius: number;
  height: number;
  speed: number;
  phase: number;
}

class LiquidMetal extends BaseExperience {
  private blob!: THREE.Mesh;
  private basePositions!: Float32Array;
  private dirs!: Float32Array;
  private blobGroup = new THREE.Group();
  private droplets: Droplet[] = [];
  private amplitude = 0.16;
  private freq = 1.9;
  private pulse = 0;
  private holdBulge = 0;
  private rng = seeded('liquid-metal');

  protected build(): void {
    this.setBackdrop('#090b12', { color: '#0b0d16', near: 14, far: 36 });
    this.setCamera([0, 1.0, 7.2], [0, 0, 0], 46);
    const env = applyGradientEnvironment(this.scene, '#e8f0ff', '#7f93c4', '#101420');
    this.track(env);

    this.scene.add(new THREE.AmbientLight(0x9fb8ff, 0.25));
    addPointLight(this.scene, 0xffb37a, 90, 22, 4, 3, 4);
    addPointLight(this.scene, 0x6fb8ff, 80, 22, -4, -1.5, 3);

    // Liquid metal blob: CPU-displaced sphere so reflections stay perfectly smooth
    const geo = new THREE.SphereGeometry(1.6, 44, 30);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    this.basePositions = new Float32Array(pos.array as Float32Array);
    this.dirs = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = this.basePositions[i * 3], y = this.basePositions[i * 3 + 1], z = this.basePositions[i * 3 + 2];
      const len = Math.hypot(x, y, z) || 1;
      this.dirs[i * 3] = x / len;
      this.dirs[i * 3 + 1] = y / len;
      this.dirs[i * 3 + 2] = z / len;
    }
    const mat = new THREE.MeshStandardMaterial({
      color: 0xdde5f5, metalness: 1.0, roughness: 0.06, envMapIntensity: 1.5, emissive: 0x0a1020, emissiveIntensity: 0.2,
    });
    this.blob = new THREE.Mesh(geo, mat);
    this.blobGroup.add(this.blob);

    // Orbiting chrome droplets
    const dropMat = new THREE.MeshStandardMaterial({ color: 0xc8d2e8, metalness: 1.0, roughness: 0.08, envMapIntensity: 1.4 });
    for (let i = 0; i < 7; i++) {
      const r = range(this.rng, 0.12, 0.28);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), dropMat);
      this.scene.add(mesh);
      this.droplets.push({
        mesh, radius: range(this.rng, 2.4, 3.4), height: range(this.rng, -1.0, 1.4),
        speed: range(this.rng, 0.3, 0.8) * (this.rng() > 0.5 ? 1 : -1), phase: this.rng() * 6.28,
      });
    }
    this.scene.add(this.blobGroup);

    // Reflective floor disc for grounding
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 48),
      new THREE.MeshStandardMaterial({ color: 0x141a2a, metalness: 0.9, roughness: 0.22, envMapIntensity: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.0;
    this.scene.add(floor);
    const glow = makeGlowSprite(this.track(makeGlowTexture(64, 2.0)), 0x8fb6ff, 7, 0.18);
    glow.position.set(0, 0, -2.5);
    this.scene.add(glow);
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    let ampTarget = 0.16;
    if (input.expand > 0.5) ampTarget = 0.5;
    else if (input.contract > 0.5) ampTarget = 0.1;
    if (input.hold > 0.05) ampTarget += input.hold * 0.25;
    this.amplitude += (ampTarget - this.amplitude) * Math.min(1, dt * 3);
    this.pulse = Math.max(0, this.pulse - dt * 1.8);
    this.holdBulge += ((input.pinch > 0.5 && input.active ? 1 : 0) - this.holdBulge) * Math.min(1, dt * 4);

    // Head position in world space (used as a magnetic bulge on the metal)
    const hx = input.x * 2.4;
    const hy = (input.y * 1.5) + 0.3;
    const hz = 1.6;

    this.blobGroup.rotation.y += input.rotateDelta * 0.7 + dt * 0.18 * m;
    this.blobGroup.rotation.x = Math.sin(this.time * 0.25 * m) * 0.12;

    const attr = this.blob.geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = attr.count;
    const t = this.time * m;
    const amp = this.amplitude + this.pulse * 0.35;
    for (let i = 0; i < n; i++) {
      const dx = this.dirs[i * 3], dy = this.dirs[i * 3 + 1], dz = this.dirs[i * 3 + 2];
      const bx = dx * 1.6, by = dy * 1.6, bz = dz * 1.6;
      const noise = blobNoise(dx * this.freq, dy * this.freq, dz * this.freq, t);
      let radius = 1.6 + noise * amp;
      // Bulge toward the hand
      const ex = bx - hx, ey = by - hy, ez = bz - hz;
      const d2 = ex * ex + ey * ey + ez * ez;
      radius += Math.exp(-d2 * 0.9) * (0.35 + this.holdBulge * 0.65) * (input.active ? 1 : 0.25);
      // Glow pulse ripple
      radius += Math.sin(dx * 5 + dy * 4 + t * 3) * this.pulse * 0.18;
      attr.setXYZ(i, dx * radius, dy * radius, dz * radius);
      void dx; void dy; void dz;
    }
    attr.needsUpdate = true;
    this.blob.geometry.computeVertexNormals();

    for (const d of this.droplets) {
      const a = this.time * d.speed * m + d.phase;
      const lift = d.height + input.y * 0.5 * (input.active ? 0.5 : 0) + Math.sin(a * 1.7) * 0.2;
      d.mesh.position.set(Math.cos(a) * d.radius, lift + Math.sin(a * 2.1) * 0.25, Math.sin(a) * d.radius);
      d.mesh.scale.setScalar(1 + Math.max(0, this.amplitude - 0.16) * 0.6);
    }

    for (const ev of input.events) {
      if (ev.type === 'hold_release') {
        this.pulse = ev.charge ?? 0.7;
        this.ctx.audio.blip(360, 0.3, 'sine', 0.06);
      }
      if (ev.type === 'confirm') {
        this.freq = range(this.rng, 1.5, 2.9);
        this.pulse = 1;
        this.ctx.audio.blip(520, 0.25, 'triangle', 0.05);
      }
    }

    this.camera.position.x = Math.sin(this.time * 0.1 * m) * 0.9 + input.x * 0.5 * (input.active ? 0.5 : 0);
    this.camera.position.y = 1.0 + input.y * 0.4 * (input.active ? 0.5 : 0);
    this.camera.position.z = 7.2 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.lookAt(0, 0.1, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new LiquidMetal();
  xp.mount(ctx);
  return xp;
}
