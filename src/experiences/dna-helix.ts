import {
  BaseExperience, THREE, applyGradientEnvironment, makeGlowTexture, makeGlowSprite, seeded, range, clamp01,
  type ExperienceContext, type ExperienceInput,
} from './kit';

const RUNGS = 30;
const HEIGHT = 9.4;
const BASE_RADIUS = 1.35;

class DnaHelix extends BaseExperience {
  private helix = new THREE.Group();
  private strandA!: THREE.InstancedMesh;
  private strandB!: THREE.InstancedMesh;
  private rungs!: THREE.InstancedMesh;
  private nodes: Array<{ mesh: THREE.Mesh; phase: number; angle: number }> = [];
  private phase = 0;
  private twist = 0.58;
  private separation = 1;
  private spinDir = 1;
  private wave = 0;
  private energy = 0;
  private flash = 0;
  private dummy = new THREE.Object3D();
  private up = new THREE.Vector3(0, 1, 0);
  private dir = new THREE.Vector3();
  private rng = seeded('dna-helix');

  protected build(): void {
    this.setBackdrop('#040a12', { color: '#061420', near: 16, far: 42 });
    this.setCamera([0, 0.2, 9.8], [0, 0, 0], 48);
    const env = applyGradientEnvironment(this.scene, '#dbe8ff', '#7890c0', '#101828');
    this.track(env);
    this.scene.add(new THREE.AmbientLight(0xbfd4ff, 0.4));
    const key = new THREE.PointLight(0xffffff, 110, 34, 1.6);
    key.position.set(4, 5, 7);
    const rim = new THREE.PointLight(0x8a6bff, 100, 34, 1.6);
    rim.position.set(-5, -2, 3);
    this.scene.add(key, rim);

    const sphere = new THREE.SphereGeometry(0.17, 14, 10);
    this.strandA = new THREE.InstancedMesh(sphere, new THREE.MeshStandardMaterial({
      color: 0x5fe8ff, emissive: 0x2ab0d8, emissiveIntensity: 0.45, roughness: 0.28, metalness: 0.4, envMapIntensity: 1.2,
    }), RUNGS);
    this.strandB = new THREE.InstancedMesh(sphere, new THREE.MeshStandardMaterial({
      color: 0xff7ad5, emissive: 0xd13c9c, emissiveIntensity: 0.45, roughness: 0.28, metalness: 0.4, envMapIntensity: 1.2,
    }), RUNGS);
    const rungGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 8);
    this.rungs = new THREE.InstancedMesh(rungGeo, new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.35, metalness: 0.55, envMapIntensity: 1.2, emissive: 0x333344, emissiveIntensity: 0.2,
    }), RUNGS);
    const palette = [0xffd166, 0x7dffb2, 0xff8a8a, 0x8fb6ff, 0xffb3ec];
    const color = new THREE.Color();
    for (let i = 0; i < RUNGS; i++) {
      this.rungs.setColorAt(i, color.setHex(palette[i % palette.length]));
    }
    if (this.rungs.instanceColor) this.rungs.instanceColor.needsUpdate = true;
    this.strandA.frustumCulled = false;
    this.strandB.frustumCulled = false;
    this.rungs.frustumCulled = false;
    this.helix.add(this.strandA, this.strandB, this.rungs);
    this.scene.add(this.helix);

    // Base-pair node spheres floating beside the helix (visual accent)
    const nodeMatA = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffa800, emissiveIntensity: 0.6, roughness: 0.3 });
    const nodeMatB = new THREE.MeshStandardMaterial({ color: 0x7dffb2, emissive: 0x22c06a, emissiveIntensity: 0.6, roughness: 0.3 });
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), i % 2 ? nodeMatB : nodeMatA);
      this.scene.add(mesh);
      this.nodes.push({ mesh, phase: this.rng() * 6.28, angle: this.rng() * Math.PI * 2 });
    }

    const glow = makeGlowSprite(this.track(makeGlowTexture(64, 2.0)), 0x5f8cff, 10, 0.14);
    glow.position.z = -3;
    this.scene.add(glow);

    // Stars
    const tex = this.track(makeGlowTexture(64, 2.2));
    const n = this.count(300);
    const sg = new THREE.BufferGeometry();
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = range(this.rng, -16, 16);
      arr[i * 3 + 1] = range(this.rng, -9, 9);
      arr[i * 3 + 2] = range(this.rng, -18, -7);
    }
    sg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({
      color: 0x9fc0ff, size: 0.24, map: tex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
    })));
  }

  protected tick(input: ExperienceInput, dt: number): void {
    const m = this.motion;
    const target = input.expand - input.contract;
    this.energy += (target - this.energy) * Math.min(1, dt * 3.5);
    this.flash = Math.max(0, this.flash - dt * 1.4);
    this.wave = Math.max(0, this.wave - dt * 1.1);

    for (const ev of input.events) {
      if (ev.type === 'confirm') {
        this.spinDir *= -1;
        this.ctx.audio.blip(660, 0.2, 'triangle', 0.05);
      }
      if (ev.type === 'hold_release') {
        this.wave = ev.charge ?? 0.7;
        this.flash = 1;
        this.ctx.audio.blip(480, 0.4, 'sine', 0.06);
      }
    }

    this.phase += input.rotateDelta * 1.1 + dt * 0.55 * this.spinDir * m;
    // Unpair with pinch / open palm; tighten with fist
    const sepTarget = input.pinch > 0.5 && input.active ? 1.85 : input.expand > 0.5 ? 1.35 : input.contract > 0.5 ? 0.72 : 1;
    this.separation += (sepTarget - this.separation) * Math.min(1, dt * 4);
    const twistTarget = input.pinch > 0.5 ? 0.32 : input.contract > 0.5 ? 0.8 : 0.58;
    this.twist += (twistTarget - this.twist) * Math.min(1, dt * 3);

    this.helix.rotation.y = input.x * 0.35 * (input.active ? 1 : 0);
    this.helix.rotation.x = -input.y * 0.22 * (input.active ? 1 : 0) + Math.sin(this.time * 0.2 * m) * 0.06;
    this.helix.scale.setScalar(1 + Math.max(0, this.energy) * 0.08 + this.flash * 0.1);

    const pa = new THREE.Vector3();
    const pb = new THREE.Vector3();
    for (let i = 0; i < RUNGS; i++) {
      const t = i / (RUNGS - 1);
      const y = (t - 0.5) * HEIGHT;
      const wave = this.wave > 0 ? Math.sin(t * 7 - this.time * 9) * this.wave * 0.35 : 0;
      const angle = t * Math.PI * 2 * this.twist * 1.5 + this.phase + wave * 0.5;
      const radius = BASE_RADIUS * this.separation * (1 + wave * 0.3);
      pa.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      pb.set(Math.cos(angle + Math.PI) * radius, y, Math.sin(angle + Math.PI) * radius);

      this.dummy.position.copy(pa);
      this.dummy.rotation.set(0, 0, 0);
      const s = 1 + Math.max(0, this.energy) * 0.2 + this.flash * 0.3;
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.strandA.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.copy(pb);
      this.dummy.updateMatrix();
      this.strandB.setMatrixAt(i, this.dummy.matrix);

      this.dir.subVectors(pb, pa);
      const len = this.dir.length();
      this.dummy.position.copy(pa).addScaledVector(this.dir, 0.5);
      this.dummy.scale.set(1, Math.max(0.05, len - 0.18), 1);
      this.dummy.quaternion.setFromUnitVectors(this.up, this.dir.normalize());
      this.dummy.updateMatrix();
      this.rungs.setMatrixAt(i, this.dummy.matrix);
    }
    this.strandA.instanceMatrix.needsUpdate = true;
    this.strandB.instanceMatrix.needsUpdate = true;
    this.rungs.instanceMatrix.needsUpdate = true;

    // Orbit nodes
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      const a = this.time * (0.4 + (i % 3) * 0.2) * m + n.angle;
      const r = 2.5 + Math.sin(this.time * 0.7 + n.phase) * 0.35 + Math.max(0, this.energy) * 0.5;
      n.mesh.position.set(Math.cos(a) * r, Math.sin(a * 1.3 + n.phase) * 3.6, Math.sin(a) * r * 0.7 - 0.5);
      n.mesh.rotation.set(a, a * 2, 0);
      n.mesh.scale.setScalar(1 + this.flash * 0.6);
    }

    this.camera.position.z = 9.8 / Math.max(0.62, Math.min(1.8, input.scale));
    this.camera.position.x = Math.sin(this.time * 0.06 * m) * 0.5;
    this.camera.position.y = 0.2 + input.y * 0.35 * (input.active ? 0.4 : 0);
    this.camera.lookAt(0, 0, 0);
    void clamp01;
  }
}

export default function create(ctx: ExperienceContext) {
  const xp = new DnaHelix();
  xp.mount(ctx);
  return xp;
}
